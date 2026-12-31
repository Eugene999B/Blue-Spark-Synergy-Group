// Only anonymous published company profile data uses this process-local cache.
// Expiry honors the staff service's remaining TTL, not a new independent window.
export const PUBLIC_PROFILE_TTL_MS=15_000;
export function createPublishedProfileCache<T>(load:()=>Promise<{value:T;ttlMs:number}>,now=Date.now){
 let cached:{value:T;expires:number}|null=null,pending:Promise<T>|null=null;
 return function get():Promise<T>{
  if(cached&&cached.expires>now())return Promise.resolve(cached.value);
  if(pending)return pending;
  const started=now();
  pending=Promise.resolve().then(load).then(({value,ttlMs})=>{
   const ttl=Number.isFinite(ttlMs)?Math.min(PUBLIC_PROFILE_TTL_MS,Math.max(0,ttlMs)):0;
   cached={value,expires:started+ttl};return value;
  }).finally(()=>{pending=null;});
  return pending;
 };
}
