import {javaApiFetch} from "../../../lib/java-api-request";
import {NextResponse} from "next/server";
export const dynamic="force-dynamic";
export async function POST(request:Request){
  const type=request.headers.get("content-type")||"";
  if(!type.startsWith("application/json"))return NextResponse.json({error:"JSON request required"},{status:415});
  const raw=await request.text();
  if(raw.length>4096)return NextResponse.json({error:"Quote request is too large"},{status:413});
  let data:unknown;
  try{data=JSON.parse(raw)}catch{return NextResponse.json({error:"Invalid JSON"},{status:400})}
  if(!data || typeof data!=="object" || Array.isArray(data))return NextResponse.json({error:"Invalid request"},{status:400});
  const base=process.env.BLUE_SPARK_API_URL;
  if(!base)return NextResponse.json({error:"Secure quotation service is not configured"},{status:503});
  try{
    const result=await javaApiFetch(base.replace(/\/$/,"")+"/api/quotes",{
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify(data),cache:"no-store"
    },true);
    const payload=await result.text();
    if(payload.length>16384)return NextResponse.json({error:"Quote service returned an oversized response"},{status:502});
    return new NextResponse(payload,{status:result.status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store, private"}});
  }catch{
    return NextResponse.json({error:"The quote service is temporarily unavailable"},{status:502});
  }
}
