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
  const message=purpose==="invite"?"Blue Spark: activate your staff account within 4 hours. "+link:"Blue Spark: reset your staff password within 15 minutes. "+link;
  try {
    const response=await fetch("https://sms.arkesel.com/api/v2/sms/send",{method:"POST",headers:{"api-key":process.env.BLUE_SPARK_ARKESEL_API_KEY!,"content-type":"application/json"},body:JSON.stringify({sender:process.env.BLUE_SPARK_ARKESEL_SENDER_ID,message,recipients:[phone]}),signal:AbortSignal.timeout(10000),redirect:"error",cache:"no-store"});
    if(!response.ok)return false;
    const data=await response.json() as {status?:string};
    return data.status==="success";
  } catch { return false; }
}
