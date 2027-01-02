import {validStaffAssignment,type ControlState,type Staff} from "./engine.ts";
import {accountBound} from "./customer-portal.ts";
export type SmsRecipient={key:string;name:string;branchId:string|null;kind:"staff"|"customer";phone:string};
export type SmsDeliveryStatus="queued"|"sending"|"accepted"|"rejected"|"unknown"|"skipped"|"cancelled";
export type SmsDelivery={key:string;phone:string;name:string;kind:SmsRecipient["kind"];status:SmsDeliveryStatus;attempts:number;updatedAt:number;providerId?:string;reason?:string};
export type SmsCampaign={id:string;title:string;message:string;createdAt:number;createdBy:string;recipients:SmsDelivery[]};
export type SmsTemplate={id:string;title:string;message:string};
export type SmsCentreData={campaigns:SmsCampaign[];templates:SmsTemplate[];dispatches?:number[]};
export type SmsOutcome={status:"accepted"|"rejected"|"unknown";providerId?:string;reason?:string};
const MAX_RECIPIENTS=100, BATCH=5, MAX_HISTORY=15000, MAX_ATTEMPTS=3, MAX_PER_DAY=250;
export const starterTemplates:SmsTemplate[]=[
 {id:"notice",title:"Staff notice",message:"Blue Spark: Please check your staff workspace for the latest management notice."},
 {id:"meeting",title:"Meeting reminder",message:"Blue Spark: Please attend the scheduled staff meeting. Check your workspace for details."},
 {id:"followup",title:"Customer follow-up",message:"Blue Spark: Please sign in to your customer account to check your latest message."},
 {id:"support",title:"Support follow-up",message:"Blue Spark: Our support team has an update for you. Please sign in to your account."}
];
export function smsCentre(state:ControlState):SmsCentreData{return state.smsCentre??={campaigns:[],templates:[]};}
const validPhone=(s:string)=>/^\+233[235][0-9]{8}$/.test(s);
export const maskedPhone=(s:string)=>validPhone(s)?s.slice(0,6)+"****"+s.slice(-3):"Unavailable";
function authorize(staff:Staff){if(staff.roleId!=="super"||staff.branchId!==null||staff.status!=="active")throw new Error("Super Administrator access required.");}
export function eligibleRecipients(state:ControlState,customerEnabled:boolean):SmsRecipient[]{
 const staff=state.staff.filter(s=>validStaffAssignment(state,s)&&!s.mustChangePassword&&!s.id.startsWith("bs-test-v1-")&&!s.branchId?.startsWith("bs-test-v1-")&&validPhone(s.phone)).map(s=>({key:"staff:"+s.id,name:s.name,kind:"staff" as const,branchId:s.branchId,phone:s.phone}));
 const customers=customerEnabled?state.customers.filter(c=>c.active&&!c.portalBlocked&&!c.id.startsWith("bs-test-v1-")&&!c.branchId.startsWith("bs-test-v1-")&&!!c.smsServiceConsentAt&&accountBound(state,c)&&!!state.customerPortal?.accounts.some(a=>a.customerId===c.id)&&validPhone(c.phone)).map(c=>({key:"customer:"+c.id,name:c.name,kind:"customer" as const,branchId:c.branchId,phone:c.phone})):[];
 return [...staff,...customers];
}
export function smsMessage(text:unknown){
 const message=String(text??"").trim();
 // One GSM basic segment only; avoiding ambiguous Unicode/multipart costs until provider segment reporting is configured.
 if(!message||message.length>160||!/^[\x20-\x7e\r\n]+$/.test(message)||/[\x60\[\]{}\\|~^]/.test(message))throw new Error("Enter a single SMS of 1–160 basic characters. Avoid special symbols.");
 return message;
}
function titleOf(value:unknown){const t=String(value??"").trim().replace(/\s+/g," ");if(t.length<3||t.length>80)throw new Error("Enter a title of 3–80 characters.");return t;}
function audit(state:ControlState,staff:Staff,action:string,detail:string){state.audit.unshift({at:new Date().toISOString(),actorId:staff.id,action,detail});}
export function saveSmsTemplate(state:ControlState,staff:Staff,id:string,title:unknown,message:unknown){authorize(staff);const data=smsCentre(state),t=titleOf(title),m=smsMessage(message);
 const old=data.templates.find(x=>x.id===id);if(id&&!old)throw new Error("Template not found.");
 if(old)Object.assign(old,{title:t,message:m});else{if(data.templates.length>=30)throw new Error("Template limit reached.");data.templates.push({id:crypto.randomUUID(),title:t,message:m});}audit(state,staff,"sms.template","Message template saved");}
