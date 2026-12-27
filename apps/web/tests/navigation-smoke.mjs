import assert from "node:assert/strict";
const base=process.env.BLUE_SPARK_TEST_URL||"http://127.0.0.1:3000";
const routes=[
 ["/","Financial command center"],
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
 assert.ok(text.includes(marker),path+" is missing expected content: "+marker);
 if(!path.startsWith("/customer")&&!path.startsWith("/staff/")&&path!=="/setup"){
  assert.ok(text.includes("Customers & KYC"),path+" must retain the common sidebar navigation");
  assert.ok(text.includes("SMS communications"),path+" must contain administration navigation");
 }
 console.log("PASS",path);
}
for(const bogus of ["/workspace/does-not-exist","/staff/not-a-real-route"]){
 const r=await fetch(base+bogus);assert.equal(r.status,404,bogus+" should be missing");
}
console.log("ALL NAVIGATION AND PAGE CHECKS PASSED");
