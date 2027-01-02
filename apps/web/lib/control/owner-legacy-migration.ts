/** One-shot infrastructure migration of the exact owner-provided 2027-01-02 file.
 * No route, new user, credentials, plaintext payload in source/logs, or new cash movement.
 * The runtime flag is checked against the precise Railway deployment identity in instrumentation.
 */
import {createHash,generateKeyPairSync,createPrivateKey,privateDecrypt,createDecipheriv,constants,randomUUID} from "node:crypto";
import {OWNER_MIGRATION_ACTOR,isSuperAdministrator,normalizePhone,type ControlState,type Staff} from "./engine.ts";
import {encryptFile,decryptFile} from "./case-files.ts";
import {importLegacyBatch,previewLegacyBatch,type LegacyLoanInput} from "./legacy-import.ts";
import {postingAllowed,type Mapping} from "./servicing.ts";
import {realPortfolioCheck} from "./test-data.ts";
const digest="6797099b622cc733b22eee2d0559f39d7cd169b35560ceaef3b28ef8ee2610ec";
const keyId="owner-legacy-migration-2027-01-02";
const actor:Staff={id:OWNER_MIGRATION_ACTOR,name:"Owner-authorized historical migration",phone:"",roleId:"super",branchId:null,status:"active",passwordHash:"no-login",failedAttempts:0,lockedUntil:null,mustChangePassword:false,createdBy:null};
export type OwnerMigrationState={publicKey?:string;encryptedPrivateKey?:string;expiresAt?:number;completedAt?:string;digest?:string;summary?:Record<string,unknown>};
function assertEnvironment(s:ControlState){if(s.syntheticTestData||!s.staff.some(isSuperAdministrator))throw Error("Real production administrator and clean portfolio required.");}
export function prepareOwnerImport(s:ControlState,now=Date.now()){
 assertEnvironment(s);if(s.ownerLegacyMigration?.completedAt)return {status:"completed",summary:s.ownerLegacyMigration.summary};
 if(!s.ownerLegacyMigration?.encryptedPrivateKey||!s.ownerLegacyMigration.expiresAt||s.ownerLegacyMigration.expiresAt<=now){const keys=generateKeyPairSync("rsa",{modulusLength:2048,publicKeyEncoding:{type:"spki",format:"der"},privateKeyEncoding:{type:"pkcs8",format:"der"}});s.ownerLegacyMigration={publicKey:keys.publicKey.toString("base64"),encryptedPrivateKey:encryptFile(keyId,keys.privateKey).toString("base64"),expiresAt:now+6*60*60*1000};}
 return {status:"ready",publicKey:s.ownerLegacyMigration.publicKey,expiresAt:s.ownerLegacyMigration.expiresAt,branches:s.branches.filter(b=>b.active&&!b.id.startsWith("bs-test-v1-")).map(b=>({code:b.code,name:b.name})),ledgerCount:s.ledgerAccounts?.length||0,mappingConfigured:!!s.servicing?.mapping,postingEnabled:postingAllowed(),portalEnabled:!!s.customerPortal?.enabled};
}
function chart(s:ControlState){
 const d=s.servicing??={accounts:[],plans:[],transactions:[]};if(d.mapping)return;
 if(s.ledgerAccounts?.length)throw Error("Existing accounting chart requires an approved loan mapping before import.");
 const specs=[['cash','1000','Cash and bank clearing','ASSET'],['principal','1200','Loans receivable — principal','ASSET'],['collateral','2100','Customer cash collateral held','LIABILITY'],['interest','4100','Loan interest income','INCOME'],['fee','4200','Loan processing fee income','INCOME']] as const;
 const m={} as Mapping;s.ledgerAccounts=[];
 for(const [key,code,name,type] of specs){const id=randomUUID();s.ledgerAccounts.push({id,code,name,type,active:true});m[key]=id;s.audit.unshift({at:new Date().toISOString(),actorId:actor.id,action:"accounting.account",detail:code+" created for owner-authorized migration"});}
 d.mapping=m;s.audit.unshift({at:new Date().toISOString(),actorId:actor.id,action:"loan.mapping",detail:"Owner-authorized loan control account mapping configured. No cash or bank balance posted."});
}
function decode(s:ControlState,envelope:string,now:number){
 const job=s.ownerLegacyMigration;if(!job?.encryptedPrivateKey||!job.expiresAt||job.expiresAt<=now)throw Error("One-time migration encryption key expired or missing.");
 if(envelope.length<100||envelope.length>50000)throw Error("Encrypted migration envelope invalid.");
 try{const e=JSON.parse(Buffer.from(envelope,"base64").toString("utf8")),key=privateDecrypt({key:createPrivateKey({key:decryptFile(keyId,Buffer.from(job.encryptedPrivateKey,"base64")),format:"der",type:"pkcs8"}),oaepHash:"sha256",padding:constants.RSA_PKCS1_OAEP_PADDING},Buffer.from(e.wrapped,"base64"));const cipher=createDecipheriv("aes-256-gcm",key,Buffer.from(e.iv,"base64"));cipher.setAuthTag(Buffer.from(e.tag,"base64"));return Buffer.concat([cipher.update(Buffer.from(e.ciphertext,"base64")),cipher.final()]);}catch{throw Error("Encrypted migration envelope could not be authenticated.");}
}
export function applyOwnerImport(s:ControlState,envelope:string,now=Date.now(),expectedDigest=digest,enabled=postingAllowed()){
 assertEnvironment(s);if(s.ownerLegacyMigration?.completedAt)return {status:"completed",summary:s.ownerLegacyMigration.summary};
 if(!enabled)throw Error("External loan recording must be commissioned before migrating opening balances.");
 const bytes=decode(s,envelope,now);if(createHash("sha256").update(bytes).digest("hex")!==expectedDigest)throw Error("Source file does not match the exact authorized migration.");
 const input=JSON.parse(bytes.toString("utf8"));if(input.schema!=="blue-spark-existing-loans-v1"||!Array.isArray(input.rows)||input.rows.length!==7||input.rows.filter((r:LegacyLoanInput)=>r.pendingReview===true).length!==1)throw Error("Only the seven-record authorized migration is allowed.");
 const active=s.branches.filter(b=>b.active&&!b.id.startsWith("bs-test-v1-")),head=active.find(b=>b.code==="HO")||active.find(b=>b.name.trim().toLowerCase()==="head office")||(active.length===1?active[0]:undefined);
 if(!head)throw Error("A unique existing Head Office branch is required for the historical migration.");
 const rows:LegacyLoanInput[]=input.rows.map((r:LegacyLoanInput)=>{const current=s.customers.find(c=>c.phone===normalizePhone(r.phone));return {...r,branchId:current?.branchId||head.id};});
 const p=previewLegacyBatch(s,actor,rows,head.id);if(!p.ready){const failed=p.records.filter(x=>!x.ok).map(x=>x.index+1);throw Error("Source reconciliation blocked for row(s): "+failed.join(", ")+"; no records written.");}
 chart(s);const before=realPortfolioCheck(s),result=importLegacyBatch(s,actor,rows,head.id,{attested:true,phoneAttested:true,postOpening:true,enabled});
 for(const draft of s.legacyDrafts||[]){if(!rows.some(r=>r.reference===draft.row.reference&&r.pendingReview))continue;const r=draft.row;let c=s.customers.find(x=>x.phone===r.phone);if(!c){c={id:randomUUID(),name:r.name,phone:r.phone,alternatePhone:r.alternatePhone,location:r.location,branchId:r.branchId!,createdBy:actor.id,active:true,portalBlocked:true,registeredAt:new Date(now).toISOString()};s.customers.push(c);draft.createdPendingCustomer=true;}draft.customerId=c.id;}
 const after=realPortfolioCheck(s),newLoans=result.filter(r=>!r.pending).length;
 const confirmed=rows.filter(r=>!r.pendingReview),expected=confirmed.reduce((v,r)=>({principal:v.principal+r.principalPesewas,contract:v.contract+r.repaymentPesewas,paid:v.paid+r.payments.reduce((n,p)=>n+p.amountPesewas,0),lien:v.lien+r.lienHeldPesewas,paymentCount:v.paymentCount+r.payments.length}),{principal:0,contract:0,paid:0,lien:0,paymentCount:0});
 if(newLoans!==confirmed.length||result.length!==rows.length||after.legacyLoans-before.legacyLoans!==confirmed.length||after.paymentRecords-before.paymentRecords!==expected.paymentCount||after.totals.principalPesewas-before.totals.principalPesewas!==expected.principal||after.totals.contractPesewas-before.totals.contractPesewas!==expected.contract||after.totals.repaymentsPesewas-before.totals.repaymentsPesewas!==expected.paid||after.totals.contractBalancePesewas-before.totals.contractBalancePesewas!==expected.contract-expected.paid||after.totals.collateralHeldPesewas-before.totals.collateralHeldPesewas!==expected.lien||after.legacyOpeningPending!==before.legacyOpeningPending||Object.values(after.issues).some(n=>n>0))throw Error("Migrated loans did not reconcile exactly; no records written.");
 const summary={imported:newLoans,pending:1,primaryPhoneActivation:rows.filter(r=>!r.pendingReview&&r.phoneAuthorized).length,branch:head.code,sourceDigest:expectedDigest,real:after,portalEnabled:!!s.customerPortal?.enabled,loanRecordingEnabled:enabled};
 const at=new Date(now).toISOString();s.ownerLegacyMigration={completedAt:at,digest:expectedDigest,summary};s.audit.unshift({at,actorId:actor.id,action:"owner_migration.completed",detail:"Owner-authorized migration: reconciled active Business Loans, one pending review, historical payments and opening balance entries only; no new cash movement."});return {status:"completed",summary};
}
