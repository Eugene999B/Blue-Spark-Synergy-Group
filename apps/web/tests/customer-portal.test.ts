import assert from "node:assert/strict";
import {test} from "node:test";
import {randomBytes} from "node:crypto";
import {emptyState,addFirstAdministrator,createStaff,createCustomer,changeStaffAssignment,blankProduct} from "../lib/control/engine.ts";
import {portal,reserveOtp,finishOtp,verifyOtp,findProof,accountSetup,newSession,authenticate,customerView,requestLoan,requestKyc,addMessage,staffPortalView,validPin,limitPortal,confirmRegisteredPhone,maySelfApply,pinSecret} from "../lib/control/customer-portal.ts";
import {bridgeSignature,validBridge} from "../lib/control/customer-bridge.ts";
const key=randomBytes(32),now=Date.now();
function fixture(){const state=emptyState();state.branches.push({id:"a",code:"AA",name:"Branch A",active:true},{id:"b",code:"BB",name:"Branch B",active:true});const admin=addFirstAdministrator(state,{name:"Test Admin",phone:"0244000001",password:"Strong-Example-123"},"hash");const officer=createStaff(state,admin.id,{name:"Test Officer",phone:"0244000002",roleId:"credit",branchId:"a",password:"Strong-Example-123"},"officer-hash");const other=createStaff(state,admin.id,{name:"Test Support",phone:"0244000003",roleId:"support",branchId:"b",password:"Strong-Example-123"},"support-hash");return {state,admin,officer,other};}
test("SMS code is bounded, stored only as digest, expires and cannot be replayed",()=>{
 const {state}=fixture(),p=portal(state);const c=reserveOtp(p,"+233244000091","source","activate","197364",key,now)!;
 assert.notEqual(c.hash,"197364");assert.equal(verifyOtp(p,c.id,"197364",key,now),null);assert.equal(finishOtp(p,c.id,true,now),true);
 assert.equal(reserveOtp(p,c.phone,"source","activate","293847",key,now+1000),null);
 assert.equal(verifyOtp(p,c.id,"000000",key,now),null);const v=verifyOtp(p,c.id,"197364",key,now)!;assert.ok(v.proof);assert.equal(verifyOtp(p,c.id,"197364",key,now),null);
 assert.equal(findProof(p,c.id,v.proof,key,now),c);assert.equal(findProof(p,c.id,v.proof,key,now+600001),undefined);
 const expired=reserveOtp(p,"+233244000092","source","activate","123457",key,now)!;finishOtp(p,expired.id,true,now);assert.equal(verifyOtp(p,expired.id,"123457",key,now+300001),null);
});
test("five failed codes invalidate challenge; unavailable and blocked records cannot activate",()=>{
 const {state,officer}=fixture(),p=portal(state);const customer=createCustomer(state,officer.id,{name:"Test Customer",phone:"0244000091",branchId:"a"});const c=reserveOtp(p,customer.phone,"source","activate","197364",key,now)!;finishOtp(p,c.id,true,now);
 for(let i=0;i<5;i++)assert.equal(verifyOtp(p,c.id,"123456",key,now),null);assert.equal(verifyOtp(p,c.id,"197364",key,now),null);
 const c2=reserveOtp(p,customer.phone,"source","activate","197364",key,now+61000)!;finishOtp(p,c2.id,true,now+61000);verifyOtp(p,c2.id,"197364",key,now+61000);
 assert.throws(()=>accountSetup(state,c2,"hashed",{name:"",branchId:"",consent:true},now),/confirm your identity/);
 customer.portalBindingVerifiedAt=new Date(now).toISOString();customer.portalBlocked=true;assert.throws(()=>accountSetup(state,c2,"hash",{name:"",branchId:"",consent:true},now),/confirm your account/);
});
test("verified phone enrollment creates one account; sessions cannot access other records; PIN reset invalidates prior session",()=>{
 const {state,officer}=fixture(),p=portal(state);p.allowNew=true;const c=reserveOtp(p,"+233244000091","source","activate","197364",key,now)!;finishOtp(p,c.id,true,now);const v=verifyOtp(p,c.id,"197364",key,now)!;
 assert.throws(()=>accountSetup(state,{...v.challenge,status:"sent"},"hashed",{name:"Test Customer",branchId:"a",consent:true},now),/invalid or expired/);
 const account=accountSetup(state,v.challenge,"hashed",{name:"Test Customer",branchId:"a",consent:true},now);assert.equal(c.status,"used");assert.equal(findProof(p,c.id,v.proof,key,now),undefined);
 const session=newSession(p,account,key,now),own=authenticate(state,session,key,now)!;assert.equal(own.id,account.customerId);assert.equal(authenticate(state,"bad",key,now),undefined);
 const other=createCustomer(state,officer.id,{name:"Other Customer",phone:"0244000092",branchId:"a"});addMessage(state,other,"staff","Private other message",officer.id);addMessage(state,own,"customer","My question");
 assert.equal(customerView(state,own).messages.length,1);assert.ok(!JSON.stringify(customerView(state,own)).includes("Private other message"));assert.ok(!JSON.stringify(customerView(state,own)).includes("hashed"));
 const reset=reserveOtp(p,own.phone,"source","reset","432198",key,now+61000)!;finishOtp(p,reset.id,true,now+61000);verifyOtp(p,reset.id,"432198",key,now+61000);accountSetup(state,reset,"newHash",{name:"",branchId:"",consent:false},now+61000);assert.equal(authenticate(state,session,key,now+61000),undefined);
 const next=newSession(p,account,key,now+61000);own.portalBlocked=true;assert.equal(authenticate(state,next,key,now+61000),undefined);
});
test("first online request uses policy bounds; staff-managed residents cannot self-apply; branch-scoped support",()=>{
 const {state,admin,officer,other}=fixture(),p=portal(state);const c=createCustomer(state,officer.id,{name:"Test Customer",phone:"0244000091",branchId:"a"});requestKyc(state,c);
 assert.throws(()=>requestLoan(state,c,{productId:"x"}),/loan officer/);
 p.allowNew=true;c.createdBy="self-service";p.firstLoanLimitPesewas=80000;state.products.push({...blankProduct("TEST"),id:"x",name:"Test",status:"approved",pricingVerified:true,minPrincipalPesewas:10000,maxPrincipalPesewas:100000,minTermMonths:1,maxTermMonths:6});
 state.businessPolicies.push({id:"pol",version:1,status:"approved",proposedBy:admin.id,createdAt:new Date().toISOString(),minPrincipalPesewas:10000,maxPrincipalPesewas:100000,minTermMonths:1,maxTermMonths:6} as any);
 assert.throws(()=>requestLoan(state,c,{productId:"x",principalPesewas:100001,termMonths:2,purpose:"Stock"}),/eligible/);
 const r=requestLoan(state,c,{productId:"x",principalPesewas:50000,termMonths:2,purpose:"Stock"});assert.equal(r.status,"new");assert.throws(()=>requestLoan(state,c,{productId:"x",principalPesewas:50000,termMonths:2,purpose:"Stock"}),/current application/);
 addMessage(state,c,"customer","Need help");
 assert.equal(staffPortalView(state,other,["customers.support","customers.read"]).messages.length,0);
 assert.equal(staffPortalView(state,officer,["customers.write","lending.originate"]).messages.length,1);
 assert.throws(()=>changeStaffAssignment(state,admin.id,admin.id,"credit","a"),/Another Super/);
 changeStaffAssignment(state,admin.id,other.id,"super",null);assert.equal(other.roleId,"super");assert.ok(other.sessionVersion);
});
test("signed bridge rejects mutations and stale requests; simple PINs rejected",()=>{
 const at=String(now),nonce="a".repeat(48),body='{"action":"state"}',sig=bridgeSignature(key,at,nonce,body);assert.ok(validBridge(key,at,nonce,body,sig,now));assert.ok(!validBridge(key,at,nonce,body+" ",sig,now));assert.ok(!validBridge(key,at,nonce,body,sig,now+31000));assert.ok(!validPin("123456"));assert.ok(!validPin("111111"));assert.ok(validPin("3851"));assert.ok(!validPin("1234"));assert.ok(!validPin("1111"));assert.notEqual(pinSecret(key,"3851"),"3851");
 const {state}=fixture(),p=portal(state);assert.equal(limitPortal(p,"key",now,1,60000),true);assert.equal(limitPortal(p,"key",now,1,60000),false);
});


