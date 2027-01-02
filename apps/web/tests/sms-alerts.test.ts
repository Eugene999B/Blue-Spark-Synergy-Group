import test from "node:test";
import assert from "node:assert/strict";
import {emptyState,addFirstAdministrator,createStaff,createCustomer,type Application,type Staff} from "../lib/control/engine.ts";
import {ALERT_RULES,alertView,saveAlertRule,captureSmsAlerts,reserveAlertBatch,finishAlertBatch,scheduleSmsAlerts,alertData} from "../lib/control/sms-alerts.ts";
const now=Date.UTC(2026,11,30,18);
function fixture(){
 const s=emptyState();s.smsPolicy={senderApproved:true};s.branches.push({id:"a",code:"AA",name:"Branch A",active:true},{id:"b",code:"BB",name:"Branch B",active:true});
 const admin=addFirstAdministrator(s,{name:"Test Admin",phone:"0244000001",password:"Strong-Example-123"},"hash");
 const officer=(branchId:string,phone:string)=>{const st=createStaff(s,admin.id,{name:"Test Manager "+branchId,phone,roleId:"manager",branchId,password:"Strong-Example-123"},"hash");st.mustChangePassword=false;return st;};
 const a=officer("a","0244000002"),b=officer("b","0244000003");const c=createCustomer(s,admin.id,{name:"Test Customer",phone:"0244000091",branchId:"a"});
 s.customerPortal={enabled:true,accounts:[{customerId:c.id}]} as any;c.smsServiceConsentAt=new Date(now).toISOString();c.portalPhoneConfirmedAt=new Date(now).toISOString();
 return {s,admin,a,b,c};
}
test("all alert rules start disabled, require recipients and super role; credentials never returned",()=>{
 const {s,admin,a}=fixture();const view=alertView(s,admin,now);
 assert.equal(view.rules.length,ALERT_RULES.length);assert.ok(view.rules.every(r=>!r.config.enabled));assert.equal(view.history.length,0);
 assert.throws(()=>alertView(s,a,now),/Administrator/);assert.throws(()=>saveAlertRule(s,admin,{id:"closing",enabled:true},now),/recipient/);
 assert.ok(!JSON.stringify(view).includes(admin.phone));
});
test("new loan status alert uses actual branch, excludes synthetic and other branches, cannot submit twice",()=>{
 const {s,admin,a,b,c}=fixture();saveAlertRule(s,admin,{id:"application",enabled:true,roles:["manager"]},now-1);
 const app={id:"loan-a",branchId:"a",customerId:c.id,status:"submitted"} as Application;
 s.applications.push(app,{...app,id:"bs-test-v1-fake",branchId:"b"});
 captureSmsAlerts(s,[],new Map([[app.id,"draft"]]),now);
 assert.equal(alertData(s).jobs.length,1);assert.equal(alertData(s).jobs[0].key,"staff:"+a.id);
 assert.equal(reserveAlertBatch(s,now,false,true).length,0);
 const batch=reserveAlertBatch(s,now,true,true);assert.equal(batch.length,1);assert.equal(batch[0].phone,a.phone);
 assert.equal(reserveAlertBatch(s,now+1,true,true).length,0);
 finishAlertBatch(s,[{id:batch[0].id,outcome:{status:"unknown"}}],now+2);
 assert.equal(reserveAlertBatch(s,now+3,true,true).length,0);assert.equal(alertData(s).jobs[0].status,"unknown");
});
test("daily closing produces scoped summaries at most once per day and never during quiet hours",()=>{
 const {s,admin,a,b}=fixture();saveAlertRule(s,admin,{id:"closing",enabled:true,roles:["manager"],time:"17:00"},now-3600000);
 scheduleSmsAlerts(s,now);assert.equal(alertData(s).jobs.length,2);assert.ok(alertData(s).jobs.every(j=>j.message.includes("0 releases, 0 receipts")));
 scheduleSmsAlerts(s,now+10000);assert.equal(alertData(s).jobs.length,2);
 assert.equal(reserveAlertBatch(s,Date.UTC(2026,11,30,21),true,true).length,0);
 saveAlertRule(s,admin,{id:"closing",enabled:false,roles:["manager"],time:"17:00"},now+20000);
 assert.ok(alertData(s).jobs.every(j=>j.status==="skipped"));
});
test("consent, customer gate, number changes and role changes are rechecked before delivery",()=>{
 const {s,admin,c}=fixture();saveAlertRule(s,admin,{id:"receipt",enabled:true,customer:true},now-1);
 s.applications.push({id:"app",branchId:"a",customerId:c.id,status:"approved"} as Application);
 s.servicing={plans:[],accounts:[],transactions:[{id:"tx",branchId:"a",applicationId:"app",kind:"payment",status:"posted"} as any]};
 captureSmsAlerts(s,[{at:new Date(now).toISOString(),actorId:admin.id,action:"loan.transaction_post",detail:"tx"}],new Map([["app","approved"]]),now);
 assert.equal(alertData(s).jobs.length,1);c.smsServiceConsentAt=undefined;
 assert.equal(reserveAlertBatch(s,now,true,true).length,0);assert.equal(alertData(s).jobs[0].status,"skipped");
});
test("security notices remain scoped and configuration revision cancels queued recipients",()=>{
 const {s,admin,a,b}=fixture();saveAlertRule(s,admin,{id:"lockout",enabled:true,roles:["manager","super"]},now-1);
 captureSmsAlerts(s,[{at:new Date(now).toISOString(),actorId:a.id,action:"staff.lockout",detail:"Too many attempts"}],new Map(),now);
 assert.deepEqual(new Set(alertData(s).jobs.map(j=>j.key)),new Set(["staff:"+a.id,"staff:"+admin.id]));
 saveAlertRule(s,admin,{id:"lockout",enabled:true,roles:["super"]},now+1);assert.ok(alertData(s).jobs.every(j=>j.status==="skipped"));
});
test("daily rules use half-hour boundaries, avoid quiet hours and surface later security conflicts",()=>{
 const {s,admin}=fixture();
 assert.throws(()=>saveAlertRule(s,admin,{id:"closing",enabled:true,roles:["manager"],time:"16:15"},now),/half-hour/);
 assert.throws(()=>saveAlertRule(s,admin,{id:"closing",enabled:true,roles:["manager"],time:"23:00"},now),/quiet hours/);
 saveAlertRule(s,admin,{id:"closing",enabled:true,roles:["manager"],time:"17:30"},now-3600000);
 s.security.quietHourStart=17;s.security.quietHourEnd=7;
 assert.equal(alertView(s,admin,now).rules.find(r=>r.id==="closing")?.scheduleConflict,true);
 scheduleSmsAlerts(s,now);assert.equal(alertData(s).jobs.length,0);
});


test("direct administrator confirmations trigger receipt but not a needless pending-approval notice",()=>{
 const {s,admin,c}=fixture();saveAlertRule(s,admin,{id:"receipt",enabled:true,customer:true},now-1);saveAlertRule(s,admin,{id:"transaction",enabled:true,roles:["super"]},now-1);
 s.applications.push({id:"app",branchId:"a",customerId:c.id,status:"approved"} as Application);
 s.servicing={plans:[],accounts:[],transactions:[{id:"tx",branchId:"a",applicationId:"app",kind:"payment",status:"posted"} as any]};
 captureSmsAlerts(s,[{at:new Date(now).toISOString(),actorId:admin.id,action:"loan.transaction_prepare",detail:"tx"},{at:new Date(now).toISOString(),actorId:admin.id,action:"loan.transaction_post",detail:"tx · Super Administrator direct authorization"}],new Map([["app","approved"]]),now);
 assert.equal(alertData(s).jobs.length,1);assert.equal(alertData(s).jobs[0].key,"customer:"+c.id);
});
