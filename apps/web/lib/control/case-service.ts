import {randomBytes,createHash} from "node:crypto";
import {accountStatementRevision,cases,completeness,validateProfile,identityHash,evidenceScope,loanScope,parseEvidence,revisionOf,currentTerms,defaultTerms,defaultTermsTitle,type Profile,type TermsVersion,type IssuedDocument} from "./case-files";
import type {ControlState,Staff,Permission,Application,Customer} from "./engine";
import type {EvidenceVault} from "./store";
import {servicingScope,openPlan,accountFor} from "./servicing";
import {applicationDocument,customerKycDocument,transactionReceipt,accountStatement} from "./documents";
const requireVault=(vault?:EvidenceVault)=>{if(!vault)throw new Error("Private document storage unavailable.");return vault;};
const audit=(s:ControlState,staff:Staff,action:string,detail:string)=>s.audit.unshift({at:new Date().toISOString(),actorId:staff.id,action,detail});
export async function saveProfile(s:ControlState,staff:Staff,p:Permission[],id:string,input:Record<string,unknown>,vault?:EvidenceVault){
 const storage=requireVault(vault),c=evidenceScope(s,staff,p,id,true),profile=validateProfile(input),data=cases(s),old=data.profiles.find(x=>x.customerId===id),hash=identityHash(profile.ghanaCard);
 if(data.profiles.some(x=>x.customerId!==id&&x.identityHash===hash))throw new Error("This identity already belongs to another customer. Review the existing record.");
 if(old&&(c.portalBindingVerifiedAt||s.applications.some(a=>a.customerId===id&&["submitted","recommended","approved"].includes(a.status)))&&(old.identityHash!==hash||JSON.parse((await storage.get(old.vaultId)).toString()).dateOfBirth!==profile.dateOfBirth))throw new Error("Verified identity or existing loan file prevents changing this ID. Resolve through compliance review.");
 const meta={customerId:id,vaultId:crypto.randomUUID(),identityHash:hash,updatedAt:new Date().toISOString(),updatedBy:staff.id,version:(old?.version||0)+1};
 await storage.put(meta.vaultId,Buffer.from(JSON.stringify(profile)));if(old)Object.assign(old,meta);else data.profiles.push(meta);
 c.privacyConsentAt=meta.updatedAt;audit(s,staff,"customer.profile","Customer "+id+" details version "+meta.version);return meta.version;
}
export async function profileFor(s:ControlState,staff:Staff,p:Permission[],id:string,vault?:EvidenceVault){
 const customer=evidenceScope(s,staff,p,id);const meta=cases(s).profiles.find(x=>x.customerId===id);
 const profile=meta?JSON.parse((await requireVault(vault).get(meta.vaultId)).toString()) as Profile:null;
 return {profile,version:meta?.version||0,...completeness(s,id),portalPhoneConfirmed:!!(customer.portalPhoneConfirmedAt||customer.portalBindingVerifiedAt||customer.portalMigrationAuthorizedAt),location:customer.location,alternatePhone:p.includes("customers.write")?customer.alternatePhone:undefined,phoneFull:p.includes("customers.write")?customer.phone:undefined};
}
export async function attachEvidence(s:ControlState,staff:Staff,p:Permission[],id:string,body:Record<string,unknown>,vault?:EvidenceVault){
 const c=evidenceScope(s,staff,p,id,true);const file=parseEvidence(body.kind,body.mime,body.data);const data=cases(s);
 if(["ghana-card-front","ghana-card-back"].includes(file.kind))throw new Error("Ghana Card copies are not accepted for identity verification. Use the authorized biometric process.");
 if(file.kind==="reconciliation-proof")throw new Error("Upload reconciliation proof from loan accounts.");
 if(data.evidence.filter(f=>f.customerId===id&&!f.applicationId).length>=40)throw new Error("Customer evidence limit reached. Contact compliance for retention review.");
 // Changing identity evidence cannot silently replace evidence used for a verified account.
 if(["portrait","ghana-card-front","ghana-card-back"].includes(file.kind)&&c.portalBindingVerifiedAt)throw new Error("Identity evidence is locked after verification. Contact compliance.");
 const meta={id:crypto.randomUUID(),customerId:id,kind:file.kind,mime:file.mime,size:file.bytes.length,createdAt:new Date().toISOString(),createdBy:staff.id};
 await requireVault(vault).put(meta.id,file.bytes);data.evidence.push(meta);audit(s,staff,"customer.evidence_upload","Customer "+id+" / "+file.kind);return meta;
}
export async function attachServicingEvidence(s:ControlState,staff:Staff,p:Permission[],id:string,body:Record<string,unknown>,vault?:EvidenceVault){
 const a=servicingScope(s,staff,p,id),file=parseEvidence(body.kind,body.mime,body.data),data=cases(s);
 if(a.status!=="approved"&&!accountFor(s,id))throw new Error("Approved loan required.");
 if(file.kind==="reconciliation-proof"){if(!accountFor(s,id)||!p.includes("finance.reconcile")||!p.includes("finance.read"))throw new Error("Finance reconciliation permission required.");}
 else if(file.kind==="transaction-proof"){if(!p.some(k=>["lending.disburse","lending.collect","lending.reverse"].includes(k)))throw new Error("Transaction permission required.");}
 else if(file.kind==="signed-agreement"){if(!p.includes("lending.disburse"))throw new Error("Release permission required.");}
 else throw new Error("This upload is limited to servicing evidence.");
 if(data.evidence.filter(f=>f.applicationId===id).length>=600)throw new Error("Loan evidence storage limit reached. Contact the administrator.");
 const meta={id:crypto.randomUUID(),customerId:a.customerId,applicationId:a.id,kind:file.kind,mime:file.mime,size:file.bytes.length,createdAt:new Date().toISOString(),createdBy:staff.id};
 await requireVault(vault).put(meta.id,file.bytes);data.evidence.push(meta);audit(s,staff,"loan.evidence_upload",id+" / "+file.kind);return meta;
}
export async function readEvidence(s:ControlState,staff:Staff,p:Permission[],id:string,vault?:EvidenceVault){
 const file=cases(s).evidence.find(f=>f.id===id&&!f.archivedAt);if(!file||["ghana-card-front","ghana-card-back"].includes(file.kind))throw new Error("File unavailable for ordinary access. Contact compliance for retention review.");evidenceScope(s,staff,p,file.customerId);if(file.applicationId)servicingScope(s,staff,p,file.applicationId);if(file.kind==="reconciliation-proof"&&!p.includes("finance.read"))throw new Error("Finance access required.");const bytes=await requireVault(vault).get(id);audit(s,staff,"customer.evidence_download","Customer "+file.customerId+" / "+file.kind);return {file,bytes};
}
export function termsView(s:ControlState){return {title:defaultTermsTitle,text:defaultTerms,versions:cases(s).terms};}
export function publishTerms(s:ControlState,staff:Staff,title:unknown,content:unknown,reviewed:unknown){
 if(staff.roleId!=="super"||staff.branchId!==null)throw new Error("Administrator access required.");
 const t=String(title||"").trim(),text=String(content||"").trim();if(t.length<5||t.length>100||text.length<300||text.length>12000||reviewed!==true)throw new Error("Review and confirm complete agreement terms.");
 if(cases(s).terms.length>=100)throw new Error("Terms version limit reached.");
 const term:TermsVersion={version:(currentTerms(s)?.version||0)+1,title:t,text,publishedAt:new Date().toISOString(),publishedBy:staff.id};cases(s).terms.push(term);audit(s,staff,"terms.publish","Agreement version "+term.version);return term;
}
export async function loadProfile(s:ControlState,id:string,vault?:EvidenceVault):Promise<Profile|null>{
 const meta=cases(s).profiles.find(x=>x.customerId===id);return meta?JSON.parse((await requireVault(vault).get(meta.vaultId)).toString()):null;
}
export async function portraitFor(s:ControlState,id:string,vault?:EvidenceVault){const f=cases(s).evidence.filter(f=>f.customerId===id&&f.kind==="portrait"&&!f.archivedAt).at(-1);return f?{mime:f.mime,bytes:await requireVault(vault).get(f.id)}:null;}
export async function issueDocument(s:ControlState,staff:Staff,p:Permission[],id:string,kind:string,vault?:EvidenceVault){
 const a=(["dated-agreement","disclosure"].includes(kind)?servicingScope:loanScope)(s,staff,p,id),storage=requireVault(vault),data=cases(s);
 if(a.legacyImported)throw Error("For historical loans use the current account statement and repayment schedule, not a new agreement.");
 if(!["acknowledgement","schedule","disclosure","agreement","dated-agreement"].includes(kind))throw new Error("Document unavailable.");
 const terms=a.termsVersion?data.terms.find(t=>t.version===a.termsVersion):currentTerms(s);
 if(["disclosure","agreement","dated-agreement"].includes(kind)&&(!a.price?.schedule.length||!terms||!completeness(s,a.customerId).ready))throw new Error("Complete KYC, verified pricing and reviewed terms before generating agreement documents.");
 if(["agreement","dated-agreement"].includes(kind)&&a.status!=="approved")throw new Error("An approved, unreleased file is required for a proposed agreement.");
 const plan=kind==="dated-agreement"?openPlan(s,id):undefined;if(kind==="dated-agreement"&&(!plan||plan.revision!==revisionOf(a)))throw new Error("Prepare a current release plan first.");
 const revision=revisionOf(a),existing=data.issued.find(d=>d.applicationId===id&&d.kind===kind&&d.planId===plan?.id&&d.revision===revision&&d.termsVersion===(["disclosure","agreement","dated-agreement"].includes(kind)?terms?.version:undefined));
 if(existing){const bytes=await storage.get(existing.id);audit(s,staff,"document.download",existing.id);return {issued:existing,bytes};}
 if(data.issued.filter(d=>d.applicationId===id).length>=30)throw new Error("Document revision limit reached.");
 const issued:IssuedDocument={id:"BS-"+randomBytes(8).toString("hex").toUpperCase(),token:randomBytes(24).toString("hex"),applicationId:id,customerId:a.customerId,kind,issuedAt:new Date().toISOString(),issuedBy:staff.id,revision,sha256:"",planId:plan?.id,termsVersion:["disclosure","agreement","dated-agreement"].includes(kind)?terms?.version:undefined};
 const profile=await loadProfile(s,a.customerId,vault),photo=await portraitFor(s,a.customerId,vault);
 const bytes=Buffer.from(await applicationDocument(s,staff,p,id,kind,issued,profile,photo,terms,plan));
 issued.sha256=createHash("sha256").update(bytes).digest("hex");await storage.put(issued.id,bytes);data.issued.push(issued);audit(s,staff,"document.issue",issued.id+" "+kind);return {issued,bytes};
}
export async function kycPdf(s:ControlState,staff:Staff,p:Permission[],id:string,vault?:EvidenceVault){
 const c=evidenceScope(s,staff,p,id),profile=await loadProfile(s,id,vault),photo=await portraitFor(s,id,vault);if(!profile)throw new Error("Complete the customer details first.");const bytes=await customerKycDocument(s,c,profile,photo,completeness(s,id),staff);audit(s,staff,"customer.kyc_pdf","Customer "+id);return Buffer.from(bytes);
}

