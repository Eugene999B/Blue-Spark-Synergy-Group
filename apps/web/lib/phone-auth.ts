import {javaApiFetch} from "./java-api-request";
import {createCipheriv,createDecipheriv,createHash,randomBytes,timingSafeEqual} from "node:crypto";
import {createRemoteJWKSet,jwtVerify} from "jose";
import {cookies} from "next/headers";
import {NextRequest,NextResponse} from "next/server";
import {STAFF_ORIGIN,CUSTOMER_ORIGIN} from "./portal-origins";

export type Audience="staff"|"customer";
type Config={audience:Audience;origin:string;issuer:string;clientId:string;clientSecret:string;apiAudience:string;key:Buffer;api:string;activationUrl:string;recoveryUrl:string};
type LoginState={state:string;nonce:string;verifier:string;phone:string;expires:number};
type Session={accessToken:string;subject:string;expires:number};
export const LOGIN_ERROR="Unable to sign in. Contact Blue Spark.";
const originOf=(a:Audience)=>a==="staff"?STAFF_ORIGIN:CUSTOMER_ORIGIN;
const loginCookie=(a:Audience)=>"__Host-bs-"+a+"-login";
const sessionCookie=(a:Audience)=>"__Host-bs-"+a+"-session";
const cookieOptions={httpOnly:true,secure:true,sameSite:"lax" as const,path:"/"};
function config(a:Audience):Config{
 const prefix="BLUE_SPARK_"+a.toUpperCase()+"_OIDC_";
 const issuer=process.env[prefix+"ISSUER"]||"",clientId=process.env[prefix+"CLIENT_ID"]||"",clientSecret=process.env[prefix+"CLIENT_SECRET"]||"",apiAudience=process.env[prefix+"API_AUDIENCE"]||"";
 const api=process.env.BLUE_SPARK_API_URL||"",key=Buffer.from(process.env.BLUE_SPARK_SESSION_KEY||"","base64");
 if(process.env.BLUE_SPARK_IDENTITY_ENABLED!=="true"||!issuer.startsWith("https://")||!clientId||!clientSecret||!apiAudience||!api||key.length!==32)throw Error("Identity unavailable");
 const u=new URL(issuer);if(u.username||u.password||u.search||u.hash)throw Error("Invalid issuer");
 const ownedUrl=(value:string|undefined)=>{if(!value)throw Error("Identity recovery unavailable");const link=new URL(value);if(link.protocol!=="https:"||link.origin!==u.origin||link.username||link.password||link.hash)throw Error("Invalid identity flow URL");return link.href;};
 const activationUrl=ownedUrl(process.env[prefix+"ACTIVATION_URL"]),recoveryUrl=ownedUrl(process.env[prefix+"RECOVERY_URL"]);
 return {audience:a,origin:originOf(a),issuer,clientId,clientSecret,apiAudience,key,api:api.replace(/\/$/,""),activationUrl,recoveryUrl};
}
export function normalizePhone(raw:string){const s=raw.trim().replace(/[ -]/g,"");const p=s.startsWith("0")?"+233"+s.slice(1):s.startsWith("233")?"+"+s:s;if(!/^\+233[235][0-9]{8}$/.test(p))throw Error("Invalid phone");return p;}
const rand=()=>randomBytes(32).toString("base64url");
function seal(cfg:Config,kind:string,data:unknown){
 const nonce=randomBytes(12),cipher=createCipheriv("aes-256-gcm",cfg.key,nonce);cipher.setAAD(Buffer.from(cfg.audience+":"+kind));
 const encrypted=Buffer.concat([cipher.update(JSON.stringify(data),"utf8"),cipher.final()]);
 return Buffer.concat([nonce,cipher.getAuthTag(),encrypted]).toString("base64url");
}
function open<T>(cfg:Config,kind:string,raw:string|undefined):T{
 if(!raw||raw.length>3800)throw Error("Invalid session");const bytes=Buffer.from(raw,"base64url");if(bytes.length<29)throw Error("Invalid session");
 const cipher=createDecipheriv("aes-256-gcm",cfg.key,bytes.subarray(0,12));cipher.setAAD(Buffer.from(cfg.audience+":"+kind));cipher.setAuthTag(bytes.subarray(12,28));
 return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString("utf8")) as T;
}
function equal(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
type Discovery={issuer:string;authorization_endpoint:string;token_endpoint:string;jwks_uri:string};
async function discovery(cfg:Config):Promise<Discovery>{
 const url=cfg.issuer.replace(/\/$/,"")+"/.well-known/openid-configuration";
 const r=await fetch(url,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error("Identity unavailable");
 const d=await r.json() as Discovery;if(d.issuer!==cfg.issuer)throw Error("Issuer mismatch");
 for(const v of [d.authorization_endpoint,d.token_endpoint,d.jwks_uri]){const u=new URL(v);if(u.protocol!=="https:"||u.username||u.password||u.hash)throw Error("Insecure issuer endpoint");}
 return d;
}
function failure(a:Audience){const r=NextResponse.redirect(originOf(a)+"/"+a+"/login?error=1",303);r.cookies.set(loginCookie(a),"",{...cookieOptions,maxAge:0});r.headers.set("Cache-Control","no-store");r.headers.set("Referrer-Policy","no-referrer");return r;}
export async function start(a:Audience,req:NextRequest){
 try{
  const cfg=config(a);if(req.headers.get("origin")!==cfg.origin)return new NextResponse("Forbidden",{status:403});
  if(!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return new NextResponse("Invalid request",{status:415});
  const raw=await req.text();if(raw.length>256)return new NextResponse("Invalid request",{status:413});
  const number=normalizePhone(new URLSearchParams(raw).get("phone")||"");
  const d=await discovery(cfg);const state:LoginState={state:rand(),nonce:rand(),verifier:rand(),phone:number,expires:Date.now()+300000};
  const dest=new URL(d.authorization_endpoint);
  for(const [k,v] of Object.entries({response_type:"code",client_id:cfg.clientId,redirect_uri:cfg.origin+"/"+a+"/auth/callback",scope:"openid phone",state:state.state,nonce:state.nonce,code_challenge:createHash("sha256").update(state.verifier).digest("base64url"),code_challenge_method:"S256",login_hint:number,prompt:"login",audience:cfg.apiAudience}))dest.searchParams.set(k,v);
  const response=NextResponse.redirect(dest,303);response.cookies.set(loginCookie(a),seal(cfg,"login",state),{...cookieOptions,maxAge:300});response.cookies.set(sessionCookie(a),"",{...cookieOptions,maxAge:0});response.headers.set("Cache-Control","no-store");response.headers.set("Referrer-Policy","no-referrer");return response;
 }catch{return failure(a);}
}
export type StaffProfile={subject:string;id:string;displayName:string;grants:{role:string;branchId:string|null;branchName:string|null}[];registrationEnabled:boolean};
export type CustomerProfile={subject:string;id:string;reference:string;fullName:string;branchName:string};
type Profile=StaffProfile|CustomerProfile;
async function profile(cfg:Config,token:string):Promise<Profile>{
 const r=await javaApiFetch(cfg.api+"/api/"+cfg.audience+"/session",{headers:{Authorization:"Bearer "+token},cache:"no-store",redirect:"error"});
 if(!r.ok)throw Error("Account unavailable");return await r.json() as Profile;
}
export async function callback(a:Audience,req:NextRequest){
 try{
  const cfg=config(a),d=await discovery(cfg),saved=open<LoginState>(cfg,"login",req.cookies.get(loginCookie(a))?.value);
  const state=req.nextUrl.searchParams.get("state"),code=req.nextUrl.searchParams.get("code"),iss=req.nextUrl.searchParams.get("iss");
  if(!state||!code||code.length>4096||!equal(state,saved.state)||Date.now()>=saved.expires||(iss&&iss!==cfg.issuer))throw Error("Invalid callback");
  const token=await fetch(d.token_endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded",Authorization:"Basic "+Buffer.from(encodeURIComponent(cfg.clientId)+":"+encodeURIComponent(cfg.clientSecret)).toString("base64")},body:new URLSearchParams({grant_type:"authorization_code",code,redirect_uri:cfg.origin+"/"+a+"/auth/callback",code_verifier:saved.verifier}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!token.ok)throw Error("Token exchange failed");const body=await token.json();
  if(typeof body.id_token!=="string"||typeof body.access_token!=="string"||body.token_type?.toLowerCase()!=="bearer"||!Number.isFinite(body.expires_in)||body.expires_in<=0)throw Error("Invalid tokens");
  const {payload}=await jwtVerify(body.id_token,createRemoteJWKSet(new URL(d.jwks_uri)),{issuer:cfg.issuer,audience:cfg.clientId,algorithms:["RS256","ES256"],requiredClaims:["exp","iat","sub","nonce"]});
  if(!Array.isArray(payload.amr)||!payload.amr.some(x=>x==="pwd"||x==="password")||payload.nonce!==saved.nonce||typeof payload.sub!=="string"||payload.phone_number_verified!==true||typeof payload.phone_number!=="string"||normalizePhone(payload.phone_number)!==saved.phone||(Array.isArray(payload.aud)&&payload.aud.length>1&&payload.azp!==cfg.clientId)||(payload.azp&&payload.azp!==cfg.clientId))throw Error("Phone verification failed");
  const p=await profile(cfg,body.access_token);if(p.subject!==payload.sub)throw Error("Subject mismatch");
  const ttl=Math.min(900,Math.floor(body.expires_in));if(ttl<1)throw Error("Expired");
  const raw=seal(cfg,"session",{accessToken:body.access_token,subject:payload.sub,expires:Date.now()+ttl*1000});if(raw.length>3800)throw Error("Session oversized");
  const response=NextResponse.redirect(cfg.origin+(a==="staff"?"/staff/account":"/customer/portal"),303);response.cookies.set(loginCookie(a),"",{...cookieOptions,maxAge:0});response.cookies.set(sessionCookie(a),raw,{...cookieOptions,maxAge:ttl});response.headers.set("Cache-Control","no-store");response.headers.set("Referrer-Policy","no-referrer");return response;
 }catch{return failure(a);}
}
export async function getSession(a:Audience){try{const cfg=config(a),jar=await cookies(),s=open<Session>(cfg,"session",jar.get(sessionCookie(a))?.value);if(Date.now()>=s.expires||typeof s.accessToken!=="string")return null;const p=await profile(cfg,s.accessToken);if(p.subject!==s.subject)return null;return {profile:p,token:s.accessToken,api:cfg.api};}catch{return null;}}
export function logout(a:Audience,req:NextRequest){if(req.headers.get("origin")!==originOf(a))return new NextResponse("Forbidden",{status:403});const r=NextResponse.redirect(originOf(a)+"/"+a+"/login",303);r.cookies.set(sessionCookie(a),"",{...cookieOptions,maxAge:0});r.cookies.set(loginCookie(a),"",{...cookieOptions,maxAge:0});r.headers.set("Cache-Control","no-store");return r;}

export function accountSetup(a:Audience,kind:"activation"|"recovery"){try{const cfg=config(a);const r=NextResponse.redirect(kind==="activation"?cfg.activationUrl:cfg.recoveryUrl,302);r.headers.set("Cache-Control","no-store");r.headers.set("Referrer-Policy","no-referrer");return r;}catch{return failure(a);}}

export function identityReady(a:Audience):boolean {try{config(a);return true;}catch{return false;}}
