import test from "node:test";
import assert from "node:assert/strict";
import {emptyState,addFirstAdministrator,createStaff,permissionsOf,validStaffAssignment,reserveStaffInvite,finishStaffInvite,acceptStaffInvite,revokeStaffInvite} from "../lib/control/engine.ts";
import {recordSharePosition,shareholderView,prepareDistribution,reviewDistribution,recordDistributionPayment,percentageBps,allocatedBps} from "../lib/control/shares.ts";
import {reserveInviteOtp,finishInviteOtp,verifyInviteOtp,inviteProfile} from "../lib/control/staff-invitation.ts";
import {saveAlertRule,captureSmsAlerts,reserveAlertBatch,scheduleSmsAlerts,alertData} from "../lib/control/sms-alerts.ts";
const now=Date.UTC(2026,11,31,13),pw="Strong-Test-Password-4321",key=Buffer.alloc(32,3),day="2026-12-31";
function fixture(){
 const s=emptyState(),admin=addFirstAdministrator(s,{name:"Test Admin",phone:"0244000001",password:pw},"hash");
 const make=(name:string,phone:string,roleId:string)=>{let a=createStaff(s,admin.id,{name,phone,roleId,branchId:null,password:pw},"hash");a.mustChangePassword=false;return a;};
 const holder=make("Test Holder","0244000002","shareholder"),other=make("Other Holder","0244000003","shareholder"),reviewer=make("Reviewer Admin","0244000004","super");
 return {s,admin,holder,other,reviewer};
}
test("shareholder role is branchless without operational powers; dual roles retain only their assigned permissions",()=>{
 const {s,admin,holder,other}=fixture();
 assert.equal(validStaffAssignment(s,holder),true);assert.deepEqual(permissionsOf(s,holder),[]);
 recordSharePosition(s,admin,holder.id,2500,10000,"Register 001",now);
 recordSharePosition(s,admin,admin.id,7500,30000,"Register 002",now);
 assert.ok(permissionsOf(s,admin).includes("staff.grant_admin"));
 const view=shareholderView(s,holder,day,day,now);
 assert.equal(view.own?.bps,2500);assert.equal(view.isAdmin,false);assert.equal(view.positions,undefined);assert.equal(view.directory,undefined);assert.ok(!JSON.stringify(view).includes(admin.id));
 assert.equal(shareholderView(s,other,day,day,now).financials,null);
 assert.throws(()=>recordSharePosition(s,holder,holder.id,9000,0,"Forbidden",now),/Administrator/);
 assert.throws(()=>recordSharePosition(s,admin,other.id,1,0,"Too much",now),/100%/);
 assert.equal(percentageBps("12.34"),1234);assert.throws(()=>percentageBps("12.345"));
 recordSharePosition(s,admin,holder.id,2000,10000,"Register amendment",now+1);
 assert.equal(s.shares?.changes[0].beforeBps,2500);assert.equal(s.shares?.changes[0].afterBps,2000);
});
test("invites reserve ownership and require invitation OTP, correct number, bound details, expiry and no reuse",()=>{
 const {s,admin,holder}=fixture();recordSharePosition(s,admin,holder.id,8000,0,"Register A",now);
 const hash="a".repeat(64),profile=inviteProfile({name:"Invited holder",dateOfBirth:"1995-07-05",email:"test@example.com"},now);
 const invite=reserveStaffInvite(s,admin.id,{phone:"0244000005",roleId:"shareholder",branchId:null,sharePercentage:"20",shareReference:"Register B"},hash,now);
 assert.equal(allocatedBps(s,now),10000);
 assert.throws(()=>reserveStaffInvite(s,admin.id,{phone:"0244000006",roleId:"shareholder",branchId:null,sharePercentage:"1",shareReference:"Register C"},"b".repeat(64),now),/100%/);
 finishStaffInvite(s,invite.id,true,now+1);
 assert.throws(()=>acceptStaffInvite(s,hash,invite.phone,pw,"hash",now+2,profile),/Verify/);
 const otp=reserveInviteOtp(s,hash,invite.phone,profile,pw,"314159",key,now+2);assert.equal(finishInviteOtp(s,invite.id,otp.id,true,now+3),true);
 assert.throws(()=>reserveInviteOtp(s,hash,invite.phone,profile,pw,"111111",key,now+3),/Wait/);
 assert.equal(verifyInviteOtp(s,hash,invite.phone,profile,pw,otp.id,"000000",key,now+4),false);
 assert.equal(verifyInviteOtp(s,hash,invite.phone,{...profile,name:"Edited name"},pw,otp.id,"314159",key,now+5),false);
 assert.equal(verifyInviteOtp(s,hash,invite.phone,profile,pw,otp.id,"314159",key,now+6),true);
 const owner=acceptStaffInvite(s,hash,invite.phone,pw,"hash",now+6,profile);
 assert.equal(owner.name,profile.name);assert.equal(owner.dateOfBirth,profile.dateOfBirth);assert.equal(owner.email,profile.email);assert.ok(owner.phoneVerifiedAt);assert.equal(owner.mustChangePassword,false);assert.equal(s.shares?.positions.find(p=>p.staffId===owner.id)?.bps,2000);assert.equal(invite.otp,undefined);
 assert.throws(()=>acceptStaffInvite(s,hash,invite.phone,pw,"hash",now+7,profile),/expired/);
});
test("distribution integer rounding, independent confirmation, frozen allocations and unique external reference",()=>{
 const {s,admin,holder,other,reviewer}=fixture();
 recordSharePosition(s,admin,holder.id,3333,0,"Register A",now);recordSharePosition(s,admin,other.id,6667,0,"Register B",now);
 const dist=prepareDistribution(s,admin,{title:"Board distribution",reference:"RES-001",date:day,totalPesewas:101},now);
 assert.equal(dist.allocations.reduce((n,a)=>n+a.amountPesewas,0),101);
 assert.throws(()=>reviewDistribution(s,admin,dist.id,true,now),/different/);
 assert.equal(shareholderView(s,holder,day,day,now).ownDistribution.length,0);
 reviewDistribution(s,reviewer,dist.id,true,now+1);
 recordSharePosition(s,admin,holder.id,3000,0,"Amended",now+2);
 const a=dist.allocations.find(a=>a.staffId===holder.id)!;assert.equal(a.bps,3333);
 recordDistributionPayment(s,admin,{id:dist.id,staffId:holder.id,date:day,reference:"PAY-001",amountPesewas:1},now+3);
 assert.throws(()=>recordDistributionPayment(s,admin,{id:dist.id,staffId:other.id,date:day,reference:"PAY-001",amountPesewas:1},now+4),/already recorded/);
 assert.throws(()=>recordDistributionPayment(s,admin,{id:dist.id,staffId:holder.id,date:day,reference:"PAY-002",amountPesewas:1000},now+5),/outside/);
 const v=shareholderView(s,holder,day,day,now);assert.equal(v.ownDistribution.length,1);assert.equal(v.ownDistribution[0].paidPesewas,1);assert.equal(v.ownDistribution[0].bps,3333);assert.ok(!JSON.stringify(v).includes(other.id));
});
test("shareholder SMS defaults off and is scoped to actual owners, affected holder, and configured recipients",()=>{
 const {s,admin,holder,other}=fixture();s.smsPolicy={senderApproved:true};
 recordSharePosition(s,admin,holder.id,5000,0,"Register A",now);recordSharePosition(s,admin,other.id,5000,0,"Register B",now);
 saveAlertRule(s,admin,{id:"shareholderPosition",enabled:true,roles:["shareholder"]},now-1000);
 const n=s.audit.length;recordSharePosition(s,admin,holder.id,4500,0,"Register amendment",now+1);
 captureSmsAlerts(s,s.audit.slice(0,s.audit.length-n),new Map(),now+1);
 assert.equal(alertData(s).jobs.length,1);assert.equal(alertData(s).jobs[0].key,"staff:"+holder.id);
 const batch=reserveAlertBatch(s,now+2,true,true);assert.equal(batch.length,1);assert.equal(batch[0].phone,holder.phone);
});
test("fictional ledger entries are excluded from shareholder financial aggregates",()=>{
 const {s,admin,holder}=fixture();recordSharePosition(s,admin,holder.id,10000,0,"Register A",now);
 s.branches.push({id:"real",name:"Real",code:"REAL",active:true},{id:"bs-test-v1-fake",name:"Fixture",code:"TEST",active:true});
 s.ledgerAccounts=[{id:"cash",code:"CASH",name:"Cash",type:"ASSET",active:true},{id:"capital",code:"CAP",name:"Capital",type:"EQUITY",active:true}];
 const lines=[{accountId:"cash",debitPesewas:101,creditPesewas:0},{accountId:"capital",debitPesewas:0,creditPesewas:101}];
 s.journalDrafts=[{id:"real-journal",date:day,status:"posted",branchId:"real",lines},{id:"bs-test-v1-journal",date:day,status:"posted",branchId:"bs-test-v1-fake",lines}] as any;
 const v=shareholderView(s,holder,day,day,now);assert.equal(v.financials?.assets,101);assert.equal(v.estimatedEquity,101);
});