export const financialDocumentRevision=accountStatementRevision;
export async function issueFinancialDocument(s:ControlState,staff:Staff,p:Permission[],id:string,kind:string,transactionId:string,vault?:EvidenceVault){
 const a=servicingScope(s,staff,p,id);
 return issueOwnedFinancialDocument(s,a,staff.id,kind,transactionId,vault,false);
}
/** Customer self-service only for an authenticated customer's own confirmed account. */
export async function issueCustomerFinancialDocument(s:ControlState,c:Customer,id:string,kind:string,transactionId:string,vault?:EvidenceVault){
 const a=s.applications.find(a=>a.id===id&&a.customerId===c.id&&a.branchId===c.branchId),ac=accountFor(s,id);
 if(!a||!ac||ac.customerId!==c.id||ac.branchId!==c.branchId||!c.active||c.portalBlocked||c.id.startsWith("bs-test-v1-")||id.startsWith("bs-test-v1-")||ac.id.startsWith("bs-test-v1-"))throw new Error("Document unavailable.");
 // Customers may generate only their own posted payment receipt / correction or current statement.
 if(kind==="receipt"){const t=s.servicing?.transactions.find(t=>t.id===transactionId&&t.applicationId===id&&t.status==="posted"&&t.branchId===c.branchId);if(!t||t.id.startsWith("bs-test-v1-")||!(t.kind==="payment"||t.kind==="reversal"&&s.servicing?.transactions.some(o=>o.id===t.reversesId&&o.applicationId===id&&o.kind==="payment")))throw new Error("Document unavailable.");}
 return issueOwnedFinancialDocument(s,a,c.id,kind,transactionId,vault,true);
}
async function issueOwnedFinancialDocument(s:ControlState,a:Application,actorId:string,kind:string,transactionId:string,vault:EvidenceVault|undefined,customer:boolean){
 const id=a.id,storage=requireVault(vault),data=cases(s);if(kind!=="receipt"&&kind!=="statement")throw new Error("Document unavailable.");
 const t=kind==="receipt"?s.servicing?.transactions.find(t=>t.id===transactionId&&t.applicationId===id&&t.status==="posted"):undefined;
 if(kind==="receipt"&&!t)throw new Error("Only confirmed transactions have receipts.");
 const revision=t?t.id:financialDocumentRevision(s,id),existing=data.issued.find(d=>d.applicationId===id&&d.kind===kind&&d.revision===revision);
 if(existing){s.audit.unshift({at:new Date().toISOString(),actorId,action:customer?"portal.document_download":"document.download",detail:existing.id});return {issued:existing,bytes:await storage.get(existing.id)};}
 const issued:IssuedDocument={id:"BS-"+randomBytes(8).toString("hex").toUpperCase(),token:randomBytes(24).toString("hex"),applicationId:id,customerId:a.customerId,kind,issuedAt:new Date().toISOString(),issuedBy:actorId,revision,sha256:"",transactionId:t?.id};
 const bytes=Buffer.from(t?await transactionReceipt(s,t,issued):await accountStatement(s,id,issued));issued.sha256=createHash("sha256").update(bytes).digest("hex");await storage.put(issued.id,bytes);data.issued.push(issued);s.audit.unshift({at:new Date().toISOString(),actorId,action:customer?"portal.document_issue":"document.issue",detail:issued.id+" "+kind});return {issued,bytes};
}

