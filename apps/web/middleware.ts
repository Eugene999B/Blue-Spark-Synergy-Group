import {NextRequest,NextResponse} from "next/server";
import {STAFF_ORIGIN,CUSTOMER_ORIGIN,COMPANY_ORIGIN} from "./lib/portal-origins";
const origins={staff:STAFF_ORIGIN,customer:CUSTOMER_ORIGIN,company:COMPANY_ORIGIN};
type Portal=keyof typeof origins;
const services:Record<string,Portal>={"blue-spark-staff":"staff","blue-spark-customer":"customer","blue-spark-web":"company"};
const hosts=Object.fromEntries(Object.entries(origins).map(([k,v])=>[new URL(v).hostname,k])) as Record<string,Portal>;
const publicApi=new Set(["/api/quote","/api/schedule","/api/penalty"]);
function locked(response:NextResponse){response.headers.set("Cache-Control","no-store");response.headers.set("X-Robots-Tag","noindex, nofollow, noarchive");return response;}
export function middleware(req:NextRequest){
 const path=req.nextUrl.pathname;
 const host=(req.headers.get("host")||"").toLowerCase().split(":")[0];
 // The service audience is authoritative in Railway: a forged Host cannot switch it.
 const portal=services[process.env.RAILWAY_SERVICE_NAME||""]||hosts[host];
 if(!portal)return NextResponse.next(); // local integration tests, no private API enabled
 const target:Portal=path.startsWith("/customer/")||path==="/customer"?"customer":path==="/"?"company":"staff";
 if(publicApi.has(path))return locked(NextResponse.next());
 if(path.startsWith("/api/") && portal!=="staff")return locked(new NextResponse("Not found",{status:404}));
 let destination:string|undefined;
 if(path==="/" && portal!=="company")destination=origins[portal]+(portal==="staff"?"/staff/login":"/customer/login");
 else if(path!=="/" && portal!==target)destination=origins[target]+path;
 if(destination){
   if(req.method!=="GET"&&req.method!=="HEAD")return locked(new NextResponse("Open the official portal before submitting.",{status:409}));
   // No arbitrary redirect destination or credential-bearing query forwarded across origins.
   return locked(NextResponse.redirect(destination,302));
 }
 return locked(NextResponse.next());
}
export const config={matcher:["/((?!_next/|logo-official.svg|favicon.ico|robots.txt).*)"]};
