import {NextRequest,NextResponse} from "next/server";
import {STAFF_ORIGIN,CUSTOMER_ORIGIN,COMPANY_ORIGIN} from "./lib/portal-origins";
const origins={staff:STAFF_ORIGIN,customer:CUSTOMER_ORIGIN,company:COMPANY_ORIGIN};
type Portal=keyof typeof origins;
const services:Record<string,Portal>={"blue-spark-staff":"staff","blue-spark-customer":"customer","blue-spark-web":"company"};
// Keep the original Railway domains available for previously issued links and documents.
const hosts:Record<string,Portal>={
 ...Object.fromEntries(Object.entries(origins).map(([k,v])=>[new URL(v).hostname,k])) as Record<string,Portal>,
 "blue-spark-staff-production.up.railway.app":"staff",
 "blue-spark-customer-production.up.railway.app":"customer",
 "blue-spark-web-production.up.railway.app":"company",
};
function locked(response:NextResponse){response.headers.set("Cache-Control","no-store");response.headers.set("X-Robots-Tag","noindex, nofollow, noarchive");return response;}
const publicApi=new Set(["/api/quote","/api/schedule","/api/penalty","/api/servicing"]);
const legacyStaff=["/staff/demo"];
export function middleware(req:NextRequest){
 const path=req.nextUrl.pathname;
 const host=(req.headers.get("host")||"").toLowerCase().split(":")[0];
 const service=process.env.RAILWAY_SERVICE_NAME||"";
 const portal=services[service]||hosts[host];
 // Fixtures are available only in isolated local CI, never on a known service or domain.
 const fixture=!service&&!portal&&["127.0.0.1","localhost"].includes(host)&&process.env.BLUE_SPARK_FIXTURE_TESTS==="true";
 if(fixture)return NextResponse.next();
 const target:Portal=path.startsWith("/customer/")||path==="/customer"?"customer":path==="/"||path.startsWith("/company/")?"company":"staff";
 if(path==="/api/company-profile")return portal&&portal!=="staff"?locked(new NextResponse("Not found",{status:404})):locked(NextResponse.next());
 if(path==="/api/customer"||path==="/api/customer-bridge"){
  const expected=path==="/api/customer"?"customer":"staff";
  return portal&&portal!==expected?locked(new NextResponse("Not found",{status:404})):locked(NextResponse.next());
 }
 if(path.startsWith("/api/control")){
  if(portal&&portal!=="staff")return locked(new NextResponse("Not found",{status:404}));
  return locked(NextResponse.next());
 }
 if(publicApi.has(path))return locked(new NextResponse("Not found",{status:404}));
 if(path.startsWith("/api/")&&path!=="/api/staff/registration")return locked(new NextResponse("Not found",{status:404}));
 const local= !portal;
 let destination:string|undefined;
 if(path==="/"&&portal&&portal!=="company")destination=origins[portal]+(portal==="staff"?"/staff/login":"/customer/login");
 else if(path!=="/"&&portal&&portal!==target){
   if(path.startsWith("/api/"))return locked(new NextResponse("Not found",{status:404}));
   destination=origins[target]+path;
 }else if(path==="/staff/quote"||path==="/staff/servicing")destination=(local?"":STAFF_ORIGIN)+"/settings";
 else if(path==="/setup"||path==="/staff/activate")destination=(local?"":STAFF_ORIGIN)+"/settings";
 else if(legacyStaff.some(p=>path===p||path.startsWith(p+"/")))destination=(local?"":STAFF_ORIGIN)+"/staff/account";
 if(destination){
  if(req.method!=="GET"&&req.method!=="HEAD")return locked(new NextResponse("Open the correct portal before submitting.",{status:409}));
  return locked(NextResponse.redirect(new URL(destination,req.url),302));
 }
 return locked(NextResponse.next());
}
export const config={matcher:["/((?!_next/|images/|logo-official.svg|favicon.ico|robots.txt).*)"]};

