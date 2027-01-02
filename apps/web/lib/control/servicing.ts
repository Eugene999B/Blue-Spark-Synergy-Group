import {confirmedPendingBalances} from "./legacy-balance.ts";
import {isSuperAdministrator,authorizationDetail,actorDisplayName,type Application,type ControlState,type Staff} from "./engine.ts";
import type {JournalLine} from "./journal";
import {initialLateInterest,totalDue,type LateInterest} from "./late-interest.ts";
import {allocatePayment} from "./payment-allocation.ts";
export {allocatePayment} from "./payment-allocation.ts";
import {accountMetrics,activePayment} from "./loan-metrics.ts";
import {revisionOf,completeness,cases} from "./case-files.ts";

export type Mapping={cash:string;principal:string;interest:string;fee:string;collateral:string};
export type ReleasePlan={id:string;applicationId:string;revision:string;releaseDate:string;firstDueDate?:string;createdAt:string;createdBy:string;mapping:Mapping;status:"planned"|"released"|"cancelled"};
export type Due={number:number;date:string;principalPesewas:number;interestPesewas:number;paymentPesewas:number;principalPaid:number;interestPaid:number};
export type LoanAccount={legacy?:import("./legacy-import").LegacyAccountMeta;lateInterest?:LateInterest;id:string;applicationId:string;customerId:string;branchId:string;releaseDate:string;receivedPesewas:number;principalPesewas:number;totalRepaymentPesewas:number;collateralHeldPesewas:number;collateralReturnedPesewas:number;mapping:Mapping;dues:Due[];releasedBy:string;releaseTransactionId:string};
export type Transaction={source?:"legacy_import";id:string;applicationId:string;branchId:string;kind:"release"|"payment"|"collateral_return"|"reversal";amountPesewas:number;date:string;method:"cash"|"bank"|"momo"|"cheque"|"legacy";reference:string;evidenceId:string;createdBy:string;createdAt:string;status:"pending"|"posted"|"returned";decisionReason?:string;reviewedBy?:string;reviewedAt?:string;agreementId?:string;signedEvidenceId?:string;planId?:string;principalPesewas?:number;interestPesewas?:number;lateInterestPesewas?:number;balanceAfterPesewas?:number;lines?:JournalLine[];reversesId?:string;reversedByTransactionId?:string;correctionReason?:string};
export type ServicingData={mapping?:Mapping;plans:ReleasePlan[];accounts:LoanAccount[];transactions:Transaction[];reconciliations?:Reconciliation[];followups?:Followup[]};
export type Reconciliation={id:string;transactionId:string;applicationId:string;branchId:string;statementDate:string;statementReference:string;actualPesewas:number;evidenceId:string;note:string;createdBy:string;createdAt:string;status:"pending"|"matched"|"exception"|"returned";reviewedBy?:string;reviewedAt?:string;returnReason?:string};
export type Followup={id:string;applicationId:string;branchId:string;kind:"contacted"|"promise"|"dispute"|"no_response";note:string;nextDate:string;promisePesewas?:number;createdBy:string;createdAt:string};
const data=(s:ControlState):ServicingData=>s.servicing??={plans:[],accounts:[],transactions:[]};
export const postingAllowed=()=>process.env.REAL_CUSTOMER_DATA_ENABLED==="true"&&(process.env.FINANCIAL_POSTING_ENABLED==="true"||process.env.BLUE_SPARK_LOAN_RECORDING_ENABLED==="true");
const today=()=>new Date().toISOString().slice(0,10);
function validDate(date:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw new Error("Choose a valid date.");return date;}
const dateWithOffset=(date:string,n:number,weekly:boolean)=>{const d=new Date(date+"T00:00:00Z");if(weekly)d.setUTCDate(d.getUTCDate()+n*7);else{const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));}return d.toISOString().slice(0,10);};
export function datedSchedule(a:Application,date:string,firstDueDate?:string):Due[]{validDate(date);if(firstDueDate){validDate(firstDueDate);if(firstDueDate<=date||firstDueDate>dateWithOffset(date,3,false))throw Error("First repayment must be after release and within three months.");}if(!a.price?.schedule.length||!a.policy)throw new Error("Verified schedule required.");return a.price.schedule.map(r=>({number:r.number,date:firstDueDate?dateWithOffset(firstDueDate,r.number-1,a.policy!.frequency==="WEEKLY"):dateWithOffset(date,r.number,a.policy!.frequency==="WEEKLY"),principalPesewas:r.principalPesewas,interestPesewas:r.interestPesewas,paymentPesewas:r.paymentPesewas,principalPaid:0,interestPaid:0}));}
const scope=(staff:Staff,p:readonly string[],branchId:string)=>staff.status==="active"&&(staff.branchId===branchId||staff.branchId===null&&p.includes("scope.all"));
const permissions=["lending.disburse","lending.collect","finance.read","lending.originate","lending.branch_review","lending.head_office","lending.reverse"];
export function servicingScope(s:ControlState,staff:Staff,p:readonly string[],id:string){const a=s.applications.find(x=>x.id===id);if(!a||!scope(staff,p,a.branchId)||!permissions.some(x=>p.includes(x))||p.includes("lending.originate")&&!p.some(x=>["lending.branch_review","lending.head_office","lending.disburse","lending.collect","finance.read","lending.reverse"].includes(x))&&a.originatedBy!==staff.id)throw new Error("Loan account unavailable.");return a;}
function requireAction(s:ControlState,staff:Staff,p:readonly string[],id:string,permission:string){const a=servicingScope(s,staff,p,id);if(!p.includes(permission))throw new Error("Permission required.");return a;}
function mapping(s:ControlState,m:Mapping|undefined){if(!m||typeof m!=="object")throw new Error("Set the loan accounting mapping in Settings.");const fields=[["cash","ASSET"],["principal","ASSET"],["interest","INCOME"],["fee","INCOME"],["collateral","LIABILITY"]] as const;
 if(new Set(fields.map(([k])=>m[k])).size!==fields.length||fields.some(([k,t])=>!s.ledgerAccounts?.some(a=>a.id===m[k]&&a.type===t&&a.active)))throw new Error("Choose five distinct, active accounts of the correct type.");return {...m};}
