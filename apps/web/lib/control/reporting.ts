import type {ControlState,Permission,Staff} from "./engine";
import {activePayment,accountMetrics,portfolioRisk} from "./loan-metrics.ts";

export const statusNames={draft:"Draft / returned",submitted:"Branch review",recommended:"Head Office review",approved:"Approved, not released",declined:"Declined",cancelled:"Cancelled before release"} as const;
export const exportNames=["portfolio","applications","products","staff","audit","sms","accounts","journals","loan-accounts","loan-transactions","posted-ledger","arrears","reconciliation","collections"] as const;
export type ExportKind=typeof exportNames[number];
export type LedgerAccount={id:string;code:string;name:string;type:"ASSET"|"LIABILITY"|"EQUITY"|"INCOME"|"EXPENSE";active:boolean};
export type SmsPolicy={senderApproved:boolean};
export function reportingAllowed(p:readonly string[]){return p.some(x=>["finance.read","reports.branch","reports.all"].includes(x));}
export function scopeFor(viewer:Staff,p:readonly string[]){return (branchId:string|null)=>p.includes("scope.all")&&viewer.branchId===null||viewer.branchId!==null&&viewer.branchId===branchId;}
export type SmsHistoryRow={id:string;kind:string;phone:string;issuedAt:number;expiresAt:number|null;status:string;providerId?:string;reason?:string};
export function smsRows(state:ControlState):SmsHistoryRow[]{
 const mask=(phone:string)=>phone.slice(0,6)+"****"+phone.slice(-3);
 const status=(s:string,expires:number)=>expires<=Date.now()&&["sending","sent"].includes(s)?"expired":s;
 const invitations=state.invites.filter(i=>i.status!=="revoked").map(i=>({id:i.id,kind:"Invitation",phone:mask(i.phone),issuedAt:i.issuedAt,expiresAt:i.expiresAt,status:status(i.status,i.expiresAt)}));
 const activation=state.invites.filter(i=>i.status!=="revoked").flatMap(i=>{
  const history:SmsHistoryRow[]=(i.otpHistory||[]).map(d=>({id:d.id,kind:"Account activation code",phone:mask(i.phone),issuedAt:d.issuedAt,expiresAt:d.expiresAt,status:d.status==="accepted"?"sent":d.status,providerId:d.providerId,reason:d.reason}));
  if(i.otp&&!history.some(d=>d.id===i.otp!.id))history.push({id:i.otp.id,kind:"Account activation code",phone:mask(i.phone),issuedAt:i.otp.issuedAt,expiresAt:i.otp.expiresAt,status:i.otp.status});
  return history;
 });
 const recoveries=state.recoveries.map(i=>({id:i.id,kind:"Password recovery",phone:mask(state.staff.find(s=>s.id===i.staffId)?.phone||""),issuedAt:i.issuedAt,expiresAt:i.expiresAt,status:status(i.status,i.expiresAt)}));
 const otp=(state.customerPortal?.challenges||[]).map(c=>({id:c.id,kind:c.intent==="reset"?"Customer PIN recovery":"Customer verification",phone:mask(c.phone),issuedAt:c.issuedAt,expiresAt:c.expiresAt,status:c.status==="used"||c.status==="verified"?"verified":status(c.status,c.expiresAt)}));
 const notices=(state.smsCentre?.campaigns||[]).flatMap(c=>c.recipients.map(r=>({id:c.id+":"+r.key,kind:"Service notice",phone:mask(r.phone),issuedAt:r.updatedAt,expiresAt:null,status:r.status})));
 const alerts=(state.smsAlerts?.jobs||[]).map(j=>({id:j.id,kind:"Automated notice",phone:j.phoneMasked,issuedAt:j.updatedAt,expiresAt:null,status:j.status}));
 return [...invitations,...activation,...recoveries,...otp,...notices,...alerts].sort((a,b)=>b.issuedAt-a.issuedAt);
}
export function reportFor(state:ControlState,viewer:Staff,p:readonly string[]){
 const scope=scopeFor(viewer,p), full=reportingAllowed(p), operations=p.some(x=>["lending.originate","lending.branch_review","lending.head_office"].includes(x));
 if(!full&&!operations)return null;
 const records=state.applications.filter(a=>scope(a.branchId)&&(full||!p.includes("lending.originate")||p.includes("lending.branch_review")||p.includes("lending.head_office")||a.originatedBy===viewer.id));
 const sum=(items:typeof records)=>items.reduce((n,a)=>n+a.principalPesewas,0);
 const accounts=(state.servicing?.accounts||[]).filter(a=>full&&scope(a.branchId));
 const releasedIds=new Set((state.servicing?.accounts||[]).filter(a=>scope(a.branchId)).map(a=>a.applicationId));
 const posted=(state.servicing?.transactions||[]).filter(t=>full&&scope(t.branchId)&&t.status==="posted");
 const balance=(a:typeof accounts[number])=>accountMetrics(a).balance;
 const total=(a:typeof accounts[number])=>accountMetrics(a).totalDue;
 const date=new Date().toISOString().slice(0,10);
 const risk=full?portfolioRisk(accounts,date):null;
 const externalPosted=posted.filter(t=>t.source!=="legacy_import");
 const reconciliations=(state.servicing?.reconciliations||[]).filter(r=>full&&scope(r.branchId));
 const servicing=full?{risk:risk!,reconciliation:{matched:externalPosted.filter(t=>reconciliations.some(r=>r.transactionId===t.id&&r.status==="matched")).length,pending:externalPosted.filter(t=>reconciliations.some(r=>r.transactionId===t.id&&r.status==="pending")).length,exceptions:externalPosted.filter(t=>!reconciliations.some(r=>r.transactionId===t.id&&["pending","matched"].includes(r.status))&&reconciliations.some(r=>r.transactionId===t.id&&r.status==="exception")).length,total:posted.filter(t=>t.source!=="legacy_import").length},active:accounts.filter(a=>total(a)>0).length,settled:accounts.filter(a=>total(a)===0).length,received:accounts.reduce((n,a)=>n+(a.legacy&&!a.legacy.netReceivedKnown?0:a.receivedPesewas),0),repayments:posted.filter(activePayment).reduce((n,t)=>n+t.amountPesewas,0),outstanding:accounts.reduce((n,a)=>n+balance(a),0),lateInterestDue:accounts.reduce((n,a)=>n+accountMetrics(a).lateInterest,0),lateInterestReceived:posted.filter(activePayment).reduce((n,t)=>n+(t.lateInterestPesewas||0),0),principal:accounts.reduce((n,a)=>n+a.dues.reduce((m,d)=>m+d.principalPesewas-d.principalPaid,0),0),overdue:accounts.reduce((n,a)=>n+a.dues.filter(d=>d.date<date).reduce((m,d)=>m+d.paymentPesewas-d.principalPaid-d.interestPaid,0),0),collateral:accounts.reduce((n,a)=>n+a.collateralHeldPesewas-a.collateralReturnedPesewas,0)}:null;
 const status:{key:string;label:string;count:number;principalPesewas:number}[]=Object.entries(statusNames).map(([key,label])=>{const files=records.filter(a=>a.status===key&&!releasedIds.has(a.id));return {key,label,count:files.length,principalPesewas:sum(files)};});
 const released=records.filter(a=>releasedIds.has(a.id));status.push({key:"released",label:"Released accounts",count:released.length,principalPesewas:sum(released)});
 const branches=state.branches.filter(b=>scope(b.id)).map(b=>{const files=records.filter(a=>a.branchId===b.id);return {id:b.id,name:b.name,count:files.length,approvedPesewas:sum(files.filter(a=>a.status==="approved"&&!releasedIds.has(a.id)))};});
 const today=new Date(), months=Array.from({length:6},(_,i)=>{const d=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth()-5+i,1));const key=d.toISOString().slice(0,7);const files=records.filter(a=>a.createdAt?.startsWith(key));return {key,label:d.toLocaleDateString("en-GB",{month:"short",year:"2-digit",timeZone:"UTC"}),count:files.length,principalPesewas:sum(files)};});
 return {servicing,scope:p.includes("scope.all")&&viewer.branchId===null?"Institution":state.branches.find(b=>b.id===viewer.branchId)?.name||"Assigned branch",count:records.length,requestedPesewas:sum(records),approvedPesewas:sum(records.filter(a=>a.status==="approved"&&!releasedIds.has(a.id))),waiting:records.filter(a=>["submitted","recommended"].includes(a.status)).length,status,branches,months,undated:records.filter(a=>!a.createdAt).length};
}
export function canExport(kind:string,p:readonly string[],roleId:string):kind is ExportKind{
 switch(kind){
 case "portfolio":return reportingAllowed(p);
 case "applications":return p.some(x=>["lending.originate","lending.branch_review","lending.head_office"].includes(x));
 case "products":return p.some(x=>["products.propose","products.approve","finance.read"].includes(x));
 case "staff":return p.includes("staff.write");
 case "audit":return p.includes("audit.read")&&p.includes("scope.all");
 case "sms":return roleId==="super";
 case "loan-accounts":case "arrears":return reportingAllowed(p);
 case "collections":return p.includes("lending.collect")||reportingAllowed(p);
 case "reconciliation":case "loan-transactions":case "posted-ledger":case "accounts":case "journals":return p.includes("finance.read");
 default:return false;
 }
}
export function csv(rows:(string|number|boolean|null|undefined)[][]){
 return "\uFEFF"+rows.map(row=>row.map(value=>{let cell=String(value??"");if(typeof value==="string"&&/^[\s]*[=+\-@\t\r]/.test(cell))cell="'"+cell;return '"'+cell.replace(/"/g,'""')+'"';}).join(",")).join("\r\n")+"\r\n";
}
export function exportRows(state:ControlState,viewer:Staff,p:Permission[],kind:ExportKind){
 if(!canExport(kind,p,viewer.roleId))throw new Error("You do not have access to this report.");
 const scope=scopeFor(viewer,p);
 switch(kind){
 case "portfolio":return [["Stage","Files","Requested principal (pesewas)"],...(reportFor(state,viewer,p)?.status||[]).map(x=>[x.label,x.count,x.principalPesewas])];
 case "applications":return [["Reference","Branch","Status","Principal (pesewas)","Interest (pesewas)","Processing fee (pesewas)","Collateral (pesewas)","Net cash (pesewas)","Repayment (pesewas)"],...state.applications.filter(a=>scope(a.branchId)&&(!p.includes("lending.originate")||p.includes("lending.branch_review")||p.includes("lending.head_office")||a.originatedBy===viewer.id)).map(a=>[a.id,state.branches.find(b=>b.id===a.branchId)?.name,state.servicing?.accounts.some(ac=>ac.applicationId===a.id)?"Released account":statusNames[a.status],a.principalPesewas,a.interestPesewas,a.feePesewas,a.price?.collateralPesewas,a.price?.netBeforeOldLoanPesewas,a.repaymentPesewas])];
 case "products":return [["Code","Name","Version","Status","Rate basis","Rate percent","Interest method"],...state.products.filter(x=>x.status==="approved"||p.includes("products.propose")||p.includes("products.approve")).map(x=>[x.code,x.name,x.version,x.status,x.rateBasis,x.annualRatePercent,x.method])];
 case "staff":return [["Name","Role","Branch","Status"],...state.staff.filter(s=>scope(s.branchId)).map(s=>[s.name,state.roles.find(r=>r.id===s.roleId)?.name,state.branches.find(b=>b.id===s.branchId)?.name||"Head Office",s.status])];
 case "audit":if(viewer.branchId!==null)throw new Error("Institution-wide audit access required.");return [["Timestamp","Actor ID","Action","Detail"],...state.audit.map(a=>[a.at,a.actorId,a.action,a.detail])];
 case "sms":return [["Type","Masked mobile","Created","Expires","Status"],...smsRows(state).map(i=>[i.kind,i.phone,new Date(i.issuedAt).toISOString(),i.expiresAt===null?"":new Date(i.expiresAt).toISOString(),i.status])];
 case "journals":return [["Reference","Date","Branch","Description","Status","Account","Debit (pesewas)","Credit (pesewas)","Posted by","Source reference","Reverses","Reversed by"],...(state.journalDrafts||[]).filter(j=>scope(j.branchId)).flatMap(j=>j.lines.map(l=>[j.reference,j.date,state.branches.find(b=>b.id===j.branchId)?.name,j.description,j.status,state.ledgerAccounts?.find(a=>a.id===l.accountId)?.code,l.debitPesewas,l.creditPesewas,j.postedBy,j.sourceReference,j.reversesId,j.reversedById]))];
 case "loan-accounts":return [["Account","Application","Branch","Release date","Net cash (pesewas)","Principal balance (pesewas)","Contractual balance (pesewas)","Late interest due (pesewas)","Total due (pesewas)","Collateral held (pesewas)"],...(state.servicing?.accounts||[]).filter(a=>scope(a.branchId)).map(a=>[a.id,a.applicationId,a.branchId,a.releaseDate,a.receivedPesewas,a.dues.reduce((n,d)=>n+d.principalPesewas-d.principalPaid,0),accountMetrics(a).balance,accountMetrics(a).lateInterest,accountMetrics(a).totalDue,a.collateralHeldPesewas-a.collateralReturnedPesewas])];
 case "loan-transactions":return [["Transaction","Application","Branch","Type","Date","Amount (pesewas)","Principal (pesewas)","Interest (pesewas)","Late interest (pesewas)","Method","External reference","Prepared by","Reviewed by","Reverses transaction","Reversed by transaction"],...(state.servicing?.transactions||[]).filter(t=>scope(t.branchId)&&t.status==="posted").map(t=>[t.id,t.applicationId,t.branchId,t.kind,t.date,t.amountPesewas,t.principalPesewas??"",t.interestPesewas??"",t.lateInterestPesewas??"",t.method,t.reference,t.createdBy,t.reviewedBy,t.reversesId,t.reversedByTransactionId])];
 case "posted-ledger":return [["Transaction","Date","Branch","Account","Debit (pesewas)","Credit (pesewas)","Reviewed by"],...(state.servicing?.transactions||[]).filter(t=>scope(t.branchId)&&t.status==="posted").flatMap(t=>(t.lines||[]).map(l=>[t.id,t.date,t.branchId,state.ledgerAccounts?.find(a=>a.id===l.accountId)?.code||l.accountId,l.debitPesewas,l.creditPesewas,t.reviewedBy]))];
 case "arrears":return [["Loan account","Branch","As of","Principal outstanding (pesewas)","Contract balance (pesewas)","Overdue (pesewas)","Late interest due (pesewas)","Days past due","Due today (pesewas)","Due next seven days (pesewas)"],...(state.servicing?.accounts||[]).filter(a=>scope(a.branchId)).map(a=>{const m=accountMetrics(a);return [a.id,a.branchId,new Date().toISOString().slice(0,10),m.principal,m.balance,m.overdue,m.lateInterest,m.daysPastDue,m.dueToday,m.dueNext7];})];
 case "reconciliation":return [["Transaction","Branch","Transaction amount (pesewas)","Statement amount (pesewas)","Difference (pesewas)","Statement date","Statement reference","Status","Prepared by","Reviewed by"],...(state.servicing?.transactions||[]).filter(t=>scope(t.branchId)&&t.status==="posted"&&t.source!=="legacy_import").flatMap(t=>{const rows=(state.servicing?.reconciliations||[]).filter(r=>r.transactionId===t.id);return rows.length?rows.map(r=>[t.id,t.branchId,t.amountPesewas,r.actualPesewas,r.actualPesewas-t.amountPesewas,r.statementDate,r.statementReference,r.status,r.createdBy,r.reviewedBy]):[[t.id,t.branchId,t.amountPesewas,"","","","","unreconciled","",""]];})];
 case "collections":return [["Application","Branch","Outcome","Recorded","Next follow-up","Promised amount (pesewas)","Recorded by"],...(state.servicing?.followups||[]).filter(f=>scope(f.branchId)).map(f=>[f.applicationId,f.branchId,f.kind,f.createdAt,f.nextDate,f.promisePesewas,f.createdBy])];
 case "accounts":return [["Code","Name","Account type","Active"],...(state.ledgerAccounts||[]).map(a=>[a.code,a.name,a.type,a.active])];
 }
}

