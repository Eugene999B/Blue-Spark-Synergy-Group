import "server-only";
import { STAFF_ORIGIN } from "../portal-origins";
export function staffSmsConfigured():boolean {
  return process.env.BLUE_SPARK_STAFF_SMS_ENABLED==="true" && !!process.env.BLUE_SPARK_ARKESEL_API_KEY?.trim() && /^[A-Za-z0-9 ]{1,11}$/.test(process.env.BLUE_SPARK_ARKESEL_SENDER_ID||"");
}
export async function sendStaffLink(phone:string, token:string, purpose:"invite"|"recovery"):Promise<boolean> {
  if(!staffSmsConfigured())return false;
  const path=purpose==="invite"?"/staff/invitation":"/staff/reset-password";
  // Use a fixed origin and fragment: browser access logs and server referers never receive the token.
  const link=STAFF_ORIGIN+path+"#"+token;
  const message=purpose==="invite"?"Activate (4h): "+link:"Reset (15m): "+link;
  if(message.length>160)return false;
  try {
    const response=await fetch("https://sms.arkesel.com/api/v2/sms/send",{method:"POST",headers:{"api-key":process.env.BLUE_SPARK_ARKESEL_API_KEY!,"content-type":"application/json"},body:JSON.stringify({sender:process.env.BLUE_SPARK_ARKESEL_SENDER_ID,message,recipients:[phone]}),signal:AbortSignal.timeout(10000),redirect:"error",cache:"no-store"});
    if(!response.ok)return false;
    const data=await response.json() as {status?:string};
    return data.status==="success";
  } catch { return false; }
}

/** Called only after the customer onboarding and sender-approval gates pass. */
export async function sendCustomerOtp(phone:string,code:string):Promise<boolean>{
 if(!staffSmsConfigured()||process.env.BLUE_SPARK_CUSTOMER_SMS_ENABLED!=="true")return false;
 try{
  const r=await fetch("https://sms.arkesel.com/api/v2/sms/send",{method:"POST",headers:{"api-key":process.env.BLUE_SPARK_ARKESEL_API_KEY!,"content-type":"application/json"},body:JSON.stringify({sender:process.env.BLUE_SPARK_ARKESEL_SENDER_ID,message:"Blue Spark verification code: "+code+". Expires in 5 minutes. Do not share it.",recipients:[phone]}),signal:AbortSignal.timeout(10000),redirect:"error",cache:"no-store"});
  return r.ok&&(await r.json() as {status?:string}).status==="success";
 }catch{return false;}
}
