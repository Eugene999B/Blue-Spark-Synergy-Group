import "server-only";
import { STAFF_ORIGIN } from "../portal-origins";
import {staffInvitationMessage,invitationSmsSegments} from "./staff-invite-message";
import {parseSmsGatewayResponse,type SmsGatewayOutcome} from "./staff-sms-delivery";
function gatewayConfigured():boolean{return !!process.env.BLUE_SPARK_ARKESEL_API_KEY?.trim()&&/^[A-Za-z0-9 ]{1,11}$/.test(process.env.BLUE_SPARK_ARKESEL_SENDER_ID||"");}
export function staffSmsConfigured():boolean {return process.env.BLUE_SPARK_STAFF_SMS_ENABLED==="true"&&gatewayConfigured();}
export function customerSmsConfigured():boolean{return process.env.BLUE_SPARK_CUSTOMER_SMS_ENABLED==="true"&&gatewayConfigured();}
export async function sendStaffLink(phone:string, token:string, purpose:"invite"|"recovery",referenceName?:string):Promise<boolean> {
  if(!staffSmsConfigured())return false;
  // Use a fixed origin and fragment: browser access logs and server referers never receive the token.
  try {
    const message=purpose==="invite"?staffInvitationMessage(referenceName,token):"Reset (15m): "+STAFF_ORIGIN+"/staff/reset-password#"+token;
    if(purpose==="invite"?invitationSmsSegments(message)>5:message.length>160)return false;
    const response=await fetch("https://sms.arkesel.com/api/v2/sms/send",{method:"POST",headers:{"api-key":process.env.BLUE_SPARK_ARKESEL_API_KEY!,"content-type":"application/json"},body:JSON.stringify({sender:process.env.BLUE_SPARK_ARKESEL_SENDER_ID,message,recipients:[phone]}),signal:AbortSignal.timeout(10000),redirect:"error",cache:"no-store"});
    if(!response.ok)return false;
    const data=await response.json() as {status?:string};
    return data.status==="success";
  } catch { return false; }
}

export async function sendStaffInvitationOtp(phone:string,code:string):Promise<SmsGatewayOutcome>{
 if(!staffSmsConfigured())return {status:"rejected",reason:"Staff SMS is not configured."};
 try{
  const r=await fetch("https://sms.arkesel.com/api/v2/sms/send",{method:"POST",headers:{"api-key":process.env.BLUE_SPARK_ARKESEL_API_KEY!,"content-type":"application/json"},body:JSON.stringify({sender:process.env.BLUE_SPARK_ARKESEL_SENDER_ID,message:"Your Blue Spark verification code is "+code+". Valid for 5 minutes. Do not share it.",recipients:[phone]}),signal:AbortSignal.timeout(10000),redirect:"error",cache:"no-store"});
  const body=r.ok?await r.json().catch(()=>null):null;
  return parseSmsGatewayResponse(r.status,body);
 }catch{return {status:"unknown",reason:"Network interrupted. Check the Arkesel report before retrying."};}
}

/** Called only after the customer onboarding and sender-approval gates pass. */
export async function sendCustomerOtp(phone:string,code:string):Promise<boolean>{
 if(!customerSmsConfigured())return false;
 try{
  const r=await fetch("https://sms.arkesel.com/api/v2/sms/send",{method:"POST",headers:{"api-key":process.env.BLUE_SPARK_ARKESEL_API_KEY!,"content-type":"application/json"},body:JSON.stringify({sender:process.env.BLUE_SPARK_ARKESEL_SENDER_ID,message:"Blue Spark verification code: "+code+". Expires in 5 minutes. Do not share it.",recipients:[phone]}),signal:AbortSignal.timeout(10000),redirect:"error",cache:"no-store"});
  return r.ok&&(await r.json() as {status?:string}).status==="success";
 }catch{return false;}
}

/** Only called after a campaign recipient is reserved in the staff-only control transaction. */
export async function sendServiceNotice(phone:string,message:string):Promise<import("./sms-centre").SmsOutcome>{
 if(!staffSmsConfigured()||process.env.BLUE_SPARK_NOTICE_SMS_ENABLED!=="true")return {status:"rejected",reason:"Notice sending disabled."};
 try{
  const response=await fetch("https://sms.arkesel.com/api/v2/sms/send",{method:"POST",headers:{"api-key":process.env.BLUE_SPARK_ARKESEL_API_KEY!,"content-type":"application/json"},body:JSON.stringify({sender:process.env.BLUE_SPARK_ARKESEL_SENDER_ID,message,recipients:[phone]}),signal:AbortSignal.timeout(10000),redirect:"error",cache:"no-store"});
  return parseSmsGatewayResponse(response.status,response.ok?await response.json().catch(()=>null):null);
 }catch{return {status:"unknown",reason:"Network interrupted. Check provider before retrying."};}
}
