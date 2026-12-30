import {NextRequest,NextResponse} from "next/server";
import {isIP} from "node:net";
import {bridgeKey,bridgeEnvelope,boundedBody} from "../../../lib/control/customer-bridge";
export const runtime="nodejs";export const dynamic="force-dynamic";
const COOKIE="__Host-bs-customer";
function json(body:unknown,status=200){return NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});}
export async function POST(req:NextRequest){
 const origin=req.headers.get("origin"),host=req.headers.get("host");
 try{if(!origin||new URL(origin).host!==host)return json({error:"Open this portal directly."},403);}catch{return json({error:"Invalid origin."},403);}
 const key=bridgeKey(),url=process.env.BLUE_SPARK_CUSTOMER_BRIDGE_URL;
 if(!key||!url)return json({error:"Customer access is awaiting activation.",available:false},503);
 // Only the configured Railway service may receive credentials. No user-selected destinations.
 try{
  const endpoint=new URL(url);const local=process.env.BLUE_SPARK_LOCAL_TEST==="true"&&process.env.BLUE_SPARK_FIXTURE_TESTS==="true"&&!process.env.RAILWAY_SERVICE_NAME&&endpoint.protocol==="http:"&&endpoint.hostname==="127.0.0.1";if(!(local||(endpoint.protocol==="http:"&&endpoint.hostname.endsWith(".railway.internal"))||(endpoint.protocol==="https:"&&endpoint.hostname==="blue-spark-staff-production.up.railway.app"))||endpoint.pathname!=="/api/customer-bridge")return json({error:"Customer access is unavailable."},503);
  if(!(req.headers.get("content-type")||"").startsWith("application/json"))return json({error:"JSON required."},400);
  const raw=await boundedBody(req,16000);if(raw===null)return json({error:"Request is too large."},413);
  const input=JSON.parse(raw);if(!input||typeof input!=="object"||Array.isArray(input))return json({error:"Invalid request."},400);
  const forwarded=(req.headers.get("x-forwarded-for")||"").split(",").at(-1)?.trim()||"";
  const body=JSON.stringify({input,session:req.cookies.get(COOKIE)?.value||"",source:isIP(forwarded)?forwarded:"unknown-proxy"});
  const response=await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json",...bridgeEnvelope(key,body)},body,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(18000)});
  const result=await response.json();const {sessionToken,clearSession,...safe}=result;
  const out=json(safe,response.status);
  if(typeof sessionToken==="string"&&/^[A-Za-z0-9_-]{43}$/.test(sessionToken))out.cookies.set(COOKIE,sessionToken,{httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:1800});
  if(clearSession)out.cookies.set(COOKIE,"",{httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:0});
  return out;
 }catch{return json({error:"Customer access is temporarily unavailable."},503);}
}
