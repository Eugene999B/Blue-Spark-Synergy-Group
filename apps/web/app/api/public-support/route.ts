import {NextRequest,NextResponse} from "next/server";
import {COMPANY_ORIGIN,CUSTOMER_ORIGIN,STAFF_ORIGIN} from "../../../lib/portal-origins";
import {locked} from "../../../lib/control/store";
import {createPublicTicket} from "../../../lib/control/public-support";
import {isIP} from "node:net";
export const runtime="nodejs";export const dynamic="force-dynamic";
const origins=new Set([COMPANY_ORIGIN,CUSTOMER_ORIGIN,STAFF_ORIGIN,"https://blue-spark-web-production.up.railway.app","https://blue-spark-customer-production.up.railway.app"]);
function origin(req:NextRequest){const o=req.headers.get("origin")||"";return origins.has(o)||(process.env.BLUE_SPARK_LOCAL_TEST==="true"&&!process.env.RAILWAY_SERVICE_NAME&&/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o))?o:"";}
const headers=(o:string)=>({"Access-Control-Allow-Origin":o,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Vary":"Origin","Cache-Control":"no-store"});
export function OPTIONS(req:NextRequest){const o=origin(req);return new NextResponse(null,{status:o?204:403,headers:o?headers(o):{}});}
export async function POST(req:NextRequest){
 const o=origin(req);if(!o)return new NextResponse(null,{status:403});
 const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:headers(o)});
 if(!(req.headers.get("content-type")||"").startsWith("application/json"))return json({error:"JSON required."},400);
 try{
  const reader=req.body?.getReader();if(!reader)return json({error:"Message required."},400);const parts:Uint8Array[]=[];let length=0;
  for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>8000){await reader.cancel();return json({error:"Message too large."},413);}parts.push(value);}
  const data=JSON.parse(Buffer.concat(parts).toString("utf8"));if(!data||typeof data!=="object"||Array.isArray(data))return json({error:"Invalid message."},400);
  const key=Buffer.from(process.env.BLUE_SPARK_CONTROL_KEY||"","base64");if(key.length!==32)return json({error:"Support is temporarily unavailable."},503);
  const ip=(req.headers.get("x-forwarded-for")||"").split(",").at(-1)?.trim()||"";
  const id=await locked(state=>createPublicTicket(state,data,key,isIP(ip)?ip:"unknown-proxy"));
  return id?json({reference:id},201):json({error:"Please wait before sending another enquiry."},429);
 }catch(e){return json({error:e instanceof Error&&/^(Enter |Request could|Invalid |Use a |Phone )/.test(e.message)?e.message:"Unable to send your enquiry. Check the details and try again."},400);}
}