export function saveMapping(s:ControlState,staff:Staff,p:readonly string[],input:Mapping){if(staff.roleId!=="super"||!p.includes("scope.all")||staff.branchId!==null)throw new Error("Administrator access required.");const m=mapping(s,input);if(s.journalDrafts?.some(j=>j.status==="posted"&&!j.migrationOpening&&j.lines.some(l=>[m.principal,m.interest,m.fee,m.collateral].includes(l.accountId))))throw new Error("Select dedicated loan control accounts without manual journal activity.");data(s).mapping=m;audit(s,staff,"loan.mapping","Loan account mapping updated");}
function audit(s:ControlState,staff:Staff,action:string,detail:string){s.audit.unshift({at:new Date().toISOString(),actorId:staff.id,action,detail});}
export function openPlan(s:ControlState,id:string){return s.servicing?.plans.find(x=>x.applicationId===id&&x.status==="planned");}
export function accountFor(s:ControlState,id:string){return s.servicing?.accounts.find(x=>x.applicationId===id);}
export function outstanding(a:LoanAccount,asOf=today()){return totalDue(a,asOf);}
export function nextDue(a:LoanAccount){return a.dues.find(r=>r.paymentPesewas>r.principalPaid+r.interestPaid);}
export function isSettled(s:ControlState,id:string){const a=accountFor(s,id);return !!a&&outstanding(a)===0;}
function approved(s:ControlState,a:Application){
 if(a.status!=="approved"||!a.price||!a.policy||!a.termsVersion||!completeness(s,a.customerId).ready||!s.customers.some(c=>c.id===a.customerId&&c.active)||!s.customerPortal?.kyc.some(k=>k.customerId===a.customerId&&k.status==="verified"&&k.method==="authorized_biometric"&&k.verifiedAt&&k.reference&&k.verifiedBy===a.identityReviewedBy))throw new Error("Approved file, versioned terms and verified KYC required.");
 if(!cases(s).terms.some(t=>t.version===a.termsVersion))throw new Error("Agreement terms version unavailable.");
 if(!s.branches.some(b=>b.id===a.branchId&&b.active))throw new Error("Branch is closed.");
 if(![a.principalPesewas,a.interestPesewas,a.repaymentPesewas,a.price.processingFeePesewas,a.price.collateralPesewas,a.price.netBeforeOldLoanPesewas].every(n=>Number.isSafeInteger(n)&&n>=0)||a.principalPesewas+a.interestPesewas!==a.repaymentPesewas||a.price.processingFeePesewas!==a.feePesewas||a.price.riskPremiumPesewas!==0||a.price.netBeforeOldLoanPesewas<=0||a.price.netBeforeOldLoanPesewas+a.price.processingFeePesewas+a.price.collateralPesewas!==a.principalPesewas)throw new Error("Release figures do not reconcile.");
 const rows=a.price.schedule;if(!rows.length||rows.some((r,i)=>r.number!==i+1||![r.principalPesewas,r.interestPesewas,r.paymentPesewas].every(n=>Number.isSafeInteger(n)&&n>=0)||r.principalPesewas+r.interestPesewas!==r.paymentPesewas)||rows.reduce((n,r)=>n+r.principalPesewas,0)!==a.principalPesewas||rows.reduce((n,r)=>n+r.paymentPesewas,0)!==a.repaymentPesewas)throw new Error("Repayment schedule does not reconcile.");
 // Legacy late-rate products without the disclosed calculation basis, rebates, refinance and suspense remain unsupported.
 if(Number(a.policy.lateAnnualRatePercent)!==0&&a.policy.lateInterestBasis!=="OVERDUE_PRINCIPAL"||a.policy.earlySettlement!=="CONTRACTUAL_REMAINING"||a.policy.allowTopUp||a.policy.allowRefinance||a.policy.surplus!=="REJECT")throw new Error("This product needs additional servicing policy support before release.");
 return a;
}
export function createPlan(s:ControlState,staff:Staff,p:readonly string[],id:string,releaseDate:string,firstDueDate?:string){
 const a=approved(s,requireAction(s,staff,p,id,"lending.disburse"));
 validDate(releaseDate);if(releaseDate<today()||releaseDate>dateWithOffset(today(),1,false))throw new Error("Choose a proposed release date within the next month.");
 if(accountFor(s,id)||openPlan(s,id))throw new Error("A release plan or account already exists.");
 const m=mapping(s,s.servicing?.mapping);
 datedSchedule(a,releaseDate,firstDueDate);
 const plan:ReleasePlan={id:crypto.randomUUID(),applicationId:id,revision:revisionOf(a),releaseDate,firstDueDate,createdAt:new Date().toISOString(),createdBy:staff.id,mapping:m,status:"planned"};data(s).plans.push(plan);audit(s,staff,"loan.plan",id);return plan;
}
export function cancelPlan(s:ControlState,staff:Staff,p:readonly string[],id:string,reason:string){
 requireAction(s,staff,p,id,"lending.disburse");const plan=openPlan(s,id);if(!plan||data(s).transactions.some(t=>t.applicationId===id&&t.status==="pending"))throw new Error("Return pending transaction before cancelling this plan.");if(reason.trim().length<5||reason.length>180)throw new Error("Enter cancellation reason.");plan.status="cancelled";audit(s,staff,"loan.plan_cancel",id+" / "+reason.trim());
}
function txEvidence(s:ControlState,a:Application,id:string){const f=cases(s).evidence.find(f=>f.id===id&&f.customerId===a.customerId&&(!f.applicationId||f.applicationId===a.id)&&!f.archivedAt&&f.kind==="transaction-proof");if(!f)throw new Error("Upload the transaction evidence on the customer file and select it.");return f;}
function agreement(s:ControlState,a:Application,plan:ReleasePlan,agreementId:string,signedEvidenceId:string){
 const issued=cases(s).issued.find(d=>d.id===agreementId&&d.applicationId===a.id&&d.kind==="dated-agreement"&&d.planId===plan.id&&d.revision===revisionOf(a)&&d.termsVersion===a.termsVersion);
 const signed=cases(s).evidence.find(f=>f.id===signedEvidenceId&&f.customerId===a.customerId&&(!f.applicationId||f.applicationId===a.id)&&f.kind==="signed-agreement"&&!f.archivedAt&&!!issued&&f.createdAt>=issued.issuedAt);
 const disclosure=cases(s).issued.some(d=>d.applicationId===a.id&&d.kind==="disclosure"&&d.revision===revisionOf(a)&&d.termsVersion===a.termsVersion);
 if(!issued||!signed||!disclosure||s.servicing?.transactions.some(t=>t.applicationId!==a.id&&t.signedEvidenceId===signedEvidenceId&&t.status!=="returned"))throw new Error("Issue dated agreement and current disclosure; upload signed agreement after issuance.");
}
type TxInput={id:string;kind:Transaction["kind"];amountPesewas:number;date:string;method:Transaction["method"];reference:string;evidenceId:string;agreementId?:string;signedEvidenceId?:string;attested:boolean;reversesId?:string;correctionReason?:string};
export function createTransaction(s:ControlState,staff:Staff,p:readonly string[],x:TxInput){
 if(!["release","payment","collateral_return","reversal"].includes(x.kind))throw new Error("Unknown transaction type.");
 if(x.id.startsWith("bs-test-v1-"))throw new Error("Synthetic records are read-only.");
 const a=requireAction(s,staff,p,x.id,x.kind==="reversal"?"lending.reverse":x.kind==="payment"?"lending.collect":"lending.disburse");if(x.attested!==true)throw new Error("Confirm the external transaction happened and evidence matches.");
 validDate(x.date);if(x.date>today())throw new Error("Actual transaction date cannot be in the future.");
 if(!["cash","bank","momo","cheque"].includes(x.method))throw new Error("Choose the actual external payment method.");
 const reference=String(x.reference||"").trim().toUpperCase();if(!/^[A-Z0-9][A-Z0-9 /_.-]{3,69}$/.test(reference))throw new Error("Enter a valid external transaction reference.");
 const d=data(s);if(s.journalDrafts?.some(j=>j.status==="posted"&&j.sourceReference===reference)||d.transactions.some(t=>t.status!=="returned"&&(t.reference===reference||t.applicationId===a.id&&t.status==="pending")))throw new Error("Duplicate reference or unresolved pending transaction.");
 const evidence=txEvidence(s,a,x.evidenceId);if(d.transactions.some(t=>t.status!=="returned"&&t.evidenceId===evidence.id))throw new Error("This evidence was already used for a transaction.");
 let planId:string|undefined;
 if(x.kind==="release"){approved(s,a);const plan=openPlan(s,a.id);if(!plan||accountFor(s,a.id)||plan.releaseDate!==x.date||plan.revision!==revisionOf(a)||x.amountPesewas!==a.price!.netBeforeOldLoanPesewas)throw new Error("Match the current release plan, date and net proceeds.");agreement(s,a,plan,String(x.agreementId||""),String(x.signedEvidenceId||""));planId=plan.id;}
 else {const ac=accountFor(s,a.id);if(!ac||x.date<ac.releaseDate)throw new Error("No released account for this date.");if(ac.legacy&&!ac.legacy.openingPostedAt)throw Error("Reconcile this imported loan opening balance before recording new payments.");if(ac.legacy?.openingPostedAt&&x.date<ac.legacy.openingPostedAt.slice(0,10))throw Error("New transactions cannot predate the migration opening balance.");if(d.transactions.some(t=>t.applicationId===a.id&&t.status==="posted"&&t.date>x.date))throw new Error("Do not backdate a transaction behind a confirmed entry.");
 if(x.kind==="reversal"){if(!s.customers.some(c=>c.id===a.customerId&&c.active)||!s.branches.some(b=>b.id===a.branchId&&b.active))throw new Error("Restore the customer and branch before correcting a settled loan.");const original=reversible(d,a.id,String(x.reversesId||""));if(x.amountPesewas!==original.amountPesewas||x.method!==original.method||String(x.correctionReason||"").trim().length<8||String(x.correctionReason||"").length>180)throw new Error("Match the original amount and method; give a correction reason.");}else if(x.kind==="payment")allocatePayment(ac,x.amountPesewas,a.policy!.allowPartial,x.date);else if(outstanding(ac,x.date)!==0||x.amountPesewas!==ac.collateralHeldPesewas-ac.collateralReturnedPesewas||x.amountPesewas<=0)throw new Error("Return the full remaining collateral only after settlement.");}
 if(!Number.isSafeInteger(x.amountPesewas)||x.amountPesewas<=0)throw new Error("Enter an exact positive amount in pesewas.");
 const t:Transaction={id:crypto.randomUUID(),applicationId:a.id,branchId:a.branchId,kind:x.kind,amountPesewas:x.amountPesewas,date:x.date,method:x.method,reference,evidenceId:evidence.id,createdBy:staff.id,createdAt:new Date().toISOString(),status:"pending",agreementId:x.kind==="release"?x.agreementId:undefined,signedEvidenceId:x.kind==="release"?x.signedEvidenceId:undefined,planId,reversesId:x.kind==="reversal"?x.reversesId:undefined,correctionReason:x.kind==="reversal"?String(x.correctionReason).trim():undefined};d.transactions.push(t);audit(s,staff,"loan.transaction_prepare",t.id);return t;
}
function reversible(d:ServicingData,applicationId:string,target:string){
 const original=d.transactions.filter(t=>t.applicationId===applicationId&&t.status==="posted"&&t.kind!=="reversal"&&!t.reversedByTransactionId).at(-1);
 if(!original||original.source==="legacy_import"||original.id!==target||!["payment","collateral_return"].includes(original.kind)||!original.lines?.length||!original.reviewedAt||!original.reviewedBy)throw new Error("Only the latest effective payment or collateral refund may be reversed. Release reversals require separate operational review.");
 return original;
}
function inverse(s:ControlState,d:ServicingData,a:Application,ac:LoanAccount,t:Transaction){
 if(!s.customers.some(c=>c.id===a.customerId&&c.active)||!s.branches.some(b=>b.id===a.branchId&&b.active))throw new Error("Restore the customer and branch before correcting a settled loan.");
 const original=reversible(d,a.id,String(t.reversesId||""));
 if(t.amountPesewas!==original.amountPesewas||t.method!==original.method||t.date<original.date)throw new Error("Reversal no longer matches original transaction.");
 const lines=original.lines!.map(l=>({accountId:l.accountId,debitPesewas:l.creditPesewas,creditPesewas:l.debitPesewas}));
 if(lines.some(l=>![l.debitPesewas,l.creditPesewas].every(n=>Number.isSafeInteger(n)&&n>=0))||lines.reduce((n,l)=>n+BigInt(l.debitPesewas)-BigInt(l.creditPesewas),BigInt(0))!==BigInt(0))throw new Error("Original posting does not reconcile.");
 if(original.kind==="payment"){
  if(ac.collateralReturnedPesewas>0)throw new Error("Reverse the returned collateral before reopening a repayment.");
  const originalDues=ac.dues.map(r=>({...r,principalPaid:0,interestPaid:0}));const replay={...ac,dues:originalDues,lateInterest:ac.lateInterest?initialLateInterest(ac.releaseDate,ac.lateInterest.ratePercent,ac.lateInterest.graceDays,ac.lateInterest.mode,ac.lateInterest.intervalDays):undefined};
  for(const p of d.transactions.filter(p=>p.id!==original.id&&p.applicationId===a.id&&activePayment(p))){const allocation=allocatePayment(replay,p.amountPesewas,a.policy!.allowPartial,p.date);if(allocation.principal!==p.principalPesewas||allocation.interest!==p.interestPesewas||allocation.penalty!==(p.lateInterestPesewas||0))throw new Error("Repayment history needs reconciliation before correction.");replay.dues=allocation.dues;replay.lateInterest=allocation.lateInterest;}
  const cp=ac.dues.reduce((n,r)=>n+r.principalPaid,0)-replay.dues.reduce((n,r)=>n+r.principalPaid,0),ci=ac.dues.reduce((n,r)=>n+r.interestPaid,0)-replay.dues.reduce((n,r)=>n+r.interestPaid,0);
  const latePaid=(ac.lateInterest?.paidPesewas||0)-(replay.lateInterest?.paidPesewas||0);
  if(cp!==original.principalPesewas||ci!==original.interestPesewas||latePaid!==(original.lateInterestPesewas||0)||cp+ci+latePaid!==original.amountPesewas)throw new Error("Repayment history needs reconciliation before correction.");
  ac.dues=replay.dues;ac.lateInterest=replay.lateInterest;
 }else{
  if(ac.collateralReturnedPesewas!==original.amountPesewas)throw new Error("Collateral history does not reconcile.");
  ac.collateralReturnedPesewas=0;
 }
 original.reversedByTransactionId=t.id;return lines;
}
function entry(accountId:string,amount:number,debit:boolean):JournalLine{return {accountId,debitPesewas:debit?amount:0,creditPesewas:debit?0:amount};}
export function reviewTransaction(s:ControlState,staff:Staff,p:readonly string[],id:string,confirm:boolean,reason:string,enabled:boolean){
 const d=data(s),t=d.transactions.find(t=>t.id===id);if(!t||t.applicationId.startsWith("bs-test-v1-")||t.status!=="pending"||t.createdBy===staff.id&&!isSuperAdministrator(staff)||!p.includes("finance.review")||!p.includes("finance.read")||!scope(staff,p,t.branchId))throw new Error("An independent finance reviewer must decide this transaction.");
 if(!confirm){if(reason.trim().length<5||reason.length>180)throw new Error("Enter a return reason.");t.status="returned";t.decisionReason=reason.trim();t.reviewedAt=new Date().toISOString();t.reviewedBy=staff.id;audit(s,staff,"loan.transaction_return",authorizationDetail(staff,id));return;}
 if(!enabled)throw new Error("Financial posting has not been commissioned. No transaction can be confirmed.");
 if(t.date>today()||s.journalDrafts?.some(j=>j.status==="posted"&&j.sourceReference===t.reference)||d.transactions.some(x=>x.id!==t.id&&x.status==="posted"&&(x.reference===t.reference||x.evidenceId===t.evidenceId||x.applicationId===t.applicationId&&x.date>t.date)))throw new Error("Transaction conflicts with a confirmed entry.");
 const a=servicingScope(s,staff,p,t.applicationId);txEvidence(s,a,t.evidenceId);let lines:JournalLine[]=[];
 if(t.kind==="release"){approved(s,a);const plan=openPlan(s,a.id);if(!plan||plan.id!==t.planId||plan.releaseDate!==t.date||accountFor(s,a.id)||plan.revision!==revisionOf(a)||t.amountPesewas!==a.price!.netBeforeOldLoanPesewas)throw new Error("Release plan changed.");
 agreement(s,a,plan,t.agreementId!,t.signedEvidenceId!);const m=mapping(s,plan.mapping);
 const ac:LoanAccount={id:"LN-"+crypto.randomUUID(),applicationId:a.id,customerId:a.customerId,branchId:a.branchId,releaseDate:t.date,lateInterest:Number(a.policy!.lateAnnualRatePercent)>0?initialLateInterest(t.date,a.policy!.lateAnnualRatePercent,a.policy!.graceDays,a.policy!.lateMode,a.policy!.lateIntervalDays):undefined,receivedPesewas:t.amountPesewas,principalPesewas:a.principalPesewas,totalRepaymentPesewas:a.repaymentPesewas,collateralHeldPesewas:a.price!.collateralPesewas,collateralReturnedPesewas:0,mapping:m,dues:datedSchedule(a,t.date,plan.firstDueDate),releasedBy:staff.id,releaseTransactionId:t.id};
 lines=[entry(m.principal,a.principalPesewas,true),entry(m.cash,t.amountPesewas,false),entry(m.fee,a.price!.processingFeePesewas,false),entry(m.collateral,a.price!.collateralPesewas,false)];d.accounts.push(ac);plan.status="released";t.balanceAfterPesewas=outstanding(ac,t.date);
 }else{const ac=accountFor(s,a.id);if(!ac)throw new Error("Account unavailable.");const m=mapping(s,ac.mapping);
 if(t.kind==="reversal"){lines=inverse(s,d,a,ac,t);}else if(t.kind==="payment"){const alloc=allocatePayment(ac,t.amountPesewas,a.policy!.allowPartial,t.date);ac.dues=alloc.dues;ac.lateInterest=alloc.lateInterest;t.principalPesewas=alloc.principal;t.interestPesewas=alloc.interest;t.lateInterestPesewas=alloc.penalty;lines=[entry(m.cash,t.amountPesewas,true),entry(m.principal,alloc.principal,false),entry(m.interest,alloc.interest+alloc.penalty,false)];}
 else{if(outstanding(ac,t.date)!==0||t.amountPesewas!==ac.collateralHeldPesewas-ac.collateralReturnedPesewas||t.amountPesewas<=0)throw new Error("Collateral is not refundable yet.");ac.collateralReturnedPesewas+=t.amountPesewas;lines=[entry(m.collateral,t.amountPesewas,true),entry(m.cash,t.amountPesewas,false)];}
 t.balanceAfterPesewas=outstanding(ac,t.date);}
 lines=lines.filter(l=>l.debitPesewas||l.creditPesewas);if(lines.reduce((n,l)=>n+BigInt(l.debitPesewas)-BigInt(l.creditPesewas),BigInt(0))!==BigInt(0))throw new Error("Unbalanced posting.");
 t.lines=lines;t.status="posted";t.reviewedAt=new Date().toISOString();t.reviewedBy=staff.id;audit(s,staff,"loan.transaction_post",authorizationDetail(staff,id));
}
export function servicingView(s:ControlState,staff:Staff,p:readonly string[]){
 const d=data(s),visible=s.applications.filter(a=>{try{servicingScope(s,staff,p,a.id);return a.status==="approved"||!!accountFor(s,a.id);}catch{return false;}});
 const ids=new Set(visible.map(a=>a.id));return {pendingConfirmed:confirmedPendingBalances(s).filter(a=>scope(staff,p,a.branchId)&&p.some(k=>["lending.collect","lending.branch_review","lending.head_office","lending.disburse","finance.read","lending.reverse"].includes(k))),enabled:postingAllowed(),mappingConfigured:!!d.mapping,mapping:staff.roleId==="super"?d.mapping:undefined,accounts:staff.roleId==="super"?s.ledgerAccounts||[]:[],files:visible.map(a=>({allowPartial:!!a.policy?.allowPartial,id:a.id,customer:s.customers.find(c=>c.id===a.customerId)?.name||"Customer",customerId:a.customerId,principalPesewas:a.principalPesewas,netPesewas:accountFor(s,a.id)?.legacy?accountFor(s,a.id)?.receivedPesewas:a.price?.netBeforeOldLoanPesewas,repaymentPesewas:a.repaymentPesewas,account:accountFor(s,a.id)?{...accountFor(s,a.id)!,legacy:accountFor(s,a.id)!.legacy?{...accountFor(s,a.id)!.legacy,guarantorPhone:p.includes("customers.write")?accountFor(s,a.id)!.legacy!.guarantorPhone:undefined}:undefined}:undefined,metrics:accountFor(s,a.id)?accountMetrics(accountFor(s,a.id)!):undefined,followups:p.some(k=>["lending.collect","lending.branch_review","lending.head_office","finance.read"].includes(k))?(d.followups||[]).filter(f=>f.applicationId===a.id):[],reconciliations:p.includes("finance.read")?(d.reconciliations||[]).filter(f=>f.applicationId===a.id):[],plan:openPlan(s,a.id),dates:openPlan(s,a.id)?datedSchedule(a,openPlan(s,a.id)!.releaseDate,openPlan(s,a.id)!.firstDueDate):[],evidence:cases(s).evidence.filter(f=>f.customerId===a.customerId&&(!f.applicationId||f.applicationId===a.id)&&!f.archivedAt&&["transaction-proof","signed-agreement","reconciliation-proof"].includes(f.kind)&&(f.kind!=="reconciliation-proof"||p.includes("finance.read"))).map(f=>({id:f.id,kind:f.kind,mime:f.mime,createdAt:f.createdAt})),agreements:cases(s).issued.filter(i=>i.applicationId===a.id&&i.kind==="dated-agreement").map(i=>({id:i.id,planId:i.planId,issuedAt:i.issuedAt})),transactions:d.transactions.filter(t=>t.applicationId===a.id&&ids.has(t.applicationId)).map(t=>({...t,createdByName:actorDisplayName(s,t.createdBy)||"Staff",reviewedByName:actorDisplayName(s,t.reviewedBy)}))}))};
}

