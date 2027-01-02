import {hasShareholding} from "./shares.ts";
import {validStaffAssignment,type AuditEvent,type ControlState,type Staff,type Permission} from "./engine.ts";
import {accountBound} from "./customer-portal.ts";
import {createHash,randomUUID} from "node:crypto";
import {eligibleRecipients,inQuietHours,maskedPhone,smsCentre,type SmsOutcome} from "./sms-centre.ts";
import {accountMetrics,activePayment} from "./loan-metrics.ts";

type RuleDefinition={id:string;group:string;title:string;description:string;message:string;permissions:Permission[];daily?:boolean;customer?:boolean;shareholder?:boolean};
const credit:Permission[]=["lending.branch_review","lending.head_office","lending.originate","reports.branch","reports.all"];
const finance:Permission[]=["finance.read","finance.review","finance.reconcile","lending.collect","lending.disburse","reports.branch","reports.all"];
const risk:Permission[]=["finance.read","reports.branch","reports.all","lending.collect","lending.branch_review"];
const security:Permission[]=["staff.write","roles.write","security.write","audit.read"];
const support:Permission[]=["customers.support","customers.write"];
export const ALERT_RULES:RuleDefinition[]=[
 {id:"shareholderPosition",group:"Shareholder relations",title:"Ownership record update",description:"Only the affected active shareholder, after an ownership record is updated.",message:"Blue Spark | Your ownership record was updated. Sign in to the shareholder workspace.",permissions:[],shareholder:true},
 {id:"shareholderDistribution",group:"Shareholder relations",title:"Distribution confirmed",description:"Notify shareholders with a confirmed distribution allocation.",message:"Blue Spark | A distribution has been confirmed. Sign in to view your shareholder record.",permissions:[],shareholder:true},
 {id:"shareholderPayment",group:"Shareholder relations",title:"Distribution payment recorded",description:"Notify only the holder whose external payment was recorded.",message:"Blue Spark | An external distribution payment was recorded. Sign in to view your history.",permissions:[],shareholder:true},
 {id:"shareholderMonthly",group:"Shareholder relations",title:"Monthly company performance reminder",description:"One reminder on the first day of each month, only current selected shareholders.",message:"Blue Spark | Review the latest recorded company performance in your shareholder workspace.",permissions:[],daily:true,shareholder:true},

 {id:"closing",group:"Daily operations",title:"Daily closing summary",description:"One branch-scoped summary of recorded releases, receipts and outstanding reviews.",message:"Blue Spark | Closing: {summary}. Sign in to review.",permissions:finance,daily:true},
 {id:"approvals",group:"Daily operations",title:"Pending review reminder",description:"Daily reminder only when loan decisions or financial confirmations are outstanding.",message:"Blue Spark | Pending reviews: {summary}. Please review your workspace.",permissions:[...credit,...finance],daily:true},
 {id:"arrears",group:"Risk & collections",title:"Overdue portfolio",description:"Daily alert when accounts have unpaid instalments past their due dates.",message:"Blue Spark | Risk: {summary}. Review collections in your workspace.",permissions:risk,daily:true},
 {id:"highRisk",group:"Risk & collections",title:"30+ day delinquency",description:"Daily alert when an account has unpaid instalments more than 30 days overdue.",message:"Blue Spark | High risk: {summary}. Review arrears promptly.",permissions:risk,daily:true},
 {id:"due",group:"Risk & collections",title:"Payment due today",description:"Once per day for each affected customer; only customers who consented to service SMS.",message:"Blue Spark | An instalment is due today. Sign in to view your repayment schedule or contact support.",permissions:[],daily:true,customer:true},
 {id:"overdue",group:"Risk & collections",title:"Overdue customer reminder",description:"Affected opted-in customers, at most once per week while an instalment remains overdue.",message:"Blue Spark | Please review your repayment schedule and contact us if you need assistance.",permissions:[],daily:true,customer:true},
 {id:"application",group:"Lending & approvals",title:"Loan submitted / escalated",description:"A loan is submitted for branch or Head Office review.",message:"Blue Spark | Loan application awaiting review. Sign in to your staff workspace.",permissions:credit},
 {id:"decision",group:"Lending & approvals",title:"Loan decision / returned file",description:"Loan approval, decline, return to officer or cancellation.",message:"Blue Spark | A loan decision or returned file needs your attention. Review the loan register.",permissions:credit,customer:true},
 {id:"product",group:"Lending & approvals",title:"Interest rate / product policy changes",description:"A loan product is submitted, approved or returned, or a business policy is approved.",message:"Blue Spark | Loan product or pricing policy updated. Check approved terms before quoting.",permissions:["products.approve","products.propose","audit.read","reports.all"]},
 {id:"transaction",group:"Finance & controls",title:"Transaction awaiting confirmation",description:"External release, repayment, collateral return or reversal submitted for independent confirmation.",message:"Blue Spark | A recorded transaction awaits independent confirmation. Review the transaction queue.",permissions:finance},
 {id:"receipt",group:"Finance & controls",title:"Repayment confirmed",description:"A repayment record is confirmed; optionally notify only the affected consenting customer.",message:"Blue Spark | A repayment was confirmed. Sign in to view the updated account record.",permissions:finance,customer:true},
 {id:"release",group:"Finance & controls",title:"Loan release confirmed",description:"An externally completed loan release is confirmed.",message:"Blue Spark | A loan release was recorded and confirmed. Sign in to review the account.",permissions:finance,customer:true},
 {id:"return",group:"Finance & controls",title:"Return / reversal / collateral refund",description:"A transaction is returned for correction, a reversal is confirmed or collateral is returned.",message:"Blue Spark | A transaction correction or return was recorded. Check the transaction register.",permissions:finance},
 {id:"reconciliation",group:"Finance & controls",title:"Reconciliation exception",description:"A reviewed reconciliation has a discrepancy or is returned.",message:"Blue Spark | A reconciliation exception needs review. Check the finance workspace.",permissions:["finance.read","finance.reconcile","finance.review","audit.read"]},
 {id:"journal",group:"Finance & controls",title:"Journal review / posting",description:"A manual journal is submitted, reviewed, returned or posted.",message:"Blue Spark | A journal record has changed. Review the accounting workspace.",permissions:["finance.read","finance.review","finance.reconcile","audit.read"]},
 {id:"lockout",group:"Security & access",title:"Repeated sign-in failures",description:"A staff account reaches the configured lockout threshold.",message:"Blue Spark | Security alert: staff sign-in lockout. Review security and audit records.",permissions:security},
 {id:"access",group:"Security & access",title:"Staff access changes",description:"Staff roles, suspension, restoration, recovery or security policy changes.",message:"Blue Spark | Security alert: staff access or security policy changed. Review audit records.",permissions:security},
 {id:"smsFailure",group:"Security & access",title:"Staff invitation SMS failure",description:"A staff invitation could not be accepted by the SMS gateway.",message:"Blue Spark | A staff invitation message failed. Check SMS configuration and invitation history.",permissions:security},
 {id:"enquiry",group:"Customer service",title:"New website enquiry",description:"A visitor submits a contact or support request.",message:"Blue Spark | A new website enquiry has arrived. Open the support inbox.",permissions:support},
 {id:"customerRequest",group:"Customer service",title:"Customer account / loan / KYC request",description:"A customer creates a PIN, submits a loan request or asks for identity verification.",message:"Blue Spark | A customer account or loan service request has arrived. Check customer services.",permissions:[...credit,...support]},
 {id:"customerMessage",group:"Customer service",title:"Customer messages",description:"A customer sends a new portal message to staff.",message:"Blue Spark | A new customer message is waiting. Open customer services.",permissions:support},
 {id:"staffMessage",group:"Customer service",title:"Staff reply to customer",description:"A staff member replies in the customer's portal; affected opted-in customer only.",message:"Blue Spark | Our team has sent you a message. Please sign in to your customer account.",permissions:[],customer:true},
];
export type AlertRule={id:string;enabled:boolean;roles:string[];staffIds:string[];customer:boolean;time:string;revision:string;enabledAt:number};
type Job={id:string;ruleId:string;revision:string;key:string;phoneHash:string;phoneMasked:string;recipient:string;branchId:string|null;message:string;createdAt:number;updatedAt:number;expiresAt:number;status:"queued"|"sending"|"accepted"|"rejected"|"unknown"|"skipped";reason?:string;providerId?:string};
export type AlertData={rules:Record<string,AlertRule>;jobs:Job[];lastRunAt?:number;days:Record<string,string>;dispatches:number[]};
export const alertData=(s:ControlState):AlertData=>s.smsAlerts??={rules:{},jobs:[],days:{},dispatches:[]};
const synthetic=(id:unknown)=>typeof id==="string"&&id.includes("bs-test-v1-");
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
const day=(now:number)=>new Date(now).toISOString().slice(0,10);
const defaultTime=(id:string)=>id==="closing"?"17:30":"09:00";
const defaults=(id:string):AlertRule=>({id,enabled:false,roles:[],staffIds:[],customer:false,time:defaultTime(id),revision:"",enabledAt:0});
const definition=(id:string)=>ALERT_RULES.find(d=>d.id===id);
function authorize(staff:Staff){if(staff.roleId!=="super"||staff.branchId!==null||staff.status!=="active"||staff.mustChangePassword)throw new Error("Super Administrator access required.");}
function permissible(s:ControlState,staff:Staff,d:RuleDefinition){return !synthetic(staff.id)&&validStaffAssignment(s,staff)&&!staff.mustChangePassword&&(d.shareholder?hasShareholding(s,staff.id):d.permissions.some(p=>s.roles.find(r=>r.id===staff.roleId)?.permissions.includes(p)));}
const allScope=(s:ControlState,staff:Staff)=>staff.branchId===null&&!!s.roles.find(r=>r.id===staff.roleId)?.permissions.includes("scope.all");
export function saveAlertRule(s:ControlState,staff:Staff,input:Record<string,unknown>,now:number){
 authorize(staff);const d=definition(String(input.id));if(!d)throw new Error("Unknown alert.");
 const roles=Array.isArray(input.roles)?[...new Set(input.roles.map(String))]:[],staffIds=Array.isArray(input.staffIds)?[...new Set(input.staffIds.map(String))]:[];
 if(roles.some(id=>!s.roles.some(r=>r.id===id&&!synthetic(r.id)&&(d.shareholder?s.staff.some(st=>st.roleId===r.id&&permissible(s,st,d)):d.permissions.some(p=>r.permissions.includes(p)))))||staffIds.some(id=>!s.staff.some(st=>st.id===id&&permissible(s,st,d))))throw new Error("Choose eligible staff roles and active recipients.");
 const time=String(input.time||defaultTime(d.id));if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw new Error("Choose a valid Ghana time.");
 const customer=d.customer===true&&input.customer===true,enabled=input.enabled===true;
 if(d.daily&&enabled){if(!/:(00|30)$/.test(time))throw new Error("Choose a half-hour scheduled time (00 or 30 minutes).");const scheduled=Date.parse(day(now)+"T"+time+":00Z");if(inQuietHours(s,scheduled))throw new Error("Choose a time outside company quiet hours in Security settings.");}
 if(enabled&&!(roles.length||staffIds.length||customer))throw new Error("Select at least one eligible recipient before enabling.");
 const data=alertData(s),old=data.rules[d.id]||defaults(d.id);
 if(old.enabled===enabled&&old.customer===customer&&old.time===time&&[...old.roles].sort().join()===roles.sort().join()&&[...old.staffIds].sort().join()===staffIds.sort().join())return;
 data.rules[d.id]={id:d.id,enabled,roles,staffIds,customer,time,revision:randomUUID(),enabledAt:enabled?now:0};
 for(const j of data.jobs)if(j.ruleId===d.id&&j.status==="queued"){j.status="skipped";j.updatedAt=now;j.reason="Alert configuration changed.";}
 s.audit.unshift({at:new Date(now).toISOString(),actorId:staff.id,action:"sms.alert_rule",detail:d.id+" "+(enabled?"enabled":"disabled")});
}
function recipients(s:ControlState,d:RuleDefinition,r:AlertRule,branchId:string|null,customerId?:string,daily=false){
 return eligibleRecipients(s,true).filter(rec=>{
  if(synthetic(rec.key)||synthetic(rec.branchId))return false;
  if(rec.kind==="customer"){if(d.shareholder)return false;const c=s.customers.find(c=>c.id===customerId);return r.customer&&!!c&&accountBound(s,c)&&rec.key==="customer:"+customerId&&s.customerPortal?.enabled===true;}
  const staff=s.staff.find(st=>rec.key==="staff:"+st.id);if(!staff||!permissible(s,staff,d)||!(r.roles.includes(staff.roleId)||r.staffIds.includes(staff.id)))return false;
  return d.shareholder?(daily||staff.id===customerId):daily||allScope(s,staff)||branchId!==null&&staff.branchId===branchId;
 });
}
function enqueue(s:ControlState,d:RuleDefinition,r:AlertRule,eventId:string,branchId:string|null,customerId:string|undefined,now:number,summary?:string,daily=false,customerOnly=false){
 const data=alertData(s); if(!r.enabled||!s.smsPolicy?.senderApproved||data.jobs.length>=6000)return;
 const seen=new Set(data.jobs.map(j=>j.id)),phones=new Set<string>();
 for(const rec of recipients(s,d,r,branchId,customerId,daily)){
  if(customerOnly&&rec.kind!=="customer"||!customerOnly&&daily&&rec.kind==="customer")continue;
  if(phones.has(rec.phone))continue;phones.add(rec.phone);
  const id=hash(d.id+"|"+eventId+"|"+rec.key);
  if(seen.has(id)||data.jobs.length>=6000)continue;
  let message=d.message.replace("{summary}",summary||"review required");
  if(rec.kind==="customer"&&d.id==="decision")message="Blue Spark | Your loan application has an update. Please sign in to review the latest status.";
  if(message.length>160)message="Blue Spark | "+d.title+". Sign in to review the latest record.";
  data.jobs.unshift({id,ruleId:d.id,revision:r.revision,key:rec.key,phoneHash:hash(rec.phone),phoneMasked:maskedPhone(rec.phone),recipient:rec.name,branchId:daily?rec.branchId:branchId,message,createdAt:now,updatedAt:now,expiresAt:day(now)===eventId?Date.parse(day(now)+"T00:00:00Z")+86400000:now+36*3600000,status:"queued"});
 }
}
function event(s:ControlState,id:string,branch:string|null,customerId:string|undefined,eventId:string,now:number){
 const d=definition(id),r=s.smsAlerts?.rules[id];if(!d||!r?.enabled||now<r.enabledAt||synthetic(branch)||synthetic(customerId))return;
 enqueue(s,d,r,eventId,branch,customerId,now);
}
/** Captures new committed audit records and changed loan status, never replays historical records. */
export function captureSmsAlerts(s:ControlState,events:AuditEvent[],before:Map<string,string>,now=Date.now()){
 if(!s.smsAlerts||!s.smsPolicy?.senderApproved||!Object.values(s.smsAlerts.rules).some(r=>r.enabled))return;
 for(const a of s.applications){const prior=before.get(a.id);if(synthetic(a.id)||synthetic(a.branchId)||synthetic(a.customerId)||prior===a.status||a.legacyImported&&!prior)continue;
  if(a.status==="submitted"||a.status==="recommended")event(s,"application",a.branchId,undefined,randomUUID(),now);
  if(["approved","declined","cancelled"].includes(a.status)||a.status==="draft"&&prior&&prior!=="draft")event(s,"decision",a.branchId,a.customerId,randomUUID(),now);
 }
 for(const a of events){
  if(synthetic(a.actorId)||synthetic(a.detail))continue;
  const objectId=a.detail.split(" · Super Administrator direct authorization")[0];
  const staff=s.staff.find(st=>st.id===a.actorId),customer=s.customers.find(c=>c.id===a.actorId);
  const branch=staff?.branchId||customer?.branchId||null;
  const id=randomUUID(),emit=(rule:string,b=branch,c?:string)=>event(s,rule,b,c,id,now);
  if(a.action==="shares.position"){emit("shareholderPosition",null,a.detail);}
  else if(a.action==="shares.distribution_confirm"){const dist=s.shares?.distributions.find(d=>d.id===objectId&&d.status==="confirmed");for(const alloc of dist?.allocations||[])emit("shareholderDistribution",null,alloc.staffId);}
  else if(a.action==="shares.distribution_payment")emit("shareholderPayment",null,a.detail);
  else if(a.action==="staff.lockout")emit("lockout");
  else if(["staff.assignment","staff.suspend","staff.restore","staff.password","staff.admin_recovery","role.update","role.create","security.update","portal.access"].includes(a.action))emit("access",null);
  else if(a.action==="staff.invite_failed")emit("smsFailure",null);
  else if(["product.approve","product.submit","product.return","business_policy.approve"].includes(a.action))emit("product",null);
  else if(a.action==="loan.transaction_prepare"||a.action==="loan.transaction_post"||a.action==="loan.transaction_return"){
   const t=s.servicing?.transactions.find(t=>t.id===objectId);if(!t||synthetic(t.id)||synthetic(t.applicationId))continue;
   const app=s.applications.find(x=>x.id===t.applicationId);if(!app||synthetic(app.customerId))continue;
   if(a.action==="loan.transaction_prepare"){if(t.status==="pending")emit("transaction",t.branchId);}
   else if(a.action==="loan.transaction_return"||t.kind==="reversal"||t.kind==="collateral_return")emit("return",t.branchId);
   else if(t.kind==="payment")emit("receipt",t.branchId,app.customerId);
   else if(t.kind==="release")emit("release",t.branchId,app.customerId);
  }else if(a.action==="loan.reconciliation_exception"||a.action==="loan.reconciliation_returned"){const r=s.servicing?.reconciliations?.find(x=>x.id===objectId);if(r&&!synthetic(r.id))emit("reconciliation",r.branchId);}
  else if(a.action.startsWith("journal."))emit("journal",branch);
  else if(a.action==="support.received")emit("enquiry",null);
  else if(["portal.account","portal.loan_request","portal.kyc_request"].includes(a.action)&&customer)emit("customerRequest",customer.branchId);
  else if(a.action==="portal.message"&&customer)emit("customerMessage",customer.branchId);
  // Staff replies carry customer ID in audit detail only when supplied by the domain writer.
  else if(a.action==="portal.staff_message"){const c=s.customers.find(c=>c.id===a.detail);if(c&&!synthetic(c.id))emit("staffMessage",c.branchId,c.id);}
 }
}
function dailySummary(s:ControlState,id:string,scope:(b:string)=>boolean,today:string,role:Staff){
 const t=(s.servicing?.transactions||[]).filter(t=>!synthetic(t.id)&&!synthetic(t.branchId)&&scope(t.branchId));
 if(id==="closing"){const posted=t.filter(t=>t.status==="posted"&&t.reviewedAt?.startsWith(today)&&!t.reversedByTransactionId);return posted.filter(x=>x.kind==="release").length+" releases, "+posted.filter(activePayment).length+" receipts, "+t.filter(x=>x.status==="pending").length+" pending confirmations";}
 if(id==="approvals"){const a=s.applications.filter(a=>!synthetic(a.id)&&scope(a.branchId)&&(a.status==="submitted"||a.status==="recommended"));const permissions=s.roles.find(r=>r.id===role.roleId)?.permissions||[];const n=a.filter(a=>permissions.includes("lending.branch_review")||permissions.includes("lending.head_office")||permissions.includes("reports.all")||a.originatedBy===role.id).length+(finance.some(p=>permissions.includes(p))?t.filter(x=>x.status==="pending").length:0);return n?n+" items awaiting review":null;}
 const accounts=(s.servicing?.accounts||[]).filter(a=>!synthetic(a.id)&&!synthetic(a.customerId)&&scope(a.branchId));
 const count=accounts.filter(a=>{const m=accountMetrics(a,today);return id==="arrears"?m.daysPastDue>0:m.daysPastDue>30;}).length;
 return count?count+" "+(id==="highRisk"?"accounts over 30 days past due":"overdue accounts"):null;
}
export function scheduleSmsAlerts(s:ControlState,now:number){
 const data=alertData(s);data.lastRunAt=now;const today=day(now),clock=new Date(now).toISOString().slice(11,16);
 data.jobs=data.jobs.filter(j=>j.status==="queued"||j.status==="sending"||j.updatedAt>now-30*86400000).slice(0,6000);
 if(!s.smsPolicy?.senderApproved)return;
 for(const d of ALERT_RULES.filter(d=>d.daily)){
  const r=data.rules[d.id];if(!r?.enabled||r.time>clock||data.days[d.id]===today||now<r.enabledAt)continue;
  if(inQuietHours(s,now)||inQuietHours(s,Date.parse(today+"T"+r.time+":00Z")))continue;
  data.days[d.id]=today;
  if(d.shareholder){if(new Date(now).getUTCDate()===1)enqueue(s,d,r,today,null,undefined,now,undefined,true);continue;}
  if(d.customer){
   if(!r.customer)continue;
   // Overdue reminders only on Monday; never send one per instalment.
   if(d.id==="overdue"&&new Date(now).getUTCDay()!==1)continue;
   const affected=new Set((s.servicing?.accounts||[]).filter(a=>!synthetic(a.id)&&!synthetic(a.customerId)&&!synthetic(a.branchId)).filter(a=>{const m=accountMetrics(a,today);return d.id==="due"?m.dueToday>0:m.daysPastDue>0;}).map(a=>a.customerId));
   for(const id of affected){const c=s.customers.find(c=>c.id===id);if(c)enqueue(s,d,r,today,c.branchId,id,now,undefined,false,true);}
  }else{
   for(const st of s.staff.filter(st=>permissible(s,st,d)&&(r.roles.includes(st.roleId)||r.staffIds.includes(st.id)))){
    if(st.branchId===null&&!allScope(s,st))continue;
    const summary=dailySummary(s,d.id,b=>!synthetic(b)&&(allScope(s,st)||st.branchId===b),today,st);
    if(summary!==null)enqueue(s,d,{...r,roles:[],staffIds:[st.id]},today,st.branchId,undefined,now,summary,true);
   }
  }
 }
}
export function reserveAlertBatch(s:ControlState,now:number,configured:boolean,customerConfigured:boolean){
 const data=alertData(s);data.lastRunAt=now;
 for(const j of data.jobs){if(j.status==="sending"&&j.updatedAt<now-120000){j.status="unknown";j.reason="Interrupted submission; verify provider before resending.";j.updatedAt=now;}else if(j.status==="queued"&&j.expiresAt<=now){j.status="skipped";j.reason="Alert expired.";j.updatedAt=now;}}
 if(!configured||!s.smsPolicy?.senderApproved)return [];
 scheduleSmsAlerts(s,now);
 if(inQuietHours(s,now))return [];
 data.dispatches=data.dispatches.filter(t=>day(t)===day(now));const manual=smsCentre(s);manual.dispatches=(manual.dispatches||[]).filter(t=>day(t)===day(now));
 const limit=Math.max(0,Math.min(5,100-data.dispatches.length,250-manual.dispatches.length)),batch:{id:string;phone:string;message:string}[]=[];
 for(const j of [...data.jobs].reverse()){
  if(batch.length>=limit)break;if(j.status!=="queued")continue;
  const d=definition(j.ruleId),r=data.rules[j.ruleId],c=j.key.startsWith("customer:")?j.key.slice(9):undefined;
  const rec=d&&r?.enabled&&r.revision===j.revision&&(!c||customerConfigured)?recipients(s,d,r,j.branchId,d.shareholder?j.key.slice(6):c,!!d.daily&&!d.customer).find(x=>x.key===j.key&&hash(x.phone)===j.phoneHash):undefined;
  if(!rec){j.status="skipped";j.updatedAt=now;j.reason="Recipient, policy, phone or consent changed.";continue;}
   if(c&&(j.ruleId==="due"||j.ruleId==="overdue")){const due=(s.servicing?.accounts||[]).filter(a=>a.customerId===c&&!synthetic(a.id)&&!synthetic(a.branchId)).some(a=>{const m=accountMetrics(a,day(now));return j.ruleId==="due"?m.dueToday>0:m.daysPastDue>0;});if(!due){j.status="skipped";j.updatedAt=now;j.reason="The customer no longer has a matching unpaid instalment.";continue;}}
  j.status="sending";j.updatedAt=now;data.dispatches.push(now);manual.dispatches.push(now);batch.push({id:j.id,phone:rec.phone,message:j.message});
 }
 return batch;
}
export function finishAlertBatch(s:ControlState,outcomes:{id:string;outcome:SmsOutcome}[],now:number){
 for(const {id,outcome} of outcomes){const j=s.smsAlerts?.jobs.find(x=>x.id===id&&x.status==="sending");if(j){j.status=outcome.status;j.reason=outcome.reason;j.providerId=outcome.providerId;j.updatedAt=now;}}
}
export function alertView(s:ControlState,staff:Staff,now:number){
 authorize(staff);const data=s.smsAlerts,eligibleStaff=new Set(eligibleRecipients(s,false).map(rec=>rec.key));
 return {rules:ALERT_RULES.map(d=>({...d,config:data?.rules[d.id]||defaults(d.id),scheduleConflict:!!d.daily&&!!data?.rules[d.id]?.enabled&&inQuietHours(s,Date.parse(day(now)+"T"+data.rules[d.id].time+":00Z")),roles:s.roles.filter(r=>!synthetic(r.id)&&(d.shareholder?s.staff.some(st=>st.roleId===r.id&&permissible(s,st,d)):d.permissions.some(p=>r.permissions.includes(p)))).map(r=>({id:r.id,name:r.name})),staff:s.staff.filter(st=>permissible(s,st,d)&&eligibleStaff.has("staff:"+st.id)).map(st=>({id:st.id,name:st.name,role:s.roles.find(r=>r.id===st.roleId)?.name||"",branch:s.branches.find(b=>b.id===st.branchId)?.name||"Head Office",phone:maskedPhone(st.phone)}))})),history:(data?.jobs||[]).slice(0,300).map(({phoneHash,key,revision,...j})=>j),counts:{queued:(data?.jobs||[]).filter(j=>j.status==="queued"||j.status==="sending").length,accepted:(data?.jobs||[]).filter(j=>j.status==="accepted").length,attention:(data?.jobs||[]).filter(j=>j.status==="rejected"||j.status==="unknown").length,today:(data?.dispatches||[]).filter(t=>day(t)===day(now)).length},lastRunAt:data?.lastRunAt||null,quiet:inQuietHours(s,now),quietHours:{start:s.security.quietHourStart,end:s.security.quietHourEnd}};
}
