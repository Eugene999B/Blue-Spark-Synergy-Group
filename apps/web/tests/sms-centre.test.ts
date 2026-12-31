import assert from "node:assert/strict";
import {test} from "node:test";
import {emptyState,addFirstAdministrator,createStaff,createCustomer} from "../lib/control/engine.ts";
import {smsCentre,smsCentreView,createSmsCampaign,reserveSmsBatch,finishSmsBatch,actionSmsCampaign,smsMessage} from "../lib/control/sms-centre.ts";
const now=Date.UTC(2026,0,1,12);
function fixture(){
 const s=emptyState();s.branches.push({id:"a",code:"AA",name:"Branch A",active:true});s.smsPolicy={senderApproved:true};
 const admin=addFirstAdministrator(s,{name:"Test Admin",phone:"0244000001",password:"Strong-Example-123"},"hash");
 const staff=createStaff(s,admin.id,{name:"Test Officer",phone:"0244000002",roleId:"credit",branchId:"a",password:"Strong-Example-123"},"hash");staff.mustChangePassword=false;
 const customer=createCustomer(s,staff.id,{name:"Test Customer",phone:"0244000091",branchId:"a"});
 return {s,admin,staff,customer};
}
test("SMS directory is admin-only, masked, consent and account based",()=>{
 const {s,admin,staff,customer}=fixture();
 assert.throws(()=>smsCentreView(s,staff,true,now),/Administrator/);
 assert.equal(smsCentreView(s,admin,true,now).directory.some(r=>r.kind==="customer"),false);
 customer.smsServiceConsentAt=new Date(now).toISOString();
 s.customerPortal={accounts:[{customerId:customer.id}]} as any;
 assert.equal(smsCentreView(s,admin,true,now).directory.some(r=>r.kind==="customer"),false);
 customer.portalPhoneConfirmedAt=new Date(now).toISOString();
 assert.equal(smsCentreView(s,admin,true,now).directory.some(r=>r.kind==="customer"),true);
 assert.equal(smsCentreView(s,admin,false,now).directory.some(r=>r.kind==="customer"),false);
 assert.ok(!JSON.stringify(smsCentreView(s,admin,true,now)).includes(customer.phone));
 assert.throws(()=>smsMessage("x".repeat(161)));
});
test("queue is deduplicated; reserved sends cannot be reserved twice; unknown never retried",()=>{
 const {s,admin,staff}=fixture(),input={title:"Notice",message:"Check your workspace.",keys:["staff:"+staff.id,"staff:"+staff.id]};
 const created=createSmsCampaign(s,admin,input,true,now);
 assert.equal(smsCentre(s).campaigns[0].recipients.length,1);
 assert.equal(createSmsCampaign(s,admin,input,true,now+1).duplicate,true);
 assert.throws(()=>reserveSmsBatch(s,admin,created.id,true,false,now),/not enabled/);
 assert.throws(()=>reserveSmsBatch(s,admin,created.id,true,true,Date.UTC(2026,0,1,23)),/quiet hours/);
 assert.equal(reserveSmsBatch(s,admin,created.id,true,true,now).batch.length,1);
 assert.equal(reserveSmsBatch(s,admin,created.id,true,true,now+1).batch.length,0);
 finishSmsBatch(s,created.id,[{key:"staff:"+staff.id,outcome:{status:"unknown"}}],now+2);
 actionSmsCampaign(s,admin,created.id,"retry",now+3);
 assert.equal(smsCentre(s).campaigns[0].recipients[0].status,"unknown");
});
test("dispatch rechecks eligibility; rejection can be retried; cancellation stops queue",()=>{
 const {s,admin,staff}=fixture(),input={title:"Notice",message:"Check your workspace.",keys:["staff:"+staff.id]};
 const {id}=createSmsCampaign(s,admin,input,true,now);
 reserveSmsBatch(s,admin,id,true,true,now);
 finishSmsBatch(s,id,[{key:"staff:"+staff.id,outcome:{status:"rejected"}}],now+1);
 actionSmsCampaign(s,admin,id,"retry",now+2);staff.status="suspended";
 assert.equal(reserveSmsBatch(s,admin,id,true,true,now+3).batch.length,0);
 assert.equal(smsCentre(s).campaigns[0].recipients[0].status,"skipped");
 staff.status="active";const next=createSmsCampaign(s,admin,{...input,message:"New notice."},true,now+4);
 actionSmsCampaign(s,admin,next.id,"cancel",now+5);
 assert.equal(reserveSmsBatch(s,admin,next.id,true,true,now+6).batch.length,0);
});

import {staffInvitationIntro,staffInvitationMessage,invitationSmsSegments} from "../lib/control/staff-invite-message.ts";
test("staff and shareholder invitations address the reference name and preserve the secure activation link",()=>{
 const token="ab".repeat(32),message=staffInvitationMessage("Eugene Appiah",token);
 assert.equal(message,"Dear Eugene Appiah, welcome to Blue Spark Synergy Group. Click this link to activate your account within 4 hours:\nhttps://staff.bluesparksynergygroup.com/staff/invitation#"+token);
 assert.equal(invitationSmsSegments(message),2);
 assert.equal(invitationSmsSegments(staffInvitationMessage("A".repeat(80),token)),2);
 assert.ok(staffInvitationIntro(undefined).startsWith("Hello,"));
 assert.ok(staffInvitationIntro("Invited account").startsWith("Hello,"));
 assert.ok(staffInvitationIntro("  Eugene\n  Appiah  ").startsWith("Dear Eugene Appiah,"));
 assert.ok(staffInvitationIntro("Kwabɛna O’Neill").startsWith("Dear Kwabɛna O'Neill,"));
 assert.ok(invitationSmsSegments(staffInvitationMessage("Kwabɛna O’Neill",token))>2);
 assert.throws(()=>staffInvitationMessage("Eugene","bad token"),/Invalid invitation token/);
 assert.equal(invitationSmsSegments("A".repeat(160)),1);
 assert.equal(invitationSmsSegments("A".repeat(161)),2);
 assert.equal(invitationSmsSegments("A".repeat(159)+"^"),2);
});
