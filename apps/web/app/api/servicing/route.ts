import {javaApiFetch} from "../../../lib/java-api-request";
import {NextResponse} from "next/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
/** Illustrative servicing math. Does not read or post a customer loan. */
export async function POST(request:Request){
  if(!(request.headers.get("content-type")||"").startsWith("application/json"))
    return NextResponse.json({error:"JSON request required"},{status:415});
  const raw=await request.text();
  if(raw.length>200_000)return NextResponse.json({error:"Request is too large"},{status:413});
  let data:unknown;
  try{data=JSON.parse(raw)}catch{return NextResponse.json({error:"Invalid JSON"},{status:400})}
  if(!data||typeof data!=="object"||Array.isArray(data))return NextResponse.json({error:"Invalid request"},{status:400});
  const base=process.env.BLUE_SPARK_API_URL;
  if(!base)return NextResponse.json({error:"Servicing calculator is not configured"},{status:503});
  try{
    const result=await javaApiFetch(base.replace(/\/$/,"")+"/api/servicing-preview",{
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify(data),cache:"no-store"
    },true);
    const payload=await result.text();
    if(payload.length>500_000)return NextResponse.json({error:"Servicing service returned an oversized response"},{status:502});
    return new NextResponse(payload,{status:result.status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store, private","x-content-type-options":"nosniff"}});
  }catch{
    return NextResponse.json({error:"The servicing calculator is temporarily unavailable"},{status:502});
  }
}
