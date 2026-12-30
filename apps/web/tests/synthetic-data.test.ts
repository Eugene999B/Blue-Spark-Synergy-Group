import assert from "node:assert/strict";
import {test} from "node:test";
import {emptyState,permissionsOf,publicState} from "../lib/control/engine.ts";
import {seedSyntheticData,purgeSyntheticData,isSyntheticId} from "../lib/control/test-data.ts";
import {reportFor,exportRows} from "../lib/control/reporting.ts";
import {financialReport} from "../lib/control/financial-statements.ts";
import {eligibleRecipients} from "../lib/control/sms-centre.ts";
import {staffPortalView} from "../lib/control/customer-portal.ts";
import {servicingView} from "../lib/control/servicing.ts";
test("synthetic cohort is idempotent, non-dialable, scoped, balanced and reversible",()=>{
 const s=emptyState();const admin={id:"real-admin",name:"Original administrator",phone:"+233240000001",roleId:"super",branchId:null,status:"active" as const,passwordHash:"original-hash",failedAttempts:0,lockedUntil:null,mustChangePassword:false,createdBy:null};
 s.staff.push(admin);s.branches.push({id:"real-branch",code:"REAL",name:"Original branch",active:true});const original=structuredClone(s);
 const result=seedSyntheticData(s);assert.equal(result.changed,true);assert.equal(s.customers.length,36);assert.equal(s.applications.length,36);assert.equal(s.servicing?.accounts.length,18);
 assert.equal(seedSyntheticData(s).changed,false);
 assert.equal(eligibleRecipients(s,true).length,1);
 assert.ok(s.customers.every(c=>c.portalBlocked&&!c.smsServiceConsentAt));
 assert.ok(s.staff.filter(x=>isSyntheticId(x.id)).every(x=>x.passwordHash==="fixture-disabled"));
 assert.ok(s.products.every(p=>!p.pricingVerified));
 const p=permissionsOf(s,admin),r=reportFor(s,admin,p)!;
 assert.equal(r.count,36);assert.ok(r.servicing!.repayments>0);assert.ok(r.servicing!.overdue>0);
 const f=financialReport(s,admin,p,"2000-01-01",new Date().toISOString().slice(0,10));assert.equal(f.difference,0);assert.equal(f.debit,f.credit);assert.ok(f.income>0);assert.ok(f.expense>0);
 for(const role of s.roles){
  const staff=role.id==="super"?admin:s.staff.find(x=>x.roleId===role.id)!;
  assert.ok(staff,role.id);
  const permissions=permissionsOf(s,staff),state=publicState(s,staff);
  if(staff.branchId){assert.ok(state.customers.every(c=>c.branchId===staff.branchId));assert.ok(state.applications.every(a=>a.branchId===staff.branchId));}
  assert.ok(!JSON.stringify(state).includes("original-hash"));
  assert.doesNotThrow(()=>staffPortalView(s,staff,permissions));assert.doesNotThrow(()=>servicingView(s,staff,permissions));assert.doesNotThrow(()=>reportFor(s,staff,permissions));
  if(permissions.includes("finance.read"))assert.doesNotThrow(()=>financialReport(s,staff,permissions,"2000-01-01",new Date().toISOString().slice(0,10)));
 }
 assert.ok(exportRows(s,admin,p,"loan-transactions").length>20);
 assert.equal(purgeSyntheticData(s).changed,true);assert.equal(purgeSyntheticData(s).changed,false);
 assert.deepEqual(s.staff,original.staff);assert.deepEqual(s.branches,original.branches);assert.deepEqual(s.products,original.products);assert.equal(s.customers.length,0);assert.equal(s.applications.length,0);assert.equal(s.servicing?.transactions.length,0);assert.equal(s.audit[0].action,"test_data.purge");
});
