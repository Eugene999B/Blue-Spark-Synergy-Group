import "server-only";
import { STAFF_ORIGIN } from "./portal-origins";
type Profile={name:string;contact:{city:string;address:string;phone:string;email:string}|null};
export async function companyProfile():Promise<Profile>{
 const fallback={name:"Blue Spark Synergy Group",contact:null};
 if(process.env.RAILWAY_SERVICE_NAME!=="blue-spark-web")return fallback;
 try{
  const response=await fetch(STAFF_ORIGIN+"/api/company-profile",{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(2500)});
  if(!response.ok)return fallback;
  const profile=await response.json() as Profile;
  return typeof profile.name==="string"?profile:fallback;
 }catch{return fallback;}
}
