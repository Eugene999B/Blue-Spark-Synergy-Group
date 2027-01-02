import {javaApiFetch} from "../../../lib/java-api-request";
import {NextResponse} from "next/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
/** Preview only: no persisted policy or customer account access. */
export async function POST(request:Request) {
 if(!(request.headers.get("content-type")||"").startsWith("application/json"))
   return NextResponse.json({error:"JSON content required"},{status:415});
 const body=await request.text();
 if(body.length>2048)return NextResponse.json({error:"Request too large"},{status:413});
 let data:unknown;
 try{data=JSON.parse(body)}catch{return NextResponse.json({error:"Malformed JSON"},{status:400});}
 if(!data||typeof data!=="object"||Array.isArray(data))
   return NextResponse.json({error:"Invalid input"},{status:400});
 const base=process.env.BLUE_SPARK_API_URL;
 if(!base)return NextResponse.json({error:"Policy calculator unavailable"},{status:503});
 try{
  const r=await javaApiFetch(base.replace(/\/$/,"")+"/api/penalty-preview",{
   method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data),
   cache:"no-store"
  },true);
  const text=await r.text();
  if(text.length>10000)return NextResponse.json({error:"Unexpected policy response"},{status:502});
  return new NextResponse(text,{status:r.status,headers:{"content-type":"application/json; charset=utf-8",
    "cache-control":"no-store, private","x-content-type-options":"nosniff"}});
 }catch{return NextResponse.json({error:"Policy calculator temporarily unavailable"},{status:502});}
}
