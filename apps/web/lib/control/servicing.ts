import type {Application,ControlState,Staff} from "./engine";
import type {JournalLine} from "./journal";
import {revisionOf,completeness,cases} from "./case-files.ts";

export type Mapping={cash:string;principal:string;interest:string;fee:string;collateral:string};
export type ReleasePlan={id:string;applicationId:string;revision:string;releaseDate:string;createdAt:string;createdBy:string;mapping:Mapping;status:"planned"|"released"|"cancelled"};
export type Due={number:number;date:string;principalPesewas:number;interestPesewas:number;paymentPesewas:number;principalPaid:number;interestPaid:number};
export type LoanAccount={id:string;applicationId:string;customerId:string;branchId:string;releaseDate:string;receivedPesewas:number;principalPesewas:number;totalRepaymentPesewas:number;collateralHeldPesewas:number;collateralReturnedPesewas:number;mapping:Mapping;dues:Due[];releasedBy:string;releaseTransactionId:string};
export type Transaction={id:string;applicationId:string;branchId:string;kind:"release"|"payment"|"collateral_return";amountPesewas:number;date:string;method:"cash"|"bank"|"momo";reference:string;evidenceId:string;createdBy:string;createdAt:string;status:"pending"|"posted"|"returned";decisionReason?:string;reviewedBy?:string;reviewedAt?:string;agreementId?:string;signedEvidenceId?:string;planId?:string;principalPesewas?:number;interestPesewas?:number;balanceAfterPesewas?:number;lines?:JournalLine[]};
export type ServicingData={mapping?:Mapping;plans:ReleasePlan[];accounts:LoanAccount[];transactions:Transaction[]};
const data=(s:ControlState):ServicingData=>s.servicing??={plans:[],accounts:[],transactions:[]};
export const postingAllowed=()=>process.env.FINANCIAL_POSTING_ENABLED==="true"&&process.env.REAL_CUSTOMER_DATA_ENABLED==="true";
const today=()=>new Date().toISOString().slice(0,10);
function validDate(date:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw new Error("Choose a valid date.");return date;}
const dateWithOffset=(date:string,n:number,weekly:boolean)=>{const d=new Date(date+"T00:00:00Z");if(weekly)d.setUTCDate(d.getUTCDate()+n*7);else{const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));}return d.toISOString().slice(0,10);};
export function datedSchedule(a:Application,date:string):Due[]{validDate(date);if(!a.price?.schedule.length||!a.policy)throw new Error("Verified schedule required.");return a.price.schedule.map(r=>({number:r.number,date:dateWithOffset(date,r.number,a.policy!.frequency==="WEEKLY"),principalPesewas:r.principalPesewas,interestPesewas:r.interestPesewas,paymentPesewas:r.paymentPesewas,principalPaid:0,interestPaid:0}));}
const scope=(staff:Staff,p:readonly string[],branchId:string)=>staff.status==="active"&&(staff.branchId===branchId||staff.branchId===null&&p.includes("scope.all"));
const permissions=["lending.disburse","lending.collect","finance.read","lending.originate","lending.branch_review","lending.head_office"];
export function servicingScope(s:ControlState,staff:Staff,p:readonly string[],id:string){const a=s.applications.find(x=>x.id===id);if(!a||!scope(staff,p,a.branchId)||!permissions.some(x=>p.includes(x))||p.includes("lending.originate")&&!p.some(x=>["lending.branch_review","lending.head_office","lending.disburse","lending.collect","finance.read"].includes(x))&&a.originatedBy!==staff.id)throw new Error("Loan account unavailable.");return a;}
function requireAction(s:ControlState,staff:Staff,p:readonly string[],id:string,permission:string){const a=servicingScope(s,staff,p,id);if(!p.includes(permission))throw new Error("Permission required.");return a;}
function mapping(s:ControlState,m:Mapping|undefined){if(!m||typeof m!=="object")throw new Error("Set the loan accounting mapping in Settings.");const fields=[["cash","ASSET"],["principal","ASSET"],["interest","INCOME"],["fee","INCOME"],["collateral","LIABILITY"]] as const;
 if(new Set(fields.map(([k])=>m[k])).size!==fields.length||fields.some(([k,t])=>!s.ledgerAccounts?.some(a=>a.id===m[k]&&a.type===t&&a.active)))throw new Error("Choose five distinct, active accounts of the correct type.");return {...m};}
