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

test("cleanup protects real loan opening balances, genuinely registered accounts, and audit identities",async()=>{
 const {importLegacyBatch}=await import("../lib/control/legacy-import.ts");
 const s=emptyState(),admin={id:"admin",name:"Real administrator",phone:"+233240000001",roleId:"super",branchId:null,status:"active" as const,passwordHash:"real-hash",failedAttempts:0,lockedUntil:null,mustChangePassword:false,createdBy:null};
 s.staff.push(admin);s.branches.push({id:"real-branch",code:"HO",name:"Head Office",active:true});
 s.ledgerAccounts=([["cash","ASSET"],["principal","ASSET"],["interest","INCOME"],["fee","INCOME"],["collateral","LIABILITY"]] as const).map(([id,type])=>({id,code:id,name:id,type,active:true}));s.servicing={accounts:[],transactions:[],plans:[],mapping:{cash:"cash",principal:"principal",interest:"interest",fee:"fee",collateral:"collateral"}};
 const loan={reference:"REAL-SAMPLE",name:"Real sample borrower",phone:"0550000123",location:"Sample town",issuedOn:"2026-01-01",firstDueDate:"2026-01-15",lastDueDate:"2026-02-05",termMonths:1,frequency:"WEEKLY" as const,instalments:4,principalPesewas:100000,repaymentPesewas:110001,regularInstalmentPesewas:27500,sourceRate:"10% for term",lienPercent:"10",lienHeldPesewas:10000,netReceivedPesewas:null,payments:[{date:"2026-01-16",amountPesewas:30000}],phoneAuthorized:true};
 importLegacyBatch(s,admin,[loan],"real-branch",{attested:true,phoneAttested:true,postOpening:true,enabled:true});
 const before=structuredClone({staff:s.staff,customers:s.customers,applications:s.applications,accounts:s.servicing.accounts,transactions:s.servicing.transactions,journals:s.journalDrafts,ledgers:s.ledgerAccounts,mapping:s.servicing.mapping});
 seedSyntheticData(s);const audit=s.audit.at(-1),result=purgeSyntheticData(s);
 assert.equal(result.changed,true);assert.equal(result.removed.customers,36);assert.equal(result.removed.staff,21);assert.equal(result.removed.loanAccounts,18);assert.equal(result.remaining,0);assert.equal(result.real.customers,1);assert.equal(result.real.legacyLoans,1);assert.equal(result.real.totals.contractBalancePesewas,80001);assert.equal(result.real.totals.repaymentsPesewas,30000);assert.ok(Object.values(result.real.issues).every(n=>!n));
 assert.deepEqual({staff:s.staff,customers:s.customers,applications:s.applications,accounts:s.servicing.accounts,transactions:s.servicing.transactions,journals:s.journalDrafts,ledgers:s.ledgerAccounts,mapping:s.servicing.mapping},before);assert.ok(s.audit.includes(audit!));
});
test("cleanup aborts without mutation if retained operational data refers to a test account",()=>{
 const s=emptyState();s.staff.push({id:"admin",name:"Real admin",phone:"+233240000001",roleId:"super",branchId:null,status:"active",passwordHash:"real-hash",failedAttempts:0,lockedUntil:null,mustChangePassword:false,createdBy:null});seedSyntheticData(s);s.servicing!.mapping={cash:"bs-test-v1-cash",principal:"bs-test-v1-principal",interest:"bs-test-v1-interest",fee:"bs-test-v1-fee",collateral:"bs-test-v1-collateral"};const before=structuredClone(s);assert.throws(()=>purgeSyntheticData(s),/Unexpected linkage/);assert.deepEqual(s,before);
});
