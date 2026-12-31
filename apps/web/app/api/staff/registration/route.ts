import {javaApiFetch} from "../../../../lib/java-api-request";
import {NextRequest,NextResponse} from "next/server";
import {STAFF_ORIGIN} from "../../../../lib/portal-origins";
import {getSession,type StaffProfile} from "../../../../lib/phone-auth";
export const dynamic="force-dynamic";
export async function POST(req:NextRequest){
 if(req.headers.get("origin")!==STAFF_ORIGIN||!req.headers.get("content-type")?.startsWith("application/json"))return new NextResponse(null,{status:403});
 const s=await getSession("staff");if(!s)return new NextResponse(null,{status:401});const p=s.profile as StaffProfile;if(!p.registrationEnabled)return new NextResponse(null,{status:403});
 const raw=await req.text();if(raw.length>2048)return new NextResponse(null,{status:413});
 try{const v=JSON.parse(raw);if(!v||!p.grants.some(g=>g.role==="ORIGINATOR"&&g.branchId===v.branchId))return new NextResponse(null,{status:403});const r=await javaApiFetch(s.api+"/api/staff/customers",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+s.token},body:JSON.stringify({requestId:v.requestId,branchId:v.branchId,fullName:v.fullName,businessType:v.businessType,phone:v.phone}),cache:"no-store",redirect:"error"});return new NextResponse(null,{status:r.status===201?201:r.status===409?409:r.status===400?400:403,headers:{"Cache-Control":"no-store"}});}catch{return new NextResponse(null,{status:503});}
}
