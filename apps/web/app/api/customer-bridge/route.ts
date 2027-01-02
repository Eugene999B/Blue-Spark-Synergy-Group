import {issueCustomerFinancialDocument} from "../../../lib/control/case-service";
import {NextResponse} from "next/server";
import {bridgeKey,validBridge,boundedBody} from "../../../lib/control/customer-bridge";
import {normalizePhone,assertProductPolicy,type ControlState} from "../../../lib/control/engine";
import {locked,readControl,hashPassword,verifyPassword,dummyPasswordHash} from "../../../lib/control/store";
import {customerSmsConfigured,sendCustomerOtp} from "../../../lib/control/staff-sms";
import {portal,otp,digest,reserveOtp,finishOtp,verifyOtp,findProof,validPin,accountSetup,newSession,authenticate,customerView,requestLoan,requestKyc,addMessage,limitPortal,record,token,accountBound,pinSecret} from "../../../lib/control/customer-portal";
export const runtime="nodejs";export const dynamic="force-dynamic";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
const live=(state:ControlState)=>process.env.REAL_CUSTOMER_DATA_ENABLED==="true"&&portal(state).enabled;
const sms=(state:ControlState)=>live(state)&&customerSmsConfigured()&&state.smsPolicy?.senderApproved===true;
const denied=()=>json({error:"Sign-in failed. Check your number and PIN."},401);
export async function POST(req:Request){
 const key=bridgeKey();if(!key)return json({error:"Not found"},404);
 const nonce=req.headers.get("x-bs-nonce")||"",at=req.headers.get("x-bs-time")||"",signature=req.headers.get("x-bs-signature")||"";
 if(!/^\d{13}$/.test(at)||Math.abs(Date.now()-Number(at))>30000||!/^\w{32,64}$/.test(nonce)||!(/^[a-f0-9]{64}$/.test(signature)))return json({error:"Not found"},404);
 const raw=await boundedBody(req,20000);if(raw===null)return json({error:"Not found"},404);
 if(!validBridge(key,at,nonce,raw,signature))return json({error:"Not found"},404);
 try{
  const {input,session,source}=JSON.parse(raw) as {input:Record<string,unknown>;session:string;source:string};const action=String(input.action||"");
  if(action==="status")return readControl(state=>json({available:live(state),smsAvailable:sms(state),selfRegistration:live(state)&&portal(state).allowNew}));
  const now=Date.now();
  // Each signed request is one-use, even for retries. Nonces are kept only for the signature lifetime.
  if(!await locked(state=>{const p=portal(state);p.recentNonces=p.recentNonces.filter(n=>n.at>now-60000);if(p.recentNonces.some(n=>n.id===nonce)||p.recentNonces.length>=10000)return false;p.recentNonces.push({id:nonce,at:now});return true;}))return json({error:"Request expired."},409);
  if(action==="otp/start"){
   if(!await readControl(sms))return json({error:"Phone verification is awaiting SMS service activation."},503);
   let phone:string;try{phone=normalizePhone(String(input.phone||""));}catch{return json({error:"Enter a valid Ghana mobile number."},400);}
   const code=otp(),sourceHash=digest(key,"source:"+source),intent=input.intent==="reset"?"reset":"activate";
   const challenge=await locked(state=>sms(state)?reserveOtp(portal(state),phone,sourceHash,intent,code,key,now):null);
   if(!challenge)return json({error:"Please wait before requesting another code."},429);
   const sent=await sendCustomerOtp(phone,code);
   const ready=await locked(state=>finishOtp(portal(state),challenge.id,sent&&sms(state),Date.now()));
   return ready?json({challengeId:challenge.id}):json({error:"Code could not be sent. Try again later."},503);
  }
  if(action==="otp/verify")return locked(state=>{
   if(!sms(state))return json({error:"Phone verification is unavailable."},503);
   const p=portal(state);if(!limitPortal(p,digest(key,"verify:"+source),now,30,600000))return json({error:"Please wait and try again."},429);
   const result=verifyOtp(p,String(input.challengeId||""),String(input.code||""),key,now);
   if(!result)return json({error:"Code is invalid or expired."},400);
   const existing=state.customers.filter(c=>c.phone===result.challenge.phone);
   const customer=existing.length===1&&existing[0].active&&!existing[0].portalBlocked?existing[0]:undefined;
   const account=customer&&p.accounts.find(a=>a.customerId===customer.id);
   const bound=customer&&accountBound(state,customer);
   const mode=existing.length&&!bound?"assistance":account&&result.challenge.intent!=="reset"?"sign_in":existing.length&&(result.challenge.intent!=="reset"||account)?"existing":!existing.length&&p.allowNew&&result.challenge.intent==="activate"?"new":"assistance";
   return json({proof:result.proof,mode,branches:mode==="new"?state.branches.filter(b=>b.active&&!b.id.startsWith("bs-test-v1-")).map(b=>({id:b.id,name:b.name})):[]});
  });
  if(action==="pin/setup"){
   const pin=String(input.pin||"");if(!validPin(pin)||pin!==String(input.confirmPin||""))return json({error:"Choose matching four-digit PINs. Avoid common or sequential numbers."},400);
   const hash=await hashPassword(pinSecret(key,pin));
   return locked(state=>{if(!sms(state))return json({error:"Phone verification is unavailable."},503);const p=portal(state),challenge=findProof(p,String(input.challengeId||""),String(input.proof||""),key,now);if(!challenge)return json({error:"Verification expired. Request a new code."},400);
    const account=accountSetup(state,challenge,hash,{name:String(input.name||""),branchId:String(input.branchId||""),consent:input.consent===true},now);return json({ok:true,sessionToken:newSession(p,account,key,now)});});
  }
  if(action==="login"){
   if(!await readControl(live))return json({error:"Customer sign-in is awaiting activation."},503);
   let phone:string;try{phone=normalizePhone(String(input.phone||""));}catch{return denied();}
   const pin=String(input.pin||"");if(!/^(?:\d{4}|\d{6})$/.test(pin))return denied();
   const result=await locked(async state=>{
    if(!live(state))return {ok:false};const p=portal(state),src=digest(key,"login:"+source),number=digest(key,"phone:"+phone);
    if(!limitPortal(p,src,now,30,600000)||!limitPortal(p,number,now,10,600000))return {ok:false};
    const matches=state.customers.filter(c=>c.phone===phone);const c=matches.length===1&&matches[0].active&&!matches[0].portalBlocked?matches[0]:undefined;
    const account=c&&p.accounts.find(a=>a.customerId===c.id);
    const good=await verifyPassword(account?.pinVersion===2?pinSecret(key,pin):pin,account&&account.lockedUntil<=now?account.pinHash:await dummyPasswordHash());
    if(!account||account.lockedUntil>now)return {ok:false};
    if(!good){account.failed++;if(account.failed>=5){account.lockedUntil=now+900000;account.failed=0;}return {ok:false};}
    account.failed=0;account.lockedUntil=0;return {ok:true,sessionToken:newSession(p,account,key,now)};
   });return result.ok?json(result):denied();
  }
  if(action==="logout")return locked(state=>{const p=portal(state);p.sessions=p.sessions.filter(s=>s.hash!==digest(key,session));return json({ok:true,clearSession:true});});
  if(action==="state")return readControl(state=>{const c=live(state)?authenticate(state,session,key,now):undefined;return c?json({viewer:customerView(state,c)}):json({viewer:null,available:live(state),smsAvailable:sms(state),selfRegistration:live(state)&&portal(state).allowNew,clearSession:true});});
  return locked(async (state,vault)=>{
   const c=live(state)?authenticate(state,session,key,now):undefined;if(!c)return json({error:"Sign in again.",clearSession:true},401);
   const p=portal(state);
   if(action==="document/issue"){
    if(!limitPortal(p,digest(key,"document:"+c.id),now,15,3600000))return json({error:"Document request limit reached. Try again later."},429);
    const {issued,bytes}=await issueCustomerFinancialDocument(state,c,String(input.applicationId||""),String(input.kind||""),String(input.transactionId||""),vault);
    if(bytes.length>5*1024*1024)return json({error:"Document too large."},413);
    return json({content:bytes.toString("base64"),filename:issued.id+".pdf",viewer:customerView(state,c)});
   }
   if(action==="document/download"){if(!limitPortal(p,digest(key,"document:"+c.id),now,15,3600000))return json({error:"Document request limit reached. Try again later."},429);const file=state.caseData?.issued.find(d=>d.id===input.id&&d.customerId===c.id&&(d.kind==="receipt"||d.kind==="statement"));if(!file||!vault||!customerView(state,c).loanAccounts.some(a=>a.applicationId===file.applicationId&&a.documents.some(d=>d.id===file.id)))return json({error:"Document unavailable."},404);const bytes=await vault.get(file.id);if(bytes.length>5*1024*1024)return json({error:"Document too large."},413);record(state,c.id,"portal.document_download",file.id);return json({content:bytes.toString("base64"),filename:file.id+".pdf"});}
   if(action==="kyc/request"){if(input.consent!==true)return json({error:"Consent is required."},400);requestKyc(state,c);}
   else if(action==="loan/request"){if(input.productId){const product=state.products.find(p=>p.id===input.productId&&p.status==="approved"&&p.pricingVerified&&!p.id.startsWith("bs-test-v1-"));if(!product)throw new Error("Choose a current product.");assertProductPolicy(state,product);}requestLoan(state,c,input);}
   else if(action==="loan/withdraw"){const r=p.requests.find(r=>r.id===input.id&&r.customerId===c.id&&["new","needs_info","reviewing"].includes(r.status));if(!r)return json({error:"Request cannot be withdrawn."},409);r.status="withdrawn";record(state,c.id,"portal.loan_withdraw",r.id);}
   else if(action==="preferences/sms"){c.smsServiceConsentAt=input.enabled===true?new Date(now).toISOString():undefined;record(state,c.id,"portal.sms_preference",input.enabled===true?"Customer opted into service notices":"Customer opted out of service notices");}
   else if(action==="message")addMessage(state,c,"customer",String(input.text||""));
   else if(action==="messages/read")p.messages.filter(m=>m.customerId===c.id).forEach(m=>m.readByCustomer=true);
   else if(action==="pin/change"){const a=p.accounts.find(a=>a.customerId===c.id)!;const pin=String(input.pin||"");if(!limitPortal(p,digest(key,"change:"+c.id),now,5,600000))return json({error:"Try again later."},429);if(!validPin(pin)||pin!==String(input.confirmPin||"")||!(/^(?:\d{4}|\d{6})$/.test(String(input.currentPin||"")))||!await verifyPassword(a.pinVersion===2?pinSecret(key,String(input.currentPin||"")):String(input.currentPin||""),a.pinHash))return json({error:"Check your current PIN and matching new PIN."},400);a.pinHash=await hashPassword(pinSecret(key,pin));a.pinVersion=2;a.version=token();record(state,c.id,"portal.pin_change","PIN changed");return json({ok:true,sessionToken:newSession(p,a,key,now)});}
   else return json({error:"Not found"},404);
   return json({ok:true,viewer:customerView(state,c)});
  });
 }catch(error){return json({error:error instanceof Error&&!(("code") in error)?error.message:"Request could not be completed."},400);}
}
