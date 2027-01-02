// Railway may need nearly 30 seconds to wake the Java calculation service.
// Keep one bounded deadline across all attempts, including the response body.
// Only pure numerical previews explicitly opt into retries; never retry mutations.
export const JAVA_API_TIMEOUT_MS=45_000;
const PURE_CALCULATOR_PATHS=new Set(["/api/quotes","/api/schedules","/api/penalty-preview","/api/servicing-preview","/api/contracts/preview","/api/contracts/validate"]);
type RequestDependencies={fetch?:typeof fetch;wait?:(ms:number,signal:AbortSignal)=>Promise<void>;signal?:AbortSignal};
function wait(ms:number,signal:AbortSignal):Promise<void>{
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(signal.reason);return;}
  const abort=()=>{clearTimeout(timer);reject(signal.reason);};
  const timer=setTimeout(()=>{signal.removeEventListener("abort",abort);resolve();},ms);
  signal.addEventListener("abort",abort,{once:true});
 });
}
export async function javaApiFetch(url:string,init:RequestInit,purePreview=false,deps:RequestDependencies={}):Promise<Response>{
 const signal=deps.signal??AbortSignal.timeout(JAVA_API_TIMEOUT_MS),send=deps.fetch??fetch,pause=deps.wait??wait;
 const delays=purePreview&&init.method==="POST"&&PURE_CALCULATOR_PATHS.has(new URL(url).pathname)?[2000,8000,22000]:[];
 for(let i=0;;i++){
  signal.throwIfAborted();
  let response:Response;
  try{response=await send(url,{...init,signal});}
  catch(error){
   if(i>=delays.length||signal.aborted||!(error instanceof TypeError))throw error;
   await pause(delays[i],signal);continue;
  }
  if(i>=delays.length||![502,503,504].includes(response.status))return response;
  await response.body?.cancel().catch(()=>undefined);
  await pause(delays[i],signal);
 }
}
