import test from "node:test";
import assert from "node:assert/strict";
import {createHash,createPublicKey,publicEncrypt,randomBytes,createCipheriv,constants} from "node:crypto";
import {emptyState,type Staff} from "../lib/control/engine.ts";
import {prepareOwnerImport,applyOwnerImport} from "../lib/control/owner-legacy-migration.ts";
import {confirmOwnerPendingBalance,confirmedPendingBalances} from "../lib/control/legacy-balance.ts";
import {customerView,accountBound} from "../lib/control/customer-portal.ts";
import {servicingView} from "../lib/control/servicing.ts";
import {importLegacyBatch,previewLegacyBatch} from "../lib/control/legacy-import.ts";
const admin={id:"administrator",name:"Example administrator",phone:"+233240000001",roleId:"super",branchId:null,status:"active",passwordHash:"fixture",failedAttempts:0,lockedUntil:null,mustChangePassword:false,createdBy:null} as Staff;
test("one-time encrypted historical import preserves real data, opens balances and stages uncertain debt without creating a login",()=>{
 const old=process.env.BLUE_SPARK_CONTROL_KEY;process.env.BLUE_SPARK_CONTROL_KEY=Buffer.alloc(32,7).toString("base64");try{
 const s=emptyState();s.staff.push(admin);s.branches.push({id:"head",code:"HO",name:"Head Office",active:true},{id:"other",code:"OTHER",name:"Other",active:true});
 const rows=Array.from({length:7},(_,i)=>({reference:"EXAMPLE-"+(i+1),name:"Example person "+i,phone:"05500001"+String(i).padStart(2,"0"),location:"Example town",issuedOn:"2026-01-01",termMonths:1,frequency:"MONTHLY" as const,firstDueDate:"2026-02-01",lastDueDate:"2026-02-01",instalments:1,principalPesewas:100000,repaymentPesewas:110000,regularInstalmentPesewas:110000,sourceRate:"10% for term",lienPercent:"10",lienHeldPesewas:10000,netReceivedPesewas:null,payments:[{date:"2026-02-02",amountPesewas:20000}],phoneAuthorized:true,pendingReview:i===6,reviewNotes:i===6?"Wait for source confirmation":undefined}));
 const prep=prepareOwnerImport(s),bytes=Buffer.from(JSON.stringify({schema:"blue-spark-existing-loans-v1",rows})),hash=createHash("sha256").update(bytes).digest("hex"),key=randomBytes(32),iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv),ciphertext=Buffer.concat([cipher.update(bytes),cipher.final()]),wrapped=publicEncrypt({key:createPublicKey({key:Buffer.from(prep.publicKey!,"base64"),format:"der",type:"spki"}),padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:"sha256"},key),envelope=Buffer.from(JSON.stringify({wrapped:wrapped.toString("base64"),iv:iv.toString("base64"),tag:cipher.getAuthTag().toString("base64"),ciphertext:ciphertext.toString("base64")})).toString("base64");
 const before=structuredClone(s);assert.throws(()=>applyOwnerImport(s,envelope,Date.now(),"bad",true),/does not match/);assert.deepEqual(s,before);const r=applyOwnerImport(s,envelope,Date.now(),hash,true);assert.equal(r.status,"completed");assert.equal(s.staff.length,1);assert.equal(s.customers.length,7);assert.equal(s.servicing?.accounts.length,6);assert.equal(s.servicing?.transactions.length,6);assert.equal(s.journalDrafts?.length,6);assert.ok(s.journalDrafts?.every(j=>j.migrationOpening&&j.lines.every(l=>l.accountId!==s.servicing!.mapping!.cash)));assert.equal(s.legacyDrafts?.length,1);const pending=s.customers.find(x=>x.portalBlocked);assert.ok(pending);assert.ok(!s.ownerLegacyMigration?.encryptedPrivateKey);assert.equal(applyOwnerImport(s,envelope,Date.now(),hash,true).status,"completed");assert.equal(s.servicing?.accounts.length,6);
 const request={referenceHash:createHash("sha256").update(rows[6].reference).digest("hex"),totalRepaymentPesewas:110000,paidPesewas:30000};
 const oldTransactions=s.servicing!.transactions.length,oldJournals=s.journalDrafts!.length;
 assert.throws(()=>confirmOwnerPendingBalance(s,{...request,paidPesewas:10000}),/conflicts/);
 const confirmed=confirmOwnerPendingBalance(s,request);
 assert.equal(confirmed.balance,80000);assert.equal(confirmed.undatedPaid,10000);assert.equal(pending.portalBlocked,false);assert.equal(accountBound(s,pending),true);
 assert.equal(s.servicing!.transactions.length,oldTransactions);assert.equal(s.journalDrafts!.length,oldJournals);
 assert.equal(s.legacyDrafts![0].row.payments.length,1);assert.equal(confirmedPendingBalances(s).length,1);
 const audit=s.audit.length;assert.deepEqual(confirmOwnerPendingBalance(s,request),confirmed);assert.equal(s.audit.length,audit);
 assert.equal(customerView(s,pending).pendingConfirmed[0].balance,80000);assert.equal(customerView(s,pending).score.totalPaidPesewas,30000);assert.equal(customerView(s,s.customers[0]).pendingConfirmed.length,0);
 assert.equal(servicingView(s,admin,["finance.read","scope.all"]).pendingConfirmed.length,1);
 assert.equal(servicingView(s,{...admin,roleId:"cashier",branchId:"other"},["lending.collect"]).pendingConfirmed.length,0);
 assert.equal(previewLegacyBatch(s,admin,[{...rows[6],pendingReview:false}],"head").ready,false);
 importLegacyBatch(s,admin,[{...rows[6],payments:[...rows[6].payments,{date:"2026-02-03",amountPesewas:10000}],pendingReview:false}],"head",{attested:true,phoneAttested:true,postOpening:true,enabled:true});assert.equal(s.customers.length,7);assert.equal(pending.portalBlocked,false);assert.equal(s.legacyDrafts?.length,0);
 }finally{if(old===undefined)delete process.env.BLUE_SPARK_CONTROL_KEY;else process.env.BLUE_SPARK_CONTROL_KEY=old;}
});
