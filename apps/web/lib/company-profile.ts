import "server-only";
import { STAFF_ORIGIN } from "./portal-origins";
import {createPublishedProfileCache} from "./published-profile-cache";
export type Profile={name:string;contact:{city:string;address:string;phone:string;email:string;supportPhone:string;supportEmail:string;whatsapp:string;supportHours:string}|null};
const fallback:Profile={name:"Blue Spark Synergy Group",contact:null};
const published=createPublishedProfileCache<Profile>(async()=>{
 const response=await fetch(STAFF_ORIGIN+"/api/company-profile",{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(2500)});
 if(!response.ok)throw Error("Company profile unavailable");
 const profile=await response.json() as Profile;
 if(typeof profile?.name!=="string")throw Error("Company profile invalid");
 // A mixed-version rollout without the header conservatively caches nothing.
 return {value:profile,ttlMs:Number(response.headers.get("x-blue-spark-profile-ttl-ms")??0)};
});
export async function companyProfile():Promise<Profile>{
 if(process.env.RAILWAY_SERVICE_NAME!=="blue-spark-web"&&process.env.RAILWAY_SERVICE_NAME!=="blue-spark-customer")return fallback;
 try{return await published();}catch{return fallback;}
}
