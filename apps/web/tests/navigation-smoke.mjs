import assert from "node:assert/strict";
const base=process.env.BLUE_SPARK_TEST_URL||"http://127.0.0.1:3000";
const request=(path,body,cookie)=>fetch(base+path,{redirect:"manual",method:body===undefined?"GET":"POST",headers:{...(body===undefined?{}:{"content-type":"application/json",origin:base}),...(cookie?{cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
const readState=async cookie=>{const r=await request("/api/control/state",undefined,cookie);assert.equal(r.status,200);return r.json()};
for (const path of ["/","/company/help","/company/security","/settings","/operations","/customer/login","/staff/invitation","/staff/recovery","/staff/reset-password"]) {
 const r=await request(path);assert.equal(r.status,200,path);assert.equal(r.headers.get("x-frame-options"),"DENY");
}
const home=await request("/");
const html=await home.text();
for(const path of ["/images/enterprise-team.webp","/images/enterprise-work.webp","/images/mobile-account.webp"]){
 assert.ok(html.includes('src="'+path+'"'),path+" should load directly from its pre-compressed local asset");
 const r=await request(path);assert.equal(r.status,200,path);assert.match(r.headers.get("content-type")||"",/image\/webp/);assert.ok((await r.arrayBuffer()).byteLength>1000,path+" should contain image data");
}
assert.equal((await request("/api/exports")).status,404);
for(const path of ["/api/quote","/api/schedule","/api/penalty","/api/servicing"])assert.equal((await request(path,{})).status,404,path);
assert.equal((await request("/api/company-profile")).status,404);
assert.equal((await request("/staff/login")).status,307);
const unknownInvite=await request("/api/control/staff/invite/context",{token:"a".repeat(64)});assert.equal(unknownInvite.status,400);assert.ok(!("phone" in await unknownInvite.json()));assert.equal((await request("/api/control/staff/invite/context")).status,404);
const anonymous=await readState();assert.equal(anonymous.viewer,null);assert.ok(!("customers" in anonymous));assert.ok(!("staff" in anonymous));assert.ok(!("audit" in anonymous));
const actor={name:"CI Institution Admin",phone:"0244000099",password:"CI-Password-Only-2026"};
assert.equal((await request("/api/control/setup",actor)).status,403);
assert.equal((await request("/api/control/setup",{...actor,phone:"0244000098",setupToken:process.env.BLUE_SPARK_SETUP_TOKEN})).status,403);
const setup=await request("/api/control/setup",{...actor,setupToken:process.env.BLUE_SPARK_SETUP_TOKEN});
assert.equal(setup.status,200,await setup.text());
const cookie=setup.headers.get("set-cookie").split(";")[0];
assert.ok(setup.headers.get("set-cookie").includes("HttpOnly"));
const signedIn=await readState(cookie);assert.equal(signedIn.viewer.roleId,"super");assert.equal(signedIn.customers.length,0);assert.equal(signedIn.postingEnabled,false);
assert.notEqual((await request("/api/control/setup",{...actor,setupToken:process.env.BLUE_SPARK_SETUP_TOKEN})).status,200);
assert.equal((await request("/api/control/staff",{name:"Unwanted"},cookie)).status,410);
assert.equal((await request("/api/control/staff/invite",{name:"Unwanted"},cookie)).status,503);
assert.equal((await request("/api/control/staff/recovery/start",{phone:actor.phone})).status,503);
assert.equal((await request("/api/control/customers",{name:"CI Only",phone:"0244000015",branchId:"missing"},cookie)).status,403);
assert.equal(signedIn.report.count,0);
assert.equal(signedIn.smsSenderApproved,false);
assert.notEqual((await request("/api/control/exports",{kind:"portfolio"})).status,200);
const exported=await request("/api/control/exports",{kind:"portfolio"},cookie);
assert.equal(exported.status,200);assert.ok(exported.headers.get("content-type").includes("text/csv"));assert.ok((await exported.text()).includes("Approved, not released"));
assert.equal((await request("/api/control/accounting/accounts",{code:"1000",name:"Cash",type:"ASSET"},cookie)).status,200);
assert.equal((await readState(cookie)).ledgerAccounts.length,1);
assert.notEqual((await request("/api/control/documents",{kind:"schedule",id:"missing"},cookie)).status,200);
assert.equal((await request("/api/control/logout",{},cookie)).status,200);
assert.equal((await readState(cookie)).viewer,null);
const login=await request("/api/control/login",{phone:actor.phone,password:actor.password});
assert.equal(login.status,200);
assert.equal((await readState(login.headers.get("set-cookie").split(";")[0])).viewer.roleId,"super");
assert.equal((await readState()).viewer,null);
console.log("PASS portal routes, protected records, restricted first admin, one-time setup, logout revocation, blocked customer onboarding and public exports");