export function deleteSmsTemplate(state:ControlState,staff:Staff,id:string){authorize(staff);const data=smsCentre(state);if(!data.templates.some(t=>t.id===id))throw new Error("Template not found.");data.templates=data.templates.filter(t=>t.id!==id);audit(state,staff,"sms.template_remove","Message template removed");}
export function createSmsCampaign(state:ControlState,staff:Staff,input:{title:unknown;message:unknown;keys:unknown},customerEnabled:boolean,now:number){
 authorize(staff);const data=smsCentre(state),title=titleOf(input.title),message=smsMessage(input.message);
 if(!Array.isArray(input.keys)||!input.keys.length||input.keys.length>MAX_RECIPIENTS||input.keys.some(k=>typeof k!=="string"))throw new Error("Select 1–100 eligible recipients.");
 const selected=[...new Set(input.keys as string[])],directory=eligibleRecipients(state,customerEnabled),records=selected.map(k=>directory.find(r=>r.key===k));
 if(records.some(r=>!r))throw new Error("A recipient is no longer eligible. Refresh selection.");
 const unique=[...new Map(records.map(r=>[r!.phone,r!])).values()];
 const phones=unique.map(r=>r.phone).sort().join(",");
 const previous=data.campaigns.find(c=>c.createdAt>now-15*60000&&c.message===message&&c.recipients.map(r=>r.phone).sort().join(",")===phones&&c.recipients.some(r=>r.status!=="cancelled"&&r.status!=="skipped"));
 if(previous)return {id:previous.id,duplicate:true};
 if(data.campaigns.reduce((n,c)=>n+c.recipients.length,0)+unique.length>MAX_HISTORY)throw new Error("Message register is full. Contact support for retention review.");
 const campaign:SmsCampaign={id:crypto.randomUUID(),title,message,createdAt:now,createdBy:staff.id,recipients:unique.map(r=>({key:r.key,phone:r.phone,name:r.name,kind:r.kind,status:"queued",attempts:0,updatedAt:now}))};
 data.campaigns.unshift(campaign);audit(state,staff,"sms.campaign","Prepared campaign "+campaign.id);return {id:campaign.id,duplicate:false};
}
export function inQuietHours(state:ControlState,now:number){const hour=new Date(now).getUTCHours(),{quietHourStart:start,quietHourEnd:end}=state.security;return start===end?false:start<end?hour>=start&&hour<end:hour>=start||hour<end;}
export function recoverStaleSms(data:SmsCentreData,now:number){for(const c of data.campaigns)for(const r of c.recipients)if(r.status==="sending"&&r.updatedAt<now-120000){r.status="unknown";r.reason="Interrupted submission; verify provider portal before sending again.";r.updatedAt=now;}}
export function reserveSmsBatch(state:ControlState,staff:Staff,id:string,customerEnabled:boolean,sendEnabled:boolean,now:number){
 authorize(staff);if(!sendEnabled||!state.smsPolicy?.senderApproved)throw new Error("SMS sender is not enabled.");if(inQuietHours(state,now))throw new Error("Notice sending is paused during company quiet hours.");
 const data=smsCentre(state);recoverStaleSms(data,now);const c=data.campaigns.find(c=>c.id===id);if(!c)throw new Error("Campaign not found.");
 const day=new Date(now).toISOString().slice(0,10);data.dispatches=(data.dispatches||[]).filter(at=>new Date(at).toISOString().slice(0,10)===day);const used=data.dispatches.length;
 if(used>=MAX_PER_DAY)throw new Error("Daily dispatch safety limit reached.");
 const candidates=eligibleRecipients(state,customerEnabled),batch:Pick<SmsDelivery,"key"|"phone">[]=[];
 for(const r of c.recipients){if(r.status!=="queued")continue;
   if(!candidates.some(x=>x.key===r.key&&x.phone===r.phone)){r.status="skipped";r.reason="Account or consent changed.";r.updatedAt=now;continue;}
   r.status="sending";r.attempts++;r.updatedAt=now;data.dispatches.push(now);delete r.reason;batch.push({key:r.key,phone:r.phone});if(batch.length>=Math.min(BATCH,MAX_PER_DAY-used))break;
 }
 if(batch.length)audit(state,staff,"sms.dispatch","Dispatch reserved "+c.id+" ("+batch.length+")");return {id:c.id,message:c.message,batch};
}
export function finishSmsBatch(state:ControlState,id:string,outcomes:{key:string;outcome:SmsOutcome}[],now:number){
 const c=smsCentre(state).campaigns.find(c=>c.id===id);if(!c)throw new Error("Campaign not found.");
 for(const {key,outcome} of outcomes){const r=c.recipients.find(r=>r.key===key&&r.status==="sending");if(!r)continue;r.status=outcome.status;r.updatedAt=now;r.reason=outcome.reason;r.providerId=outcome.providerId;}
}
export function actionSmsCampaign(state:ControlState,staff:Staff,id:string,action:"cancel"|"retry",now:number){authorize(staff);const data=smsCentre(state);recoverStaleSms(data,now);const c=data.campaigns.find(c=>c.id===id);if(!c)throw new Error("Campaign not found.");
 for(const r of c.recipients){if(action==="cancel"&&r.status==="queued"){r.status="cancelled";r.updatedAt=now;}else if(action==="retry"&&r.status==="rejected"&&r.attempts<MAX_ATTEMPTS){r.status="queued";delete r.reason;r.updatedAt=now;}}audit(state,staff,"sms."+action,"Campaign "+id);}
export function smsCentreView(state:ControlState,staff:Staff,customerEnabled:boolean,now:number){
 authorize(staff);const data=smsCentre(state);const directory=eligibleRecipients(state,customerEnabled).map(({phone,...r})=>({...r,phone:maskedPhone(phone)}));
 return {directory,templates:[...starterTemplates,...data.templates],customTemplateIds:data.templates.map(x=>x.id),quiet:inQuietHours(state,now),campaigns:data.campaigns.map(c=>({...c,recipients:c.recipients.map(({phone,...r})=>({...r,phone:maskedPhone(phone),status:r.status==="sending"&&r.updatedAt<now-120000?"unknown" as const:r.status}))}))};
}
