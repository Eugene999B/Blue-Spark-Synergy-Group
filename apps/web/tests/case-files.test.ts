import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {validateProfile,parseEvidence,encryptFile,decryptFile,identityHash,completeness,assertCaseReady,cases,revisionOf,safeVerification,evidenceScope} from "../lib/control/case-files.ts";
import {emptyState,type Staff,type Application} from "../lib/control/engine.ts";
const now=new Date("2026-12-28");
const profile={dateOfBirth:"1995-06-01",ghanaCard:"GHA-123456789-0",address:"Test address",employment:"employed",occupation:"Test profession",monthlyIncomePesewas:300000,monthlyDebtPesewas:30000,monthlyExpensesPesewas:90000,consent:true};
test("identity profile validates adult, format, consent and integer cash",()=>{
 assert.equal(validateProfile(profile,now).monthlyIncomePesewas,300000);
 for(const bad of [{dateOfBirth:"2015-01-01"},{ghanaCard:"bad"},{consent:false},{monthlyIncomePesewas:1.01},{monthlyDebtPesewas:null},{nextOfKinName:"Test"}])assert.throws(()=>validateProfile({...profile,...bad},now));
});
test("vault encrypts data and authenticates record identity",()=>{
 process.env.BLUE_SPARK_CONTROL_KEY=randomBytes(32).toString("base64");
 const raw=Buffer.from(JSON.stringify(profile)),sealed=encryptFile("one",raw);
 assert.equal(sealed.includes(Buffer.from(profile.ghanaCard)),false);
 assert.deepEqual(decryptFile("one",sealed),raw);assert.throws(()=>decryptFile("two",sealed));
 sealed[15]^=1;assert.throws(()=>decryptFile("one",sealed));assert.equal(identityHash(profile.ghanaCard),identityHash(profile.ghanaCard));assert.notEqual(identityHash(profile.ghanaCard),profile.ghanaCard);
});
test("evidence rejects spoofing and oversized dimensions",()=>{
 const pdf=Buffer.from("%PDF-1.7\n%%EOF").toString("base64");assert.equal(parseEvidence("bank-statement","application/pdf",pdf).mime,"application/pdf");
 assert.throws(()=>parseEvidence("portrait","application/pdf",pdf));assert.throws(()=>parseEvidence("other","image/png",pdf));assert.throws(()=>parseEvidence("other","application/pdf","bad!"));
 const png=Buffer.alloc(30);Buffer.from([137,80,78,71,13,10,26,10]).copy(png);png.write("IHDR",12);png.writeUInt32BE(50000,16);png.writeUInt32BE(50000,20);assert.throws(()=>parseEvidence("portrait","image/png",png.toString("base64")));
});
test("KYC completeness, branch access and public document privacy",()=>{
 const s=emptyState(),data=cases(s);s.customers.push({id:"c",name:"Private person",phone:"Private phone",branchId:"b",active:true,createdBy:"staff"});assert.equal(completeness(s,"c").ready,false);assert.throws(()=>assertCaseReady(s,"c"));
 const staff={id:"staff",branchId:"b"} as Staff;assert.equal(evidenceScope(s,staff,["customers.write"],"c",true).id,"c");assert.throws(()=>evidenceScope(s,{...staff,branchId:"other"},["customers.write"],"c"));assert.throws(()=>evidenceScope(s,staff,["customers.read"],"c"));
 data.profiles.push({customerId:"c",vaultId:"x",identityHash:"hash",updatedAt:"now",updatedBy:"staff",version:1});for(const kind of ["portrait","ghana-card-front","ghana-card-back","bank-statement"] as const)data.evidence.push({id:kind,customerId:"c",kind,mime:"image/png",size:1,createdAt:"now",createdBy:"staff"});
 assert.equal(completeness(s,"c").ready,true);assert.throws(()=>assertCaseReady(s,"c"));data.terms.push({version:1,title:"terms",text:"text",publishedAt:"now",publishedBy:"staff"});assert.doesNotThrow(()=>assertCaseReady(s,"c"));
 const a={id:"a",customerId:"c",status:"draft",principalPesewas:10000} as Application;s.applications.push(a);const token="a".repeat(48);data.issued.push({id:"BS",token,applicationId:"a",customerId:"c",kind:"disclosure",issuedAt:"now",issuedBy:"staff",revision:revisionOf(a),sha256:"hash",termsVersion:1});const v=safeVerification(s,token);assert.equal(v?.status,"Current record");assert.equal(JSON.stringify(v).includes("Private"),false);assert.equal(safeVerification(s,"invalid"),null);a.status="approved";assert.match(safeVerification(s,token)!.status,/Earlier revision/);
});
