// A verified historical aggregate is evidence of debt, not a dated repayment or a posted journal.
import {createHash} from "node:crypto";
import {OWNER_MIGRATION_ACTOR,isSuperAdministrator,type ControlState} from "./engine.ts";
export type ConfirmedLegacyBalance={totalRepaymentPesewas:number;paidPesewas:number;confirmedAt:string;confirmedBy:string};
export function confirmedPendingBalances(s:ControlState){
 return (s.legacyDrafts||[]).flatMap(d=>{
  const b=d.confirmedBalance,c=s.customers.find(c=>c.id===d.customerId&&c.active&&c.branchId===d.row.branchId&&c.phone===d.row.phone);
  if(!b||!c||s.servicing?.accounts.some(a=>a.legacy?.reference===d.row.reference))return [];
  const datedPaid=d.row.payments.reduce((n,p)=>n+p.amountPesewas,0);
  return [{reference:d.row.reference,customerId:c.id,customer:c.name,branchId:c.branchId,total:b.totalRepaymentPesewas,paid:b.paidPesewas,balance:b.totalRepaymentPesewas-b.paidPesewas,datedPaid,undatedPaid:b.paidPesewas-datedPaid,confirmedAt:b.confirmedAt}];
 });
}
export function confirmOwnerPendingBalance(s:ControlState,input:unknown){
 if(!s.ownerLegacyMigration?.completedAt||s.syntheticTestData||!s.staff.some(isSuperAdministrator))throw Error("Completed real owner migration required.");
 const x=input as {referenceHash:string;totalRepaymentPesewas:number;paidPesewas:number};
 if(!x||!/^[0-9a-f]{64}$/.test(x.referenceHash)||!Number.isSafeInteger(x.totalRepaymentPesewas)||!Number.isSafeInteger(x.paidPesewas)||x.totalRepaymentPesewas<=0||x.paidPesewas<0||x.paidPesewas>x.totalRepaymentPesewas)throw Error("Invalid confirmation.");
 const d=s.legacyDrafts?.find(d=>createHash("sha256").update(d.row.reference).digest("hex")===x.referenceHash&&d.createdPendingCustomer&&d.stagedBy===OWNER_MIGRATION_ACTOR);
 const c=d&&s.customers.find(c=>c.id===d.customerId&&c.active&&c.phone===d.row.phone&&c.branchId===d.row.branchId&&c.createdBy===OWNER_MIGRATION_ACTOR);
 if(!d||!c||s.servicing?.accounts.some(a=>a.legacy?.reference===d.row.reference)||s.customers.filter(a=>a.phone===c.phone||a.alternatePhone===c.phone).length!==1)throw Error("Unique original pending migration record required.");
 const dated=d.row.payments.reduce((n,p)=>n+p.amountPesewas,0);
 if(x.totalRepaymentPesewas!==d.row.repaymentPesewas||x.paidPesewas<dated)throw Error("Confirmation conflicts with the original contract or recorded payments.");
 if(d.confirmedBalance&&(d.confirmedBalance.totalRepaymentPesewas!==x.totalRepaymentPesewas||d.confirmedBalance.paidPesewas!==x.paidPesewas))throw Error("Existing confirmation differs; reconcile with auditor before updating.");
 if(!d.confirmedBalance){
  const at=new Date().toISOString();
  d.confirmedBalance={totalRepaymentPesewas:x.totalRepaymentPesewas,paidPesewas:x.paidPesewas,confirmedAt:at,confirmedBy:OWNER_MIGRATION_ACTOR};
  // Owner authorized login by primary phone + verification. No SMS is sent here.
  c.portalMigrationAuthorizedAt=at;c.portalPhoneConfirmedBy=OWNER_MIGRATION_ACTOR;c.portalBlocked=false;
  s.audit.unshift({at,actorId:OWNER_MIGRATION_ACTOR,action:"legacy.balance_confirmed",detail:d.row.reference+" — auditor-confirmed aggregate; dates and allocation pending. No transaction or journal posted."},{at,actorId:OWNER_MIGRATION_ACTOR,action:"legacy.phone_authorized",detail:c.id});
 }
 return {status:"completed",confirmedTotal:x.totalRepaymentPesewas,confirmedPaid:x.paidPesewas,balance:x.totalRepaymentPesewas-x.paidPesewas,datedPaid:dated,undatedPaid:x.paidPesewas-dated,portalAuthorized:!!c.portalMigrationAuthorizedAt&&!c.portalBlocked,postingChanged:false};
}