export function createReconciliation(s:ControlState,staff:Staff,p:readonly string[],input:{transactionId:string;statementDate:string;statementReference:string;actualPesewas:number;evidenceId:string;note:string}){
 const d=data(s),t=d.transactions.find(t=>t.id===input.transactionId&&t.status==="posted");
 if(!t||t.source==="legacy_import"||!p.includes("finance.read"))throw new Error("Confirmed external transaction unavailable.");
 const a=requireAction(s,staff,p,t.applicationId,"finance.reconcile");
 const records=d.reconciliations??=[];
 if(records.some(r=>r.transactionId===t.id&&["pending","matched"].includes(r.status)))throw new Error("Resolve the existing reconciliation first.");
 if(!isSuperAdministrator(staff)&&(t.createdBy===staff.id||t.reviewedBy===staff.id))throw new Error("Reconciliation must be prepared by someone independent of the transaction.");
 const date=validDate(input.statementDate),reference=String(input.statementReference||"").trim().toUpperCase(),note=String(input.note||"").trim();
 if(date<t.date||date>today()||!Number.isSafeInteger(input.actualPesewas)||input.actualPesewas<0||!/^[A-Z0-9][A-Z0-9 /_.-]{3,69}$/.test(reference)||note.length<5||note.length>180)throw new Error("Enter actual statement date, reference, exact amount and review note.");
 const f=cases(s).evidence.find(f=>f.id===input.evidenceId&&f.customerId===a.customerId&&f.applicationId===a.id&&f.kind==="reconciliation-proof"&&!f.archivedAt);
 if(!f||records.some(r=>r.status!=="returned"&&(r.evidenceId===f.id||r.statementReference===reference&&r.transactionId!==t.id)))throw new Error("Select separate, unused reconciliation evidence and reference.");
 const r:Reconciliation={id:crypto.randomUUID(),transactionId:t.id,applicationId:a.id,branchId:a.branchId,statementDate:date,statementReference:reference,actualPesewas:input.actualPesewas,evidenceId:f.id,note,createdBy:staff.id,createdAt:new Date().toISOString(),status:"pending"};
 records.push(r);audit(s,staff,"loan.reconciliation_prepare",r.id);return r;
}
export function reviewReconciliation(s:ControlState,staff:Staff,p:readonly string[],id:string,confirm:boolean,reason:string){
 const d=data(s),r=d.reconciliations?.find(r=>r.id===id&&r.status==="pending"),t=d.transactions.find(t=>t.id===r?.transactionId&&t.status==="posted");
 if(!r||!t||!p.includes("finance.read")||!p.includes("finance.review")||!isSuperAdministrator(staff)&&(r.createdBy===staff.id||t.createdBy===staff.id))throw new Error("An independent finance reviewer must decide this reconciliation.");
 servicingScope(s,staff,p,t.applicationId);
 if(!confirm&&(reason.trim().length<5||reason.length>180))throw new Error("Enter return reason.");
 if(confirm&&!cases(s).evidence.some(f=>f.id===r.evidenceId&&f.applicationId===r.applicationId&&f.customerId===s.applications.find(a=>a.id===r.applicationId)?.customerId&&!f.archivedAt&&f.kind==="reconciliation-proof"))throw new Error("Reconciliation evidence unavailable.");
 r.status=confirm?r.actualPesewas===t.amountPesewas?"matched":"exception":"returned";r.reviewedBy=staff.id;r.reviewedAt=new Date().toISOString();r.returnReason=confirm?undefined:reason.trim();audit(s,staff,"loan.reconciliation_"+r.status,authorizationDetail(staff,r.id));
}
export function addFollowup(s:ControlState,staff:Staff,p:readonly string[],input:{id:string;kind:Followup["kind"];note:string;nextDate:string;promisePesewas?:number}){
 const a=requireAction(s,staff,p,input.id,"lending.collect"),ac=accountFor(s,a.id);
 if(!ac||outstanding(ac)<=0)throw new Error("No outstanding confirmed loan.");
 const note=String(input.note||"").trim(),date=validDate(input.nextDate);
 if(!["contacted","promise","dispute","no_response"].includes(input.kind)||note.length<5||note.length>300||date<today()||date>dateWithOffset(today(),3,false))throw new Error("Choose a valid contact outcome, note and follow-up within the next three months.");
 if(input.kind==="promise"&&(!Number.isSafeInteger(input.promisePesewas)||input.promisePesewas!<=0||input.promisePesewas!>outstanding(ac)))throw new Error("Promise amount must be positive and within the contractual balance.");
 const f:Followup={id:crypto.randomUUID(),applicationId:a.id,branchId:a.branchId,kind:input.kind,note,nextDate:date,promisePesewas:input.kind==="promise"?input.promisePesewas:undefined,createdBy:staff.id,createdAt:new Date().toISOString()};
 (data(s).followups??=[]).push(f);audit(s,staff,"loan.followup",f.id);return f;
}

