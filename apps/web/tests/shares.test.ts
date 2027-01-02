import test from "node:test";
import assert from "node:assert/strict";
import {emptyState,addFirstAdministrator,createStaff,permissionsOf,validStaffAssignment,reserveStaffInvite,finishStaffInvite,acceptStaffInvite,revokeStaffInvite} from "../lib/control/engine.ts";
import {recordSharePosition,shareholderView,prepareDistribution,reviewDistribution,recordDistributionPayment,percentageBps,allocatedBps} from "../lib/control/shares.ts";
import {reserveInviteOtp,finishInviteOtp,verifyInviteOtp,inviteProfile,staffInvitationContext,staffInvitationPhone} from "../lib/control/staff-invitation.ts";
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
test("distribution integer rounding, direct administrator confirmation, frozen allocations and unique external reference",()=>{
 const {s,admin,holder,other,reviewer}=fixture();
 recordSharePosition(s,admin,holder.id,3333,0,"Register A",now);recordSharePosition(s,admin,other.id,6667,0,"Register B",now);
 const dist=prepareDistribution(s,admin,{title:"Board distribution",reference:"RES-001",date:day,totalPesewas:101},now);
 assert.equal(dist.allocations.reduce((n,a)=>n+a.amountPesewas,0),101);
 assert.equal(dist.status,"confirmed");assert.equal(dist.reviewedBy,admin.id);
 assert.equal(shareholderView(s,holder,day,day,now).ownDistribution.length,1);
 assert.throws(()=>reviewDistribution(s,reviewer,dist.id,true,now+1),/pending/);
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

import {compactStaffInvitations,consumeStaffInviteQuota} from "../lib/control/staff-invite-privacy.ts";
import {publicState} from "../lib/control/engine.ts";
import {smsRows} from "../lib/control/reporting.ts";
test("revoking a pending shareholder invitation removes personal data, SMS history and the reserved share; late callbacks cannot reactivate it",()=>{
 const {s,admin,holder}=fixture();recordSharePosition(s,admin,holder.id,8000,0,"Register A",now);
 const phone="+233244000005",hash="d".repeat(64),profile=inviteProfile({name:"Private Invitee",dateOfBirth:"1995-07-05",email:"test@example.com"},now);
 consumeStaffInviteQuota(s,key,phone,now);
 const invite=reserveStaffInvite(s,admin.id,{name:"Private Invitee",phone,roleId:"shareholder",branchId:null,sharePercentage:"20",shareReference:"Private ownership reference"},hash,now);
 assert.equal(allocatedBps(s,now),10000);finishStaffInvite(s,invite.id,true,now+1);
 const otp=reserveInviteOtp(s,hash,phone,profile,pw,"314159",key,now+2);
 assert.ok(smsRows(s).some(i=>i.id===invite.id));
 assert.throws(()=>revokeStaffInvite(s,holder.id,invite.id),/Administrator|permission/);
 revokeStaffInvite(s,admin.id,invite.id);
 assert.equal(s.invites.length,0);assert.equal(publicState(s,admin).invites.length,0);assert.equal(smsRows(s).some(i=>i.id===invite.id),false);
 assert.equal(allocatedBps(s,now+3),8000);assert.equal(finishStaffInvite(s,invite.id,true,now+3),false);assert.equal(finishInviteOtp(s,invite.id,otp.id,true,now+3),false);
 assert.throws(()=>verifyInviteOtp(s,hash,phone,profile,pw,otp.id,"314159",key,now+3),/invalid or expired/);
 assert.throws(()=>acceptStaffInvite(s,hash,phone,pw,"hash",now+3,profile),/invalid or expired/);
 const document=JSON.stringify(s);for(const secret of [invite.id,phone,"Private Invitee","Private ownership reference",hash,otp.id])assert.ok(!document.includes(secret),secret+" removed");
 assert.equal(s.staff.length,4);
 consumeStaffInviteQuota(s,key,phone,now+4);
 const next=reserveStaffInvite(s,admin.id,{name:"New invitation",phone,roleId:"shareholder",branchId:null,sharePercentage:"20",shareReference:"New register"}, "e".repeat(64),now+4);
 assert.ok(next.id!==invite.id);assert.equal(allocatedBps(s,now+5),10000);
});
test("legacy revoked invitations are removed, but aggregate quotas still prevent revoke-and-resend abuse and expire",()=>{
 const {s,admin}=fixture(),phone="+233244000005";
 // Legacy data intentionally simulates records created before deletion was introduced.
 const invite=reserveStaffInvite(s,admin.id,{name:"Legacy Private Name",phone,roleId:"shareholder",branchId:null,sharePercentage:"5",shareReference:"Legacy register"}, "b".repeat(64),now);
 invite.status="revoked";invite.tokenHash="";
 compactStaffInvitations(s,key,now+1);
 assert.equal(s.invites.length,0);
 assert.ok(!JSON.stringify(s).includes(invite.id));assert.ok(!JSON.stringify(s).includes(phone));assert.ok(!JSON.stringify(s).includes("Legacy Private Name"));
 for(let i=0;i<4;i++)consumeStaffInviteQuota(s,key,phone,now+2+i);
 assert.throws(()=>consumeStaffInviteQuota(s,key,phone,now+6),/Invitation limit/);
 for(let i=0;i<25;i++)consumeStaffInviteQuota(s,key,"+233244100"+String(i).padStart(3,"0"),now+8+i);
 assert.throws(()=>consumeStaffInviteQuota(s,key,"+233244999999",now+40),/Invitation limit/);
 compactStaffInvitations(s,key,now+25*3_600_000);
 assert.deepEqual(s.staffInviteQuota?.buckets,{});
 consumeStaffInviteQuota(s,key,phone,now+25*3_600_000+1);
});


test("secure invitation context pre-fills only the assigned phone and OTP cannot use a different destination",()=>{
 const {s,admin}=fixture(),hash="f".repeat(64),phone="+233244000005";
 const invite=reserveStaffInvite(s,admin.id,{name:"Private invite name",phone,roleId:"shareholder",branchId:null,sharePercentage:"10",shareReference:"Private register"},hash,now);
 assert.throws(()=>staffInvitationContext(s,hash,now),/invalid or expired/);
 finishStaffInvite(s,invite.id,true,now+1);
 assert.deepEqual(staffInvitationContext(s,hash,now+2),{phone,expiresAt:invite.expiresAt});
 assert.equal(staffInvitationPhone(s,hash,now+2),phone);
 assert.equal(staffInvitationPhone(s,hash,now+2,"0244000005"),phone);
 assert.throws(()=>staffInvitationPhone(s,hash,now+2,"0244000006"),/invalid or expired/);
 assert.throws(()=>staffInvitationContext(s,"wrong",now+2),/invalid or expired/);
 assert.throws(()=>staffInvitationContext(s,"0".repeat(64),now+2),/invalid or expired/);
 assert.throws(()=>staffInvitationContext(s,hash,invite.expiresAt),/invalid or expired/);
 admin.status="suspended";assert.throws(()=>staffInvitationContext(s,hash,now+2),/invalid or expired/);admin.status="active";
 revokeStaffInvite(s,admin.id,invite.id);assert.throws(()=>staffInvitationContext(s,hash,now+3),/invalid or expired/);
});

import {resumeInviteOtp,InviteOtpRetryError} from "../lib/control/staff-invitation.ts";
import {parseSmsGatewayResponse} from "../lib/control/staff-sms-delivery.ts";
test("gateway response parser retains only safe references for both actual response shapes and distinguishes uncertainty",()=>{
 assert.deepEqual(parseSmsGatewayResponse(200,{status:"success",data:[{id:"provider-uuid",recipient:"+233244000001",message:"private"}]}),{status:"accepted",providerId:"provider-uuid"});
 assert.deepEqual(parseSmsGatewayResponse(200,{status:"success",data:{id:"provider-id"}}),{status:"accepted",providerId:"provider-id"});
 assert.equal(parseSmsGatewayResponse(200,{status:"success",data:{id:"invalid reference"}}).providerId,undefined);
 assert.equal(parseSmsGatewayResponse(429,null).status,"rejected");
 assert.equal(parseSmsGatewayResponse(503,null).status,"unknown");
 assert.equal(parseSmsGatewayResponse(200,{status:"error"}).status,"unknown");
});
test("activation retries preserve the valid same-profile challenge, enforce a cooldown and permanent limit, and keep safe delivery references",()=>{
 const {s,admin}=fixture(),hash="c".repeat(64),profile=inviteProfile({name:"Test Recipient",dateOfBirth:"1990-01-01"},now);
 const i=reserveStaffInvite(s,admin.id,{phone:"0244000005",roleId:"super",branchId:null},hash,now);
 finishStaffInvite(s,i.id,true,now+1);
 const a=reserveInviteOtp(s,hash,i.phone,profile,pw,"314159",key,now+2);
 assert.equal(a.sendsRemaining,2);
 assert.equal(finishInviteOtp(s,i.id,a.id,{status:"accepted",providerId:"msg-one"},now+3),true);
 assert.equal(resumeInviteOtp(s,hash,i.phone,profile,pw,key,now+4)?.challengeId,a.id);
 assert.equal(resumeInviteOtp(s,hash,i.phone,{...profile,name:"Different Person"},pw,key,now+4),null);
 assert.throws(()=>reserveInviteOtp(s,hash,i.phone,profile,pw,"111111",key,now+4),e=>e instanceof InviteOtpRetryError&&e.sendsRemaining===2&&e.retryAt===now+60002);
 const b=reserveInviteOtp(s,hash,i.phone,profile,pw,"111111",key,now+60002);
 assert.equal(finishInviteOtp(s,i.id,b.id,{status:"rejected",reason:"Gateway rejected"},now+60003),false);
 assert.equal(resumeInviteOtp(s,hash,i.phone,profile,pw,key,now+60004),null);
 const c=reserveInviteOtp(s,hash,i.phone,profile,pw,"999999",key,now+120002);
 assert.equal(finishInviteOtp(s,i.id,c.id,{status:"unknown"},now+120003),true);
 assert.equal(resumeInviteOtp(s,hash,i.phone,profile,pw,key,now+120004)?.delivery,"unknown");
 assert.throws(()=>reserveInviteOtp(s,hash,i.phone,profile,pw,"123456",key,now+180002),e=>e instanceof InviteOtpRetryError&&e.sendsRemaining===0);
 assert.equal(verifyInviteOtp(s,hash,i.phone,profile,pw,c.id,"999999",key,now+120005),true);
 assert.equal(smsRows(s).find(r=>r.id===a.id)?.providerId,"msg-one");
 assert.equal(smsRows(s).find(r=>r.id===c.id)?.status,"verified");
 assert.ok(!JSON.stringify(smsRows(s)).includes("999999"));
 revokeStaffInvite(s,admin.id,i.id);
 assert.ok(!smsRows(s).some(r=>[a.id,b.id,c.id,i.id].includes(r.id)));
});