export function saveMapping(s:ControlState,staff:Staff,p:readonly string[],input:Mapping){if(staff.roleId!=="super"||!p.includes("scope.all")||staff.branchId!==null)throw new Error("Administrator access required.");data(s).mapping=mapping(s,input);audit(s,staff,"loan.mapping","Loan account mapping updated");}
function audit(s:ControlState,staff:Staff,action:string,detail:string){s.audit.unshift({at:new Date().toISOString(),actorId:staff.id,action,detail});}
export function openPlan(s:ControlState,id:string){return s.servicing?.plans.find(x=>x.applicationId===id&&x.status==="planned");}
export function accountFor(s:ControlState,id:string){return s.servicing?.accounts.find(x=>x.applicationId===id);}
export function outstanding(a:LoanAccount){return a.dues.reduce((n,r)=>n+r.paymentPesewas-r.principalPaid-r.interestPaid,0);}
export function nextDue(a:LoanAccount){return a.dues.find(r=>r.paymentPesewas>r.principalPaid+r.interestPaid);}
export function isSettled(s:ControlState,id:string){const a=accountFor(s,id);return !!a&&outstanding(a)===0;}
function approved(s:ControlState,a:Application){
 if(a.status!=="approved"||!a.price||!a.policy||!a.termsVersion||!completeness(s,a.customerId).ready||!s.customers.some(c=>c.id===a.customerId&&c.active)||!s.customerPortal?.kyc.some(k=>k.customerId===a.customerId&&k.status==="verified"&&k.verifiedAt&&k.reference&&k.verifiedBy===a.identityReviewedBy))throw new Error("Approved file, versioned terms and independently verified KYC required.");
 if(!s.branches.some(b=>b.id===a.branchId&&b.active))throw new Error("Branch is closed.");
 if(a.price.riskPremiumPesewas!==0||a.price.netBeforeOldLoanPesewas<=0||a.price.netBeforeOldLoanPesewas+a.price.processingFeePesewas+a.price.collateralPesewas!==a.principalPesewas)throw new Error("Release figures do not reconcile.");
 const rows=a.price.schedule;if(!rows.length||rows.some((r,i)=>r.number!==i+1||![r.principalPesewas,r.interestPesewas,r.paymentPesewas].every(n=>Number.isSafeInteger(n)&&n>=0)||r.principalPesewas+r.interestPesewas!==r.paymentPesewas)||rows.reduce((n,r)=>n+r.principalPesewas,0)!==a.principalPesewas||rows.reduce((n,r)=>n+r.paymentPesewas,0)!==a.repaymentPesewas)throw new Error("Repayment schedule does not reconcile.");
 // Do not support contracts requiring unimplemented penalty, rebate, refinance or suspense engines.
 if(Number(a.policy.lateAnnualRatePercent)!==0||a.policy.earlySettlement!=="CONTRACTUAL_REMAINING"||a.policy.allowTopUp||a.policy.allowRefinance||a.policy.surplus!=="REJECT")throw new Error("This product needs additional servicing policy support before release.");
 return a;
}
export function createPlan(s:ControlState,staff:Staff,p:readonly string[],id:string,releaseDate:string){
 const a=approved(s,requireAction(s,staff,p,id,"lending.disburse"));
 validDate(releaseDate);if(releaseDate<today()||releaseDate>dateWithOffset(today(),1,false))throw new Error("Choose a proposed release date within the next month.");
 if(accountFor(s,id)||openPlan(s,id))throw new Error("A release plan or account already exists.");
 const m=mapping(s,s.servicing?.mapping);
 const plan:ReleasePlan={id:crypto.randomUUID(),applicationId:id,revision:revisionOf(a),releaseDate,createdAt:new Date().toISOString(),createdBy:staff.id,mapping:m,status:"planned"};data(s).plans.push(plan);audit(s,staff,"loan.plan",id);return plan;
}
export function cancelPlan(s:ControlState,staff:Staff,p:readonly string[],id:string,reason:string){
 requireAction(s,staff,p,id,"lending.disburse");const plan=openPlan(s,id);if(!plan||data(s).transactions.some(t=>t.applicationId===id&&t.status==="pending"))throw new Error("Return pending transaction before cancelling this plan.");if(reason.trim().length<5)throw new Error("Enter cancellation reason.");plan.status="cancelled";audit(s,staff,"loan.plan_cancel",id);
}
function txEvidence(s:ControlState,a:Application,id:string){const f=cases(s).evidence.find(f=>f.id===id&&f.customerId===a.customerId&&!f.archivedAt&&f.kind==="transaction-proof");if(!f)throw new Error("Upload the transaction evidence on the customer file and select it.");return f;}
function agreement(s:ControlState,a:Application,plan:ReleasePlan,agreementId:string,signedEvidenceId:string){
 const issued=cases(s).issued.find(d=>d.id===agreementId&&d.applicationId===a.id&&d.kind==="dated-agreement"&&d.planId===plan.id&&d.revision===revisionOf(a)&&d.termsVersion===a.termsVersion);
 const signed=cases(s).evidence.find(f=>f.id===signedEvidenceId&&f.customerId===a.customerId&&f.kind==="signed-agreement"&&!f.archivedAt&&!!issued&&f.createdAt>=issued.issuedAt);
 const disclosure=cases(s).issued.some(d=>d.applicationId===a.id&&d.kind==="disclosure"&&d.revision===revisionOf(a)&&d.termsVersion===a.termsVersion);
 if(!issued||!signed||!disclosure||s.servicing?.transactions.some(t=>t.applicationId!==a.id&&t.signedEvidenceId===signedEvidenceId&&t.status!=="returned"))throw new Error("Issue dated agreement and current disclosure; upload signed agreement after issuance.");
}
export function allocatePayment(account:LoanAccount,amount:number,partial:boolean){
 if(!Number.isSafeInteger(amount)||amount<=0||amount>outstanding(account))throw new Error("Amount exceeds the remaining contractual balance or is invalid.");
 const dues=account.dues.map(d=>({...d}));let left=amount,principal=0,interest=0;
 for(const r of dues){if(!left)break;const i=Math.min(left,r.interestPesewas-r.interestPaid);r.interestPaid+=i;left-=i;interest+=i;const p=Math.min(left,r.principalPesewas-r.principalPaid);r.principalPaid+=p;left-=p;principal+=p;if(!partial&&r.principalPaid+r.interestPaid!==r.paymentPesewas)throw new Error("This product requires full instalments.");}
 if(left||principal+interest!==amount)throw new Error("Repayment allocation did not reconcile.");return {dues,principal,interest};
}
type TxInput={id:string;kind:Transaction["kind"];amountPesewas:number;date:string;method:Transaction["method"];reference:string;evidenceId:string;agreementId?:string;signedEvidenceId?:string;attested:boolean};
export function createTransaction(s:ControlState,staff:Staff,p:readonly string[],x:TxInput){
 if(!["release","payment","collateral_return"].includes(x.kind))throw new Error("Unknown transaction type.");
 const a=requireAction(s,staff,p,x.id,x.kind==="payment"?"lending.collect":"lending.disburse");if(x.attested!==true)throw new Error("Confirm the external transaction happened and evidence matches.");
 validDate(x.date);if(x.date>today())throw new Error("Actual transaction date cannot be in the future.");
 if(!["cash","bank","momo"].includes(x.method))throw new Error("Choose the actual external payment method.");
 const reference=String(x.reference||"").trim().toUpperCase();if(!/^[A-Z0-9][A-Z0-9 /_.-]{3,69}$/.test(reference))throw new Error("Enter a valid external transaction reference.");
 const d=data(s);if(d.transactions.some(t=>t.status!=="returned"&&(t.reference===reference||t.applicationId===a.id&&t.status==="pending")))throw new Error("Duplicate reference or unresolved pending transaction.");
 const evidence=txEvidence(s,a,x.evidenceId);if(d.transactions.some(t=>t.status!=="returned"&&t.evidenceId===evidence.id))throw new Error("This evidence was already used for a transaction.");
 let planId:string|undefined;
 if(x.kind==="release"){approved(s,a);const plan=openPlan(s,a.id);if(!plan||accountFor(s,a.id)||plan.releaseDate!==x.date||plan.revision!==revisionOf(a)||x.amountPesewas!==a.price!.netBeforeOldLoanPesewas)throw new Error("Match the current release plan, date and net proceeds.");agreement(s,a,plan,String(x.agreementId||""),String(x.signedEvidenceId||""));planId=plan.id;}
 else {const ac=accountFor(s,a.id);if(!ac||x.date<ac.releaseDate)throw new Error("No released account for this date.");if(d.transactions.some(t=>t.applicationId===a.id&&t.status==="posted"&&t.date>x.date))throw new Error("Do not backdate a transaction behind a confirmed entry.");
 if(x.kind==="payment")allocatePayment(ac,x.amountPesewas,a.policy!.allowPartial);else if(outstanding(ac)!==0||x.amountPesewas!==ac.collateralHeldPesewas-ac.collateralReturnedPesewas||x.amountPesewas<=0)throw new Error("Return the full remaining collateral only after settlement.");}
 if(!Number.isSafeInteger(x.amountPesewas)||x.amountPesewas<=0)throw new Error("Enter an exact positive amount in pesewas.");
 const t:Transaction={id:crypto.randomUUID(),applicationId:a.id,branchId:a.branchId,kind:x.kind,amountPesewas:x.amountPesewas,date:x.date,method:x.method,reference,evidenceId:evidence.id,createdBy:staff.id,createdAt:new Date().toISOString(),status:"pending",agreementId:x.agreementId,signedEvidenceId:x.signedEvidenceId,planId};d.transactions.push(t);audit(s,staff,"loan.transaction_prepare",t.id);return t;
}
function entry(accountId:string,amount:number,debit:boolean):JournalLine{return {accountId,debitPesewas:debit?amount:0,creditPesewas:debit?0:amount};}
export function reviewTransaction(s:ControlState,staff:Staff,p:readonly string[],id:string,confirm:boolean,reason:string,enabled:boolean){
 const d=data(s),t=d.transactions.find(t=>t.id===id);if(!t||t.status!=="pending"||t.createdBy===staff.id||!p.includes("finance.review")||!p.includes("finance.read")||!scope(staff,p,t.branchId))throw new Error("An independent finance reviewer must decide this transaction.");
 if(!confirm){if(reason.trim().length<5||reason.length>180)throw new Error("Enter a return reason.");t.status="returned";t.decisionReason=reason.trim();t.reviewedAt=new Date().toISOString();t.reviewedBy=staff.id;audit(s,staff,"loan.transaction_return",id);return;}
 if(!enabled)throw new Error("Financial posting has not been commissioned. No transaction can be confirmed.");
 if(t.date>today()||d.transactions.some(x=>x.id!==t.id&&x.status==="posted"&&(x.reference===t.reference||x.evidenceId===t.evidenceId||x.applicationId===t.applicationId&&x.date>t.date)))throw new Error("Transaction conflicts with a confirmed entry.");
 const a=servicingScope(s,staff,p,t.applicationId);txEvidence(s,a,t.evidenceId);let lines:JournalLine[]=[];
 if(t.kind==="release"){approved(s,a);const plan=openPlan(s,a.id);if(!plan||plan.id!==t.planId||plan.releaseDate!==t.date||accountFor(s,a.id)||plan.revision!==revisionOf(a)||t.amountPesewas!==a.price!.netBeforeOldLoanPesewas)throw new Error("Release plan changed.");
 agreement(s,a,plan,t.agreementId!,t.signedEvidenceId!);const m=mapping(s,plan.mapping);
 const ac:LoanAccount={id:"LN-"+crypto.randomUUID(),applicationId:a.id,customerId:a.customerId,branchId:a.branchId,releaseDate:t.date,receivedPesewas:t.amountPesewas,principalPesewas:a.principalPesewas,totalRepaymentPesewas:a.repaymentPesewas,collateralHeldPesewas:a.price!.collateralPesewas,collateralReturnedPesewas:0,mapping:m,dues:datedSchedule(a,t.date),releasedBy:staff.id,releaseTransactionId:t.id};
 lines=[entry(m.principal,a.principalPesewas,true),entry(m.cash,t.amountPesewas,false),entry(m.fee,a.price!.processingFeePesewas,false),entry(m.collateral,a.price!.collateralPesewas,false)];d.accounts.push(ac);plan.status="released";t.balanceAfterPesewas=outstanding(ac);
 }else{const ac=accountFor(s,a.id);if(!ac)throw new Error("Account unavailable.");const m=mapping(s,ac.mapping);
 if(t.kind==="payment"){const alloc=allocatePayment(ac,t.amountPesewas,a.policy!.allowPartial);ac.dues=alloc.dues;t.principalPesewas=alloc.principal;t.interestPesewas=alloc.interest;lines=[entry(m.cash,t.amountPesewas,true),entry(m.principal,alloc.principal,false),entry(m.interest,alloc.interest,false)];}
 else{if(outstanding(ac)!==0||t.amountPesewas!==ac.collateralHeldPesewas-ac.collateralReturnedPesewas||t.amountPesewas<=0)throw new Error("Collateral is not refundable yet.");ac.collateralReturnedPesewas+=t.amountPesewas;lines=[entry(m.collateral,t.amountPesewas,true),entry(m.cash,t.amountPesewas,false)];}
 t.balanceAfterPesewas=outstanding(ac);}
 lines=lines.filter(l=>l.debitPesewas||l.creditPesewas);if(lines.reduce((n,l)=>n+BigInt(l.debitPesewas)-BigInt(l.creditPesewas),BigInt(0))!==BigInt(0))throw new Error("Unbalanced posting.");
 t.lines=lines;t.status="posted";t.reviewedAt=new Date().toISOString();t.reviewedBy=staff.id;audit(s,staff,"loan.transaction_post",id);
}
export function servicingView(s:ControlState,staff:Staff,p:readonly string[]){
 const d=data(s),visible=s.applications.filter(a=>{try{servicingScope(s,staff,p,a.id);return a.status==="approved"||!!accountFor(s,a.id);}catch{return false;}});
 const ids=new Set(visible.map(a=>a.id));return {enabled:postingAllowed(),mappingConfigured:!!d.mapping,mapping:staff.roleId==="super"?d.mapping:undefined,accounts:staff.roleId==="super"?s.ledgerAccounts||[]:[],files:visible.map(a=>({id:a.id,customer:s.customers.find(c=>c.id===a.customerId)?.name||"Customer",customerId:a.customerId,principalPesewas:a.principalPesewas,netPesewas:a.price?.netBeforeOldLoanPesewas,repaymentPesewas:a.repaymentPesewas,account:accountFor(s,a.id),plan:openPlan(s,a.id),dates:openPlan(s,a.id)?datedSchedule(a,openPlan(s,a.id)!.releaseDate):[],evidence:cases(s).evidence.filter(f=>f.customerId===a.customerId&&!f.archivedAt&&["transaction-proof","signed-agreement"].includes(f.kind)).map(f=>({id:f.id,kind:f.kind,mime:f.mime,createdAt:f.createdAt})),agreements:cases(s).issued.filter(i=>i.applicationId===a.id&&i.kind==="dated-agreement").map(i=>({id:i.id,planId:i.planId,issuedAt:i.issuedAt})),transactions:d.transactions.filter(t=>t.applicationId===a.id&&ids.has(t.applicationId)).map(t=>({...t,createdByName:s.staff.find(x=>x.id===t.createdBy)?.name||"Staff",reviewedByName:s.staff.find(x=>x.id===t.reviewedBy)?.name}))}))};
}
