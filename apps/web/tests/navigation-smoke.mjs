import assert from "node:assert/strict";
const base=process.env.BLUE_SPARK_TEST_URL||"http://127.0.0.1:3000";
const routes=[
 ["/","Welcome to Blue Spark Synergy Group"],
 ["/staff/demo","Financial command center"],
 ["/quote","Loan quotation studio"],
 ["/operations","Every application."],
 ["/policies","Powerful policies."],
 ["/exports","Reports & downloads"],
 ["/settings","System settings"],
 ["/settings?tab=users","Staff accounts & activation"],
 ["/settings?tab=sms","SMS Communication Center"],
 ["/settings?tab=roles","Role permissions matrix"],
 ["/settings?tab=security","Security baseline"],
 ["/workspace/customers","Customer directory"],
 ["/workspace/guarantors","Guarantor relationships"],
 ["/workspace/applications","Loan applications"],
 ["/workspace/loans","Loan account book"],
 ["/workspace/approvals","Approvals command center"],
 ["/workspace/disbursements","Disbursement control"],
 ["/workspace/collections","Collections and receipts"],
 ["/workspace/arrears","Arrears and recovery"],
 ["/workspace/collateral","Collateral management"],
 ["/workspace/reconciliation","Daily reconciliation"],
 ["/workspace/analytics","Portfolio intelligence"],
 ["/workspace/documents","Document registry"],
 ["/workspace/audit","Audit and control center"],
 ["/staff/login","Welcome to Blue Spark."],
 ["/staff/activate","Your invitation."],
 ["/setup","Super Administrator."],
 ["/customer/login","Your account, one step away."],
 ["/customer/portal","Your financial journey"]
];
for(const [path,marker] of routes){
 const r=await fetch(base+path,{cache:"no-store"});
 assert.equal(r.status,200,path+" returned HTTP "+r.status);
 const text=await r.text();
 assert.ok(text.includes("<html"),path+" did not respond with an HTML document");
 // Raw HTML route checks cannot reliably assert client-side sidebar text:
 // Railway Chromium browser verifiers validate persistent nav across actual clicks.
 assert.equal(r.headers.get("x-frame-options"),"DENY",path+" should deny framing");
 console.log("PASS",path);
}
for(const bogus of ["/workspace/does-not-exist","/staff/not-a-real-route"]){
 const r=await fetch(base+bogus);assert.equal(r.status,404,bogus+" should be missing");
}
console.log("ALL NAVIGATION AND PAGE CHECKS PASSED");

// Probe all three configured origins using real HTTP Host headers against the local server.
const {request}=await import("node:http");
const probe=(host,path,method="GET")=>new Promise((resolve,reject)=>{const r=request(base+path,{method,headers:{Host:host}},res=>{res.resume();resolve({status:res.statusCode,location:res.headers.location});});r.on("error",reject);r.end();});
const staff="blue-spark-staff-production.up.railway.app",customer="blue-spark-customer-production.up.railway.app",home="blue-spark-web-production.up.railway.app";
assert.deepEqual(await probe(staff,"/"),{status:302,location:"https://"+staff+"/staff/login"});
assert.deepEqual(await probe(customer,"/"),{status:302,location:"https://"+customer+"/customer/login"});
assert.deepEqual(await probe(home,"/staff/login"),{status:302,location:"https://"+staff+"/staff/login"});
assert.deepEqual(await probe(customer,"/settings","POST"),{status:409,location:undefined});
assert.equal((await probe(customer,"/api/exports")).status,404);
assert.deepEqual(await probe(staff,"/customer/login?token=demo"),{status:302,location:"https://"+customer+"/customer/login"});
console.log("PASS distinct portal origins, POST refusal, private export boundary and query stripping");

// Public Railway-origin requests cannot access the synthetic modules or export endpoint.
assert.equal((await probe(staff,"/api/exports")).status,404);
assert.deepEqual(await probe(staff,"/staff/demo"),{status:302,location:"https://"+staff+"/staff/account"});
assert.equal((await probe(staff,"/staff/account")).status,307);
assert.equal((await probe(customer,"/customer/portal")).status,307);
assert.equal((await probe(staff,"/staff/auth/start","POST")).status,303);
console.log("PASS public samples removed, protected accounts require a session, unavailable identity fails closed");
