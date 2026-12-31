import {javaApiFetch} from "../../../lib/java-api-request";
import {NextResponse} from "next/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
/** Proxies a synthetic-only schedule through Railway private networking. */
export async function POST(request:Request) {
  if(!(request.headers.get("content-type")||"").startsWith("application/json"))
    return NextResponse.json({error:"JSON request required"},{status:415});
  const body=await request.text();
  if(body.length>4096)return NextResponse.json({error:"Schedule request is too large"},{status:413});
  let data:unknown;
  try {data=JSON.parse(body);}catch{return NextResponse.json({error:"Invalid JSON"},{status:400});}
  if(!data||typeof data!=="object"||Array.isArray(data))
    return NextResponse.json({error:"Invalid schedule request"},{status:400});
  const base=process.env.BLUE_SPARK_API_URL;
  if(!base)return NextResponse.json({error:"Quotation API unavailable"},{status:503});
  try {
    const result=await javaApiFetch(base.replace(/\/$/,"")+"/api/schedules",{
      method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data),
      cache:"no-store"
    },true);
    const payload=await result.text();
    if(payload.length>200000)return NextResponse.json({error:"Unexpected schedule response size"},{status:502});
    return new NextResponse(payload,{status:result.status,headers:{"content-type":"application/json; charset=utf-8",
      "cache-control":"no-store, private","x-content-type-options":"nosniff"}});
  }catch{return NextResponse.json({error:"The schedule calculation service is unavailable"},{status:502});}
}
