import test from "node:test";
import assert from "node:assert/strict";
import {javaApiFetch,JAVA_API_TIMEOUT_MS} from "../lib/java-api-request.ts";
import {createPublishedProfileCache} from "../lib/published-profile-cache.ts";

test("ordinary or mutation calls have 45s wake budget and cannot replay a failed request",async()=>{
 let attempts=0;
 const response=await javaApiFetch("https://example.invalid/api/staff/customers",{method:"POST"},false,{
  fetch:async()=>{attempts++;return new Response("unavailable",{status:502});},
  wait:async()=>assert.fail("mutation was retried")
 });
 assert.equal(JAVA_API_TIMEOUT_MS,45000);assert.equal(response.status,502);assert.equal(attempts,1);
 await assert.rejects(javaApiFetch("https://example.invalid/api/staff/customers",{method:"POST"},false,{
  fetch:async()=>{attempts++;throw new TypeError("connection reset");},wait:async()=>assert.fail("mutation was retried")
 }),TypeError);assert.equal(attempts,2);
});
test("pure calculator retries bounded transient gateway or transport errors using one shared signal",async()=>{
 let attempts=0;const delays:number[]=[],signals:AbortSignal[]=[];
 const r=await javaApiFetch("https://example.invalid/api/contracts/preview",{method:"POST",body:"{}"},true,{
  fetch:async(_url,options)=>{signals.push(options!.signal!);attempts++;if(attempts===1)throw new TypeError("cold boot");return new Response(attempts===2?"warming":"calculated",{status:attempts===2?503:200});},
  wait:async(ms,signal)=>{assert.equal(signal,signals[0]);delays.push(ms);}
 });
 assert.equal(await r.text(),"calculated");assert.equal(attempts,3);assert.deepEqual(delays,[2000,8000]);assert.ok(signals.every(x=>x===signals[0]));
});
test("pure preview is capped at four attempts and does not retry 400 or 403",async()=>{
 let attempts=0;
 const fail=await javaApiFetch("https://example.invalid/api/quotes",{method:"POST"},true,{fetch:async()=>{attempts++;return new Response("",{status:504});},wait:async()=>{}});
 assert.equal(fail.status,504);assert.equal(attempts,4);
 for(const status of [400,403]){
  const denied=await javaApiFetch("https://example.invalid/api/quotes",{method:"POST"},true,{fetch:async()=>{attempts++;return new Response("",{status});},wait:async()=>assert.fail("application denial was retried")});
  assert.equal(denied.status,status);
 }
 assert.equal(attempts,6);
});
test("deadline covers retry wait and no fetch happens after it aborts",async()=>{
 const c=new AbortController();let attempts=0;
 await assert.rejects(javaApiFetch("https://example.invalid/api/quotes",{method:"POST"},true,{signal:c.signal,fetch:async()=>{attempts++; return new Response("",{status:502});},wait:async()=>c.abort(new Error("deadline"))}),/deadline/);
 assert.equal(attempts,1);
});
test("public profile cache coalesces concurrent reads, expires by upstream remaining TTL (not a second 15s)",async()=>{
 let now=100,reads=0;
 const load=async()=>{reads++;now+=10;return {value:{name:"Public company "+reads},ttlMs:2000};};
 const get=createPublishedProfileCache(load,()=>now);
 const values=await Promise.all([get(),get(),get()]);assert.equal(reads,1);assert.deepEqual(values,[{name:"Public company 1"},{name:"Public company 1"},{name:"Public company 1"}]);
 now=2099;assert.equal((await get()).name,"Public company 1");assert.equal(reads,1);
 now=2100;assert.equal((await get()).name,"Public company 2");assert.equal(reads,2);
});
test("public failures do not cache a fallback; missing or huge TTL cannot extend freshness",async()=>{
 let now=0,reads=0;
 const get=createPublishedProfileCache(async()=>{reads++;if(reads===1)throw Error("unavailable");return {value:"public"+reads,ttlMs:reads===2?0:999999};},()=>now);
 await assert.rejects(get(),/unavailable/);
 assert.equal(await get(),"public2");assert.equal(await get(),"public3");assert.equal(reads,3);
 now=14999;assert.equal(await get(),"public3");now=15000;assert.equal(await get(),"public4");
});

test("even an erroneous retry opt-in cannot replay an endpoint outside the calculator allow-list",async()=>{
 let attempts=0;
 const r=await javaApiFetch("https://example.invalid/api/staff/customers",{method:"POST"},true,{
  fetch:async()=>{attempts++;return new Response("",{status:502});},wait:async()=>assert.fail("mutation was replayed")
 });
 assert.equal(r.status,502);assert.equal(attempts,1);
});
test("a real deadline interrupts the retry pause rather than sending another request",async()=>{
 const c=new AbortController();let attempts=0;
 const timer=setTimeout(()=>c.abort(new Error("wake deadline")),10);
 try{await assert.rejects(javaApiFetch("https://example.invalid/api/quotes",{method:"POST"},true,{signal:c.signal,fetch:async()=>{attempts++;return new Response("",{status:503});}}),/wake deadline/);}
 finally{clearTimeout(timer);}
 assert.equal(attempts,1);
});
