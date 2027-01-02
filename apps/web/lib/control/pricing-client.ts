import "server-only";
import {javaApiFetch} from "../java-api-request";
import {contractInput, type CanonicalContract,type Product} from "./engine";
function config(){
 const key=process.env.BLUE_SPARK_PRICING_KEY||"";
 const base=new URL(process.env.BLUE_SPARK_PRICING_URL||"http://invalid");
 const local=process.env.BLUE_SPARK_LOCAL_TEST==="true"&&!process.env.RAILWAY_SERVICE_NAME;
 if(!/^[a-f0-9]{64}$/.test(key)||base.protocol!=="http:"||base.username||base.password||base.pathname!=="/"||base.search||base.hash||(!base.hostname.endsWith(".railway.internal")&&!(local&&base.hostname==="127.0.0.1")))throw new Error("Private pricing service is not configured.");
 return {base:base.origin,key};
}
async function request(path:string,body:unknown){
 const {base,key}=config();
 try{
  const r=await javaApiFetch(base+path,{method:"POST",headers:{"content-type":"application/json","X-Blue-Spark-Pricing-Key":key},body:JSON.stringify(body),cache:"no-store",redirect:"error"},true);
  if(!r.ok){if(r.status===400)throw new Error("Contract schedule was rejected.");throw new Error("Pricing service unavailable.");}
  const raw=await r.text();if(raw.length>150000)throw new Error("Invalid pricing response.");
  return JSON.parse(raw);
 }catch(e){if(e instanceof Error&&e.message==="Contract schedule was rejected.")throw e;throw new Error("Private pricing service unavailable.");}
}
export async function canonicalContract(product:Product,principal:number,term:number):Promise<CanonicalContract>{
 return request("/api/contracts/preview",contractInput(product,principal,term));
}
export async function validateProductSchedules(product:Product){
 const batch=[];
 for(let term=product.minTermMonths;term<=product.maxTermMonths;term++){
  for(const principal of new Set([product.minPrincipalPesewas,product.maxPrincipalPesewas]))for(const rate of new Set([product.annualRatePercent,product.manualRateMinPercent??product.annualRatePercent,product.manualRateMaxPercent??product.annualRatePercent]))batch.push(contractInput({...product,annualRatePercent:rate},principal,term));
 }
 if(!batch.length)throw new Error("Schedule validation did not complete.");
 for(let i=0;i<batch.length;i+=120){const chunk=batch.slice(i,i+120),result=await request("/api/contracts/validate",chunk);if(result.validated!==chunk.length)throw new Error("Schedule validation did not complete.");}
}
