import test from "node:test";
import assert from "node:assert/strict";
import {emptyState,addFirstAdministrator,createStaff} from "../lib/control/engine.ts";
import {launchReadiness,type ReadinessFlags} from "../lib/control/launch-readiness.ts";
const now=Date.UTC(2026,11,31,13);
const flags:ReadinessFlags={customerData:true,recording:true,staffSms:true,customerSms:true,noticeSms:true,kycEvidence:false,pricingConfigured:true,workerConfigured:true,manualPosting:false,now};
test("launch checks distinguish configuration from real operational readiness and ignore synthetic records",()=>{
 const s=emptyState(),admin=addFirstAdministrator(s,{name:"Test Admin",phone:"0244000001",password:"Strong-Example-123"},"hash");
 s.branches.push({id:"bs-test-v1-branch",name:"Synthetic branch",code:"QA",active:true});
 s.smsPolicy={senderApproved:true};
 const v=launchReadiness(s,admin,flags);
 const status=(id:string)=>v.checks.find(x=>x.id===id)?.status;
 assert.equal(status("branches"),"blocked");assert.equal(status("kyc"),"blocked");assert.equal(status("sms"),"attention");assert.equal(status("scheduler"),"attention");assert.equal(status("recording"),"ready");assert.equal(status("manual-journal"),"ready");
 assert.equal(v.branchRows.length,0);assert.ok(!JSON.stringify(v).includes(admin.phone));
 s.customers.push({id:"bs-test-v1-customer"} as any);
 assert.equal(launchReadiness(s,admin,flags).checks.find(x=>x.id==="test-records")?.status,"blocked");
});
test("only active super administrators can see readiness; branch staffing requires independent roles",()=>{
 const s=emptyState(),admin=addFirstAdministrator(s,{name:"Test Admin",phone:"0244000001",password:"Strong-Example-123"},"hash");
 s.branches.push({id:"a",name:"Branch A",code:"AA",active:true});
 const officer=createStaff(s,admin.id,{name:"Test Officer",phone:"0244000002",roleId:"credit",branchId:"a",password:"Strong-Example-123"},"hash");officer.mustChangePassword=false;
 assert.throws(()=>launchReadiness(s,officer,flags),/Administrator/);
 const readiness=launchReadiness(s,admin,flags);assert.equal(readiness.checks.find(x=>x.id==="staff")?.status,"attention");const row=readiness.branchRows[0];
 assert.equal(row.lending,false);assert.equal(row.transaction,false);
 admin.mustChangePassword=true;assert.throws(()=>launchReadiness(s,admin,flags),/Administrator/);
});
