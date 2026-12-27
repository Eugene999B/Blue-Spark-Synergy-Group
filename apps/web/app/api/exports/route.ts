import {NextRequest,NextResponse} from "next/server";
import {buildSelection,catalogResponse} from "../../../lib/exports/catalog";
import type {ExportFormat,ExportRequest} from "../../../lib/exports/catalog";
import {generateExport} from "../../../lib/exports/render";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;

const noStore={"Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const permitted=()=>!process.env.RAILWAY_SERVICE_NAME && process.env.BLUE_SPARK_FIXTURE_TESTS==="true" && process.env.BLUE_SPARK_MODE==="development" &&
 process.env.REAL_CUSTOMER_DATA_ENABLED==="false" && process.env.FINANCIAL_POSTING_ENABLED==="false";
const fail=(reason:string,status:number)=>NextResponse.json({error:reason,synthetic:true},{status,headers:noStore});
function payload(input:unknown):ExportRequest{
 if(!input||typeof input!=="object"||Array.isArray(input))throw Error("Invalid export options.");
 const o=input as Record<string,unknown>;
 for(const key of ["scope","branch","from","to","format"]){
   if(typeof o[key]!=="string"||(o[key] as string).length>80)throw Error("Invalid "+key+" option.");
 }
 return {scope:o.scope as string,branch:o.branch as string,from:o.from as string,
    to:o.to as string,format:o.format as ExportFormat};
}

export function GET(request:NextRequest){
 if(!permitted())return fail("The demonstration export service is disabled.",503);
 const params=request.nextUrl.searchParams;
 const scope=params.get("scope");
 if(!scope)return NextResponse.json(catalogResponse(),{headers:noStore});
 try{
  const selection=buildSelection(payload({
    scope,branch:params.get("branch")||"ALL",from:params.get("from")||"2026-01-01",
    to:params.get("to")||"2026-12-31",format:"xlsx"
  }));
  return NextResponse.json({synthetic:true,scope,title:selection.title,branch:selection.filters.branch,
    registers:selection.datasets.map(d=>({id:d.id,title:d.title,rows:d.rows.length,fields:d.columns.length})),
    reportCount:selection.datasets.length,recordCount:selection.datasets.reduce((sum,d)=>sum+d.rows.length,0),
    outstanding:selection.totalExposure,collections:selection.totalCollections,
    disbursed:selection.totalDisbursed,loans:selection.filteredLoanCount}, {headers:noStore});
 }catch(e){return fail(e instanceof Error?e.message:"Cannot prepare preview",400);}
}
export async function POST(request:NextRequest){
 if(!permitted())return fail("The demonstration export service is disabled.",503);
 if(!(request.headers.get("content-type")||"").toLowerCase().startsWith("application/json"))return fail("A JSON request is required.",415);
 const declared=Number(request.headers.get("content-length")||0);
 if(declared>2048)return fail("Export options are too large.",413);
 try{
  const raw=await request.text();
  if(raw.length>2048)return fail("Export options are too large.",413);
  const selected=buildSelection(payload(JSON.parse(raw)));
  const result=await generateExport(selected);
  return new NextResponse(new Uint8Array(result.bytes),{status:200,headers:{
    ...noStore,
    "Content-Type":result.mime,
    "Content-Disposition":'attachment; filename="'+result.name.replace(/[^a-zA-Z0-9_.-]/g,"_")+'"',
    "X-Blue-Spark-Classification":"SYNTHETIC-DEMO",
    "X-Blue-Spark-Report-Count":String(selected.datasets.length)
  }});
 }catch(e){
  if(e instanceof SyntaxError)return fail("The export request must contain valid JSON.",400);
  if(e instanceof Error&&(/Invalid|Unknown|Unsupported|range|period|date|branch|format|report pack/i.test(e.message)))
    return fail(e.message,400);
  console.error("Demo export failed",e instanceof Error?e.name:"Unknown");
  return fail("The report could not be generated.",500);
 }
}
