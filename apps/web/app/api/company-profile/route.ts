import {NextResponse} from "next/server";
import {readPublishedCompany} from "../../../lib/control/store";
export const dynamic="force-dynamic";
export const runtime="nodejs";
let pending:ReturnType<typeof readPublishedCompany>|null=null;
let cache:{value:Awaited<ReturnType<typeof readPublishedCompany>>;expires:number}|null=null;
export async function GET(){
 if(process.env.RAILWAY_SERVICE_NAME!=="blue-spark-staff")return NextResponse.json({error:"Not found"},{status:404});
 try{
  if(!cache||cache.expires<=Date.now()){
    pending??=readPublishedCompany();
    try{cache={value:await pending,expires:Date.now()+15000};}finally{pending=null;}
  }
  return NextResponse.json(cache.value,{headers:{"cache-control":"no-store","x-blue-spark-profile-ttl-ms":String(Math.max(0,cache.expires-Date.now()))}});
 }catch{return NextResponse.json({name:"Blue Spark Synergy Group",contact:null},{status:503,headers:{"cache-control":"no-store"}});}
}