test("staff registration enables phone activation only after consent and confirmed ownership; no online application",()=>{
 const {state,officer}=fixture(),p=portal(state);p.allowNew=true;const c=createCustomer(state,officer.id,{name:"Registered Borrower",phone:"0244000091",branchId:"a"});
 assert.throws(()=>confirmRegisteredPhone(state,c,officer.id,true),/consent/);c.privacyConsentAt=new Date(now).toISOString();confirmRegisteredPhone(state,c,officer.id,true);
 const challenge=reserveOtp(p,c.phone,"source","activate","197364",key,now)!;finishOtp(p,challenge.id,true,now);verifyOtp(p,challenge.id,"197364",key,now);
 const account=accountSetup(state,challenge,"peppered hash",{name:"",branchId:"",consent:true},now);
 assert.equal(account.customerId,c.id);assert.equal(state.customers.length,1);assert.equal(account.pinVersion,2);assert.equal(maySelfApply(state,c),false);assert.equal(customerView(state,c).canSelfApply,false);
});
test("new customer can submit an unpriced intake request while staff commission products",()=>{
 const {state}=fixture(),p=portal(state);p.allowNew=true;
 const c={id:"new-request-test",name:"New Applicant",phone:"+233244000099",branchId:"a",active:true,createdBy:"self-service",privacyConsentAt:new Date(now).toISOString()};
 state.customers.push(c);
 const r=requestLoan(state,c,{productId:"",principalPesewas:250000,termMonths:4,purpose:"Stock for shop"});
 assert.equal(r.productId,"");assert.equal(r.status,"new");assert.equal(state.applications.length,0);assert.equal(customerView(state,c).activeRequest,true);
 assert.throws(()=>requestLoan(state,c,{productId:"",principalPesewas:10000,termMonths:1,purpose:"Stock"}),/current application/);
});
