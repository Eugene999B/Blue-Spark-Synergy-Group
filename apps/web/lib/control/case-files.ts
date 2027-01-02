import {lateInterestDue} from "./late-interest.ts";
import {createCipheriv,createDecipheriv,createHmac,createHash,randomBytes} from "node:crypto";
import type {Application,ControlState,Customer,Staff,Permission} from "./engine";
export const evidenceKinds=["portrait","ghana-card-front","ghana-card-back","income-evidence","bank-statement","address-evidence","guarantor-consent","signed-agreement","transaction-proof","reconciliation-proof","other"] as const;
export type EvidenceKind=typeof evidenceKinds[number];
export type EvidenceMeta={id:string;customerId:string;kind:EvidenceKind;mime:string;size:number;createdAt:string;createdBy:string;applicationId?:string;archivedAt?:string};
export type Profile={dateOfBirth:string;ghanaCard:string;address:string;digitalAddress:string;employment:string;employer:string;occupation:string;monthlyIncomePesewas:number;monthlyDebtPesewas:number;monthlyExpensesPesewas:number;nextOfKinName:string;nextOfKinPhone:string;consent:boolean};
export type ProfileMeta={customerId:string;vaultId:string;identityHash:string;updatedAt:string;updatedBy:string;version:number};
export type TermsVersion={version:number;title:string;text:string;publishedAt:string;publishedBy:string};
export type IssuedDocument={id:string;token:string;applicationId:string;customerId:string;kind:string;issuedAt:string;issuedBy:string;revision:string;sha256:string;termsVersion?:number;planId?:string;transactionId?:string};
export type CaseData={profiles:ProfileMeta[];evidence:EvidenceMeta[];terms:TermsVersion[];issued:IssuedDocument[]};
export const defaultTermsTitle="Blue Spark loan agreement";
export const defaultTerms=`1. Parties and purpose. The lender and borrower are identified in this agreement. Funds may be used for the stated lawful purpose. The proposal is subject to verification, approval and signature; it is not evidence of disbursement.

2. Credit disclosure. The principal, interest method and rate basis, charges, refundable collateral, net proceeds, total repayment and installment schedule are shown in the accompanying agreed terms. No additional undisclosed fees are payable. The borrower receives a copy before signing.

3. Disbursement and repayment. Release is subject to the applicable conditions. Actual due dates are agreed and recorded at release; payments are credited according to the agreed allocation order. Only official payment channels and issued payment receipts are recognized.

4. Late payment and assistance. Any grace period and late charge must be stated in the agreed product terms. The borrower should contact Blue Spark early if repayment difficulties arise. Default, notices, recovery and collateral enforcement must comply with applicable law. No unauthorized charges or coercive recovery are permitted.

5. Early settlement and collateral. The borrower may request a settlement statement. Any rebate, prepayment charge and allocation rule is disclosed in the agreed terms. Refundable security is returned when obligations and lawful conditions are satisfied; it is not interest or income.

6. Identity and evidence. The borrower provides accurate identity, contact, income and existing debt information. Guarantors must give informed consent to their specified liability. Verification and approval are separate; document collection alone does not verify identity.

7. Privacy and complaints. Personal information is handled for defined credit administration, verification and lawful obligations. Customers may request corrections, statements or assistance using official company contact details. Complaints and disputes are considered through the company's complaints process and applicable lawful remedies.

8. Changes and acceptance. Changes to material contract terms require documented agreement and applicable notices; published updates do not rewrite existing signed agreements. Both parties should review all pages, the final dated schedule and disclosures before signing. No blank or incomplete agreement should be signed.`;
export const cases=(s:ControlState):CaseData=>s.caseData??={profiles:[],evidence:[],terms:[],issued:[]};
export const currentTerms=(s:ControlState)=>cases(s).terms.at(-1);
const bounded=(x:unknown,label:string,max:number,required=true)=>{const v=String(x??"").trim().replace(/\s+/g," ");if(v.length>max||required&&v.length<2)throw new Error("Enter "+label+".");return v;};
const minor=(x:unknown,label:string)=>{const n=typeof x==="number"?x:NaN;if(!Number.isSafeInteger(n)||n<0||n>10_000_000_000)throw new Error("Enter valid "+label+".");return n;};
const phone=(x:unknown)=>{let s=String(x??"").replace(/[\s()-]/g,"");if(s.startsWith("0"))s="+233"+s.slice(1);if(!/^\+233[235][0-9]{8}$/.test(s))throw new Error("Enter a valid Ghana mobile number.");return s;};
export function validateProfile(input:Record<string,unknown>,now=new Date()):Profile{
 if(!input||typeof input!=="object"||Array.isArray(input))throw new Error("Provide customer details.");
 const date=String(input.dateOfBirth||""),birth=new Date(date+"T00:00:00Z");if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(birth.getTime())||birth.toISOString().slice(0,10)!==date)throw new Error("Enter a valid date of birth.");
 const cutoff=new Date(now);cutoff.setUTCFullYear(cutoff.getUTCFullYear()-18);if(birth>cutoff||birth.getUTCFullYear()<1900)throw new Error("Borrower must be an adult.");
 const ghanaCard=String(input.ghanaCard||"").trim().toUpperCase();if(!/^GHA-\d{9}-\d$/.test(ghanaCard))throw new Error("Enter Ghana Card number in GHA-000000000-0 format.");
 if(input.consent!==true)throw new Error("Record the customer's informed consent before saving.");
 const employment=String(input.employment||"");if(!["employed","self-employed","business","retired","other","unemployed"].includes(employment))throw new Error("Choose employment status.");
 const nextOfKinName=bounded(input.nextOfKinName,"next of kin name",100,false),nextOfKinPhone=String(input.nextOfKinPhone||"").trim();if(!!nextOfKinName!==!!nextOfKinPhone)throw new Error("Provide both next of kin name and phone, or leave both blank.");
 return {dateOfBirth:date,ghanaCard,address:bounded(input.address,"residential address",220),digitalAddress:bounded(input.digitalAddress,"digital address",40,false),employment,employer:bounded(input.employer,"employer or business",120,false),occupation:bounded(input.occupation,"occupation or income source",100),monthlyIncomePesewas:minor(input.monthlyIncomePesewas,"monthly income"),monthlyDebtPesewas:minor(input.monthlyDebtPesewas,"monthly debt"),monthlyExpensesPesewas:minor(input.monthlyExpensesPesewas,"monthly expenses"),nextOfKinName,nextOfKinPhone:nextOfKinPhone?phone(nextOfKinPhone):"",consent:true};
}
export function evidenceScope(s:ControlState,staff:Staff,permissions:readonly Permission[],customerId:string,write=false):Customer{
 const allowed=write?permissions.includes("customers.write"):permissions.some(p=>["customers.write","lending.originate","lending.branch_review","lending.head_office"].includes(p));
 const c=s.customers.find(c=>c.id===customerId&&(c.branchId===staff.branchId||staff.branchId===null&&permissions.includes("scope.all")));
 if(!allowed||!c)throw new Error("Customer record unavailable.");if(write&&!c.active)throw new Error("Customer is inactive.");return c;
}
export function loanScope(s:ControlState,staff:Staff,p:readonly Permission[],id:string):Application{
 if(!p.some(x=>["lending.originate","lending.branch_review","lending.head_office"].includes(x)))throw new Error("Loan file access required.");
 const a=s.applications.find(a=>a.id===id&&(staff.branchId===a.branchId||staff.branchId===null&&p.includes("scope.all"))&&(!p.includes("lending.originate")||p.includes("lending.branch_review")||p.includes("lending.head_office")||a.originatedBy===staff.id));if(!a)throw new Error("Loan file unavailable.");return a;
}
const key=()=>{const master=Buffer.from(process.env.BLUE_SPARK_CONTROL_KEY||"","base64");if(master.length!==32)throw new Error("Private evidence key unavailable.");return createHmac("sha256",master).update("blue-spark/evidence-v1").digest();};
export function encryptFile(id:string,bytes:Buffer){const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key(),iv);cipher.setAAD(Buffer.from(id));return Buffer.concat([iv,cipher.update(bytes),cipher.final(),cipher.getAuthTag()]);}
export function decryptFile(id:string,encrypted:Buffer){const decipher=createDecipheriv("aes-256-gcm",key(),encrypted.subarray(0,12));decipher.setAAD(Buffer.from(id));decipher.setAuthTag(encrypted.subarray(-16));return Buffer.concat([decipher.update(encrypted.subarray(12,-16)),decipher.final()]);}
export function identityHash(id:string){return createHmac("sha256",key()).update("identity:"+id).digest("hex");}
export function parseEvidence(kind:unknown,mime:unknown,encoded:unknown){
 if(!evidenceKinds.includes(kind as EvidenceKind)||typeof encoded!=="string"||encoded.length>2_800_000||!/^([A-Za-z0-9+/]+={0,2})$/.test(encoded))throw new Error("Choose a supported file up to 2 MB.");
 const b=Buffer.from(encoded,"base64");if(!b.length||b.length>2*1024*1024||b.toString("base64")!==encoded)throw new Error("Choose a valid file up to 2 MB.");
 const jpg=b.length>10&&b[0]===255&&b[1]===216&&b[2]===255&&b[b.length-2]===255&&b[b.length-1]===217,png=b.length>24&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),pdf=b.subarray(0,5).toString()==="%PDF-"&&b.subarray(-1024).includes(Buffer.from("%%EOF"));
 if(!(mime==="image/jpeg"&&jpg||mime==="image/png"&&png||mime==="application/pdf"&&pdf)||kind==="portrait"&&mime==="application/pdf")throw new Error("File content does not match a supported JPEG, PNG or PDF.");
 if(jpg||png){
  let width=0,height=0;
  if(png&&b.subarray(12,16).toString()==="IHDR"){width=b.readUInt32BE(16);height=b.readUInt32BE(20);}
  if(jpg){let i=2;while(i+8<b.length&&b[i]===255){while(b[i]===255)i++;const marker=b[i++];if(marker===218||marker===217)break;if(marker>=208&&marker<=215||marker===1)continue;if(i+2>b.length)break;const length=b.readUInt16BE(i);if(length<2||i+length>b.length)break;if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)&&length>=8){height=b.readUInt16BE(i+3);width=b.readUInt16BE(i+5);break;}i+=length;}}
  if(!width||!height||width>4000||height>4000||width*height>12_000_000)throw new Error("Image dimensions must be within 4,000 pixels and 12 megapixels.");
 }return {bytes:b,kind:kind as EvidenceKind,mime:String(mime)};
}
export function completeness(s:ControlState,id:string){
 const data=cases(s),files=data.evidence.filter(f=>f.customerId===id&&!f.archivedAt&&!f.applicationId&&!["reconciliation-proof","ghana-card-front","ghana-card-back"].includes(f.kind)),p=data.profiles.find(p=>p.customerId===id),has=(kind:EvidenceKind)=>files.some(f=>f.kind===kind);
 const required=[{label:"Customer details and consent",ready:!!p},{label:"Passport-style portrait",ready:has("portrait")},{label:"Income evidence",ready:has("income-evidence")||has("bank-statement")}];
 return {ready:required.every(r=>r.ready),required,files};
}
export function assertCaseReady(s:ControlState,id:string){if(!completeness(s,id).ready)throw new Error("Complete the customer KYC file and required documents before submitting.");if(!currentTerms(s))throw new Error("Publish reviewed agreement terms in Settings before submitting.");}
export const revisionOf=(a:Application)=>createHash("sha256").update(JSON.stringify({customerId:a.customerId,productId:a.productId,principal:a.principalPesewas,term:a.termMonths,status:a.status,updatedAt:a.updatedAt||null,price:a.price||null,policy:a.policy||null,termsVersion:a.termsVersion||null})).digest("hex");
export function accountStatementRevision(s:ControlState,id:string){
 const account=s.servicing?.accounts.find(ac=>ac.applicationId===id);if(!account)throw new Error("Loan account unavailable.");
 return createHash("sha256").update(JSON.stringify({account,transactions:s.servicing!.transactions.filter(t=>t.applicationId===id&&t.status==="posted").map(t=>t.id),...(account.lateInterest?{lateInterestDue:lateInterestDue(account)}:{})})).digest("hex");
}
export function safeVerification(s:ControlState,token:string){
 if(!/^[a-f0-9]{48}$/.test(token))return null;const d=cases(s).issued.find(d=>d.token===token);if(!d)return null;const a=s.applications.find(a=>a.id===d.applicationId);
 const receipt=d.kind==="receipt"?s.servicing?.transactions.find(t=>t.id===d.transactionId&&t.status==="posted"&&t.applicationId===d.applicationId):undefined;
 const confirmed=!!receipt;
 const plan=d.planId?s.servicing?.plans.find(p=>p.id===d.planId&&p.status!=="cancelled"):undefined;
 const account=s.servicing?.accounts.find(ac=>ac.applicationId===d.applicationId);
 const statementCurrent=d.kind==="statement"&&account&&accountStatementRevision(s,d.applicationId)===d.revision;
 const current=d.kind==="receipt"?confirmed:d.kind==="statement"?statementCurrent:a&&revisionOf(a)===d.revision&&(!d.planId||!!plan);
 return {id:d.id,kind:d.kind,issuedAt:d.issuedAt,sha256:d.sha256,termsVersion:d.termsVersion,status:receipt?.reversedByTransactionId?"Reversed transaction - check with Blue Spark":current?"Current record":"Earlier revision - check with Blue Spark"};
}

