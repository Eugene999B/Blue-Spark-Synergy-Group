import {authorizationDetail,OWNER_MIGRATION_ACTOR,blankProduct,divHalfEven,isSuperAdministrator,normalizePhone,percentMillionths,type Application,type ControlState,type Customer,type Staff} from "./engine.ts";
import {allocatePayment,accountFor,postingAllowed,type Due,type LoanAccount,type Mapping,type Transaction} from "./servicing.ts";
import type {JournalLine,JournalDraft} from "./journal.ts";
import {accountMetrics} from "./loan-metrics.ts";
import type {ReportPacket,Column} from "./export-model.ts";

export type LegacyPayment={date:string;amountPesewas:number;sourceRow?:string};
export type LegacyLoanInput={reference:string;name:string;phone:string;alternatePhone?:string;location:string;branchId?:string;issuedOn:string;termMonths:number;frequency:"WEEKLY"|"MONTHLY";firstDueDate:string;instalments:number;lastDueDate:string;principalPesewas:number;repaymentPesewas:number;regularInstalmentPesewas:number;sourceRate:string;lienPercent:string;lienHeldPesewas:number;netReceivedPesewas:number|null;processingFeePesewas?:number|null;priorLoanCreditPesewas?:number|null;lienExempt?:boolean;payments:LegacyPayment[];guarantorName?:string;guarantorPhone?:string;reviewNotes?:string;phoneAuthorized?:boolean;pendingReview?:boolean};
export type LegacyDraft={row:LegacyLoanInput;stagedAt:string;stagedBy:string;customerId?:string;createdPendingCustomer?:boolean;confirmedBalance?:import("./legacy-balance").ConfirmedLegacyBalance};
export type LegacyAccountMeta={reference:string;importedAt:string;importedBy:string;sourceRate:string;lienPercent:string;netReceivedKnown:boolean;processingFeePesewas?:number|null;priorLoanCreditPesewas?:number|null;lienExempt?:boolean;openingPostedAt?:string;openingJournalId?:string;reviewNotes?:string;guarantorName?:string;guarantorPhone?:string;firstDueDate:string;lastDueDate:string;regularInstalmentPesewas:number};
const today=()=>new Date().toISOString().slice(0,10);
const requireAdmin=(a:Staff)=>{if(!isSuperAdministrator(a))throw Error("Super Administrator access required.");};
function str(x:unknown,max:number,label:string,min=1){const v=typeof x==="string"?x.trim().replace(/\s+/g," "):"";if(v.length<min||v.length>max||/[\u0000-\u001f]/.test(v))throw Error("Enter valid "+label+".");return v;}
function amount(x:unknown,label:string,positive=false){if(!Number.isSafeInteger(x)||Number(x)<(positive?1:0)||Number(x)>10_000_000_000)throw Error("Enter valid "+label+" in whole pesewas.");return Number(x);}
function date(x:unknown,label:string){const d=String(x);if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)throw Error("Enter valid "+label+".");return d;}
function offset(first:string,i:number,weekly:boolean){const d=new Date(first+"T00:00:00Z");if(weekly)d.setUTCDate(d.getUTCDate()+7*i);else{const original=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+i);d.setUTCDate(Math.min(original,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));}return d.toISOString().slice(0,10);}
function count(x:unknown,min:number,max:number,label:string){if(!Number.isInteger(x)||Number(x)<min||Number(x)>max)throw Error("Enter valid "+label+".");return Number(x);}
export function legacySchedule(r:LegacyLoanInput):Due[]{
 const last=offset(r.firstDueDate,r.instalments-1,r.frequency==="WEEKLY");if(last!==r.lastDueDate)throw Error("Last repayment date does not match the selected schedule ("+last+").");
 const regular=r.regularInstalmentPesewas,final=r.repaymentPesewas-regular*(r.instalments-1);
 if(final<=0||Math.abs(final-regular)>Math.max(10,Math.ceil(regular/100)))throw Error("Instalment amount and count do not reconcile with total repayment; review the source schedule.");
 let total=0,priorPrincipal=0;
 return Array.from({length:r.instalments},(_,i)=>{const payment=i===r.instalments-1?final:regular;total+=payment;const cumulative=Number(divHalfEven(BigInt(total)*BigInt(r.principalPesewas),BigInt(r.repaymentPesewas)));const principal=cumulative-priorPrincipal;priorPrincipal=cumulative;return {number:i+1,date:offset(r.firstDueDate,i,r.frequency==="WEEKLY"),principalPesewas:principal,interestPesewas:payment-principal,paymentPesewas:payment,principalPaid:0,interestPaid:0};});
}
export function parseLegacyLoan(raw:LegacyLoanInput,now=today(),pending=false):LegacyLoanInput{
 if(!raw||typeof raw!=="object")throw Error("Enter an existing loan record.");
 const reference=str(raw.reference,70,"migration reference",4).toUpperCase();if(!/^[A-Z0-9][A-Z0-9._/-]*$/.test(reference)||reference.startsWith("BS-TEST"))throw Error("Use a unique migration reference.");
 const phone=normalizePhone(str(raw.phone,30,"primary phone")),alternatePhone=raw.alternatePhone?normalizePhone(str(raw.alternatePhone,30,"alternate phone")):undefined;
 if(alternatePhone===phone)throw Error("Alternate phone duplicates primary phone.");
 const issuedOn=date(raw.issuedOn,"original issue date"),firstDueDate=date(raw.firstDueDate,"first due date"),lastDueDate=date(raw.lastDueDate,"last due date");
 if(!pending&&(issuedOn>now||firstDueDate<issuedOn||lastDueDate<firstDueDate))throw Error("Original issue and repayment dates conflict.");
 const principalPesewas=amount(raw.principalPesewas,"principal",true),repaymentPesewas=amount(raw.repaymentPesewas,"contract total",true),lienHeldPesewas=amount(raw.lienHeldPesewas,"confirmed lien held");
 if(repaymentPesewas<principalPesewas||lienHeldPesewas>principalPesewas)throw Error("Contract total or held lien is invalid.");
 const netReceivedPesewas=raw.netReceivedPesewas==null?null:amount(raw.netReceivedPesewas,"net proceeds",true),processingFeePesewas=raw.processingFeePesewas==null?null:amount(raw.processingFeePesewas,"processing fee"),priorLoanCreditPesewas=raw.priorLoanCreditPesewas==null?null:amount(raw.priorLoanCreditPesewas,"prior-loan credit");
 if(processingFeePesewas!==null&&processingFeePesewas+lienHeldPesewas>principalPesewas)throw Error("Collateral and processing fee exceed principal.");if(raw.lienExempt===true&&lienHeldPesewas!==0)throw Error("A collateral-exempt loan cannot have a held lien.");
 if(netReceivedPesewas!==null&&netReceivedPesewas>principalPesewas+(priorLoanCreditPesewas||0))throw Error("Net proceeds exceed principal plus confirmed prior-loan credit.");
 if(netReceivedPesewas!==null&&processingFeePesewas!==null&&priorLoanCreditPesewas!==null&&netReceivedPesewas!==principalPesewas-lienHeldPesewas-processingFeePesewas+priorLoanCreditPesewas)throw Error("Net proceeds do not reconcile with principal, held lien, fee and prior-loan credit.");
 if(!["WEEKLY","MONTHLY"].includes(raw.frequency))throw Error("Choose weekly or monthly historical schedule.");
 const lienPercent=str(raw.lienPercent,10,"recorded lien rate");percentMillionths(lienPercent);
 if(!Array.isArray(raw.payments)||raw.payments.length>250)throw Error("Enter up to 250 historical payments.");
 let paid=0;
 const payments=raw.payments.map((p,i)=>{const d=date(p.date,"payment "+(i+1)+" date"),n=amount(p.amountPesewas,"payment amount",true);if(!pending&&(d<issuedOn||d>now))throw Error("Payment "+(i+1)+" falls outside the issue date and today.");paid+=n;return {date:d,amountPesewas:n,sourceRow:p.sourceRow?str(p.sourceRow,45,"source row"):undefined};}).sort((a,b)=>a.date.localeCompare(b.date));
 if(paid>repaymentPesewas)throw Error("Historical payments exceed the agreed total.");
 const row:LegacyLoanInput={reference,name:str(raw.name,80,"customer name",3),phone,alternatePhone,location:str(raw.location,120,"location",2),branchId:raw.branchId?str(raw.branchId,100,"branch"):undefined,issuedOn,termMonths:count(raw.termMonths,1,120,"original term"),frequency:raw.frequency,firstDueDate,lastDueDate,instalments:count(raw.instalments,1,480,"instalment count"),principalPesewas,repaymentPesewas,regularInstalmentPesewas:amount(raw.regularInstalmentPesewas,"scheduled instalment",true),sourceRate:str(raw.sourceRate,80,"recorded interest rate"),lienPercent,lienHeldPesewas,netReceivedPesewas,processingFeePesewas,priorLoanCreditPesewas,lienExempt:raw.lienExempt===true,payments,guarantorName:raw.guarantorName?str(raw.guarantorName,80,"guarantor name",3):undefined,guarantorPhone:raw.guarantorPhone?normalizePhone(raw.guarantorPhone):undefined,reviewNotes:raw.reviewNotes?str(raw.reviewNotes,600,"source notes"):undefined,phoneAuthorized:raw.phoneAuthorized===true,pendingReview:pending};
 if(!pending)legacySchedule(row);return row;
}
function validMapping(s:ControlState):Mapping{
 const m=s.servicing?.mapping,types={cash:"ASSET",principal:"ASSET",interest:"INCOME",fee:"INCOME",collateral:"LIABILITY"} as const;
 if(!m||new Set(Object.values(m)).size!==5||Object.entries(types).some(([key,type])=>!s.ledgerAccounts?.some(a=>a.id===m[key as keyof Mapping]&&a.type===type&&a.active&&!a.id.startsWith("bs-test-v1-"))))throw Error("Configure the five real loan accounting accounts before posting migration opening balances.");
 return {...m};
}
const emptyMapping:Mapping={cash:"",principal:"",interest:"",fee:"",collateral:""};
function validateBranch(s:ControlState,id:string){if(!s.branches.some(b=>b.id===id&&b.active&&!b.id.startsWith("bs-test-v1-")))throw Error("Choose a real active servicing branch.");return id;}
function checkDuplicate(s:ControlState,r:LegacyLoanInput,branch:string){
 if(s.servicing?.accounts.some(a=>a.legacy?.reference===r.reference))throw Error("Migration reference already imported.");
 const current=s.legacyDrafts?.find(x=>x.row.reference===r.reference);if(current&&(current.row.phone!==r.phone||current.row.name.toLowerCase()!==r.name.toLowerCase()||current.row.branchId!==branch))throw Error("Staged reference belongs to a different customer or branch.");
 if(s.legacyDrafts?.some(x=>x.row.reference!==r.reference&&[x.row.phone,x.row.alternatePhone].some(phone=>phone&&(phone===r.phone||phone===r.alternatePhone))))throw Error("Phone is reserved by another pending migration record.");
 const same=s.customers.filter(c=>c.phone===r.phone||c.alternatePhone===r.phone||!!r.alternatePhone&&(c.phone===r.alternatePhone||c.alternatePhone===r.alternatePhone));
 if(same.length&&(same.length!==1||!same[0].active||same[0].phone!==r.phone||same[0].name.trim().toLowerCase()!==r.name.toLowerCase()||same[0].branchId!==branch))throw Error("Phone matches an existing or different customer; reconcile the account before import.");
 if(same[0]&&s.applications.some(a=>a.customerId===same[0].id&&a.principalPesewas===r.principalPesewas&&accountFor(s,a.id)?.releaseDate===r.issuedOn))throw Error("A matching existing loan is already recorded.");
 return same[0];
}
function prepared(r:LegacyLoanInput){
 const dues=legacySchedule(r),blank={dues} as LoanAccount;
 const payments=r.payments.map(p=>{const allocation=allocatePayment(blank,p.amountPesewas,true,p.date);blank.dues=allocation.dues;return {...p,principal:allocation.principal,interest:allocation.interest,balance:blank.dues.reduce((n,d)=>n+d.paymentPesewas-d.principalPaid-d.interestPaid,0)};});
 return {dues:blank.dues,payments,paid:payments.reduce((n,p)=>n+p.amountPesewas,0),principal:blank.dues.reduce((n,d)=>n+d.principalPesewas-d.principalPaid,0)};
}
export function previewLegacyBatch(s:ControlState,actor:Staff,raw:unknown,branchId:string){
 requireAdmin(actor);if(!Array.isArray(raw)||!raw.length||raw.length>30)throw Error("Provide 1–30 existing loans.");
 const branch=branchId?validateBranch(s,branchId):"";
 const refs=new Set<string>(),phones=new Set<string>();
 const records=raw.map((row,index)=>{try{
 const pending=row?.pendingReview===true,r=parseLegacyLoan(row,today(),pending),branchFor=validateBranch(s,r.branchId||branch),existing=checkDuplicate(s,r,branchFor);
 if(refs.has(r.reference)||[r.phone,r.alternatePhone].some(v=>v&&phones.has(v)))throw Error("Duplicate reference or phone within this batch.");
 refs.add(r.reference);phones.add(r.phone);if(r.alternatePhone)phones.add(r.alternatePhone);
 const confirmed=s.legacyDrafts?.find(d=>d.row.reference===r.reference)?.confirmedBalance;
 if(confirmed&&(r.repaymentPesewas!==confirmed.totalRepaymentPesewas||r.payments.reduce((n,p)=>n+p.amountPesewas,0)>confirmed.paidPesewas||!pending&&r.payments.reduce((n,p)=>n+p.amountPesewas,0)!==confirmed.paidPesewas))throw Error("Preserve the auditor-confirmed contract total and reconcile all confirmed payments before finalizing.");
 if(pending&&!r.reviewNotes)throw Error("Enter why the historical record needs auditor review.");
 if(pending)return {index,name:r.name,reference:r.reference,ok:true as const,pending:true as const,branchId:branchFor,existingCustomer:!!existing,principal:0,total:0,paid:0,balance:0,lien:0,principalOutstanding:0,first:r.firstDueDate,last:r.lastDueDate,instalments:r.instalments,phoneAuthorized:false,netKnown:false};
 const p=prepared(r);return {index,name:r.name,reference:r.reference,ok:true as const,pending:false as const,branchId:branchFor,existingCustomer:!!existing,principal:r.principalPesewas,total:r.repaymentPesewas,paid:p.paid,balance:r.repaymentPesewas-p.paid,lien:r.lienHeldPesewas,principalOutstanding:p.principal,first:r.firstDueDate,last:r.lastDueDate,instalments:r.instalments,phoneAuthorized:!!r.phoneAuthorized,netKnown:r.netReceivedPesewas!==null};
 }catch(e){return {index,name:typeof row?.name==="string"?row.name.slice(0,80):"Record "+(index+1),reference:typeof row?.reference==="string"?row.reference.slice(0,70):"",ok:false as const,error:e instanceof Error?e.message:"Invalid source record"};}});
 return {records,ready:records.every(r=>r.ok),mappingReady:(()=>{try{validMapping(s);return true;}catch{return false;}})(),recordingEnabled:postingAllowed()};
}
export function postLegacyOpening(s:ControlState,staff:Staff,ac:LoanAccount,enabled:boolean,now=today()){
 requireAdmin(staff);if(!enabled)throw Error("Loan recording is not commissioned.");if(!ac.legacy||ac.legacy.openingPostedAt)throw Error("Migration opening balance already posted or unavailable.");
 if(s.servicing?.transactions.some(t=>t.applicationId===ac.applicationId&&t.source!=="legacy_import"))throw Error("Resolve non-migration transactions before posting opening balances.");
 const m=validMapping(s),principal=ac.dues.reduce((n,d)=>n+d.principalPesewas-d.principalPaid,0),lien=ac.collateralHeldPesewas-ac.collateralReturnedPesewas;
 let clearing=s.ledgerAccounts?.find(a=>a.code==="3998"&&a.name==="Legacy loan migration clearing"&&a.type==="EQUITY"&&a.active);
 if(!clearing){if(s.ledgerAccounts?.some(a=>a.code==="3998"))throw Error("Account code 3998 already exists; configure migration clearing before posting.");clearing={id:crypto.randomUUID(),code:"3998",name:"Legacy loan migration clearing",type:"EQUITY",active:true};(s.ledgerAccounts??=[]).push(clearing);}
 const delta=principal-lien,lines:JournalLine[]=[{accountId:m.principal,debitPesewas:principal,creditPesewas:0},{accountId:m.collateral,debitPesewas:0,creditPesewas:lien},{accountId:clearing.id,debitPesewas:Math.max(0,-delta),creditPesewas:Math.max(0,delta)}].filter(l=>l.debitPesewas||l.creditPesewas);
 const at=new Date().toISOString();if(lines.length){const j:JournalDraft={id:crypto.randomUUID(),branchId:ac.branchId,date:now,reference:"MIG-"+ac.id.slice(-12).toUpperCase(),description:"Legacy loan opening balance — migration clearing (not cash)",lines,status:"posted",createdBy:staff.id,createdAt:at,decidedBy:staff.id,decidedAt:at,postedBy:staff.id,postedAt:at,sourceReference:"MIGRATION-"+ac.id,migrationOpening:true};(s.journalDrafts??=[]).push(j);ac.legacy.openingJournalId=j.id;s.audit.unshift({at,actorId:staff.id,action:"legacy.opening_post",detail:authorizationDetail(staff,j.id,ac.id)});}
 ac.mapping=m;ac.legacy.openingPostedAt=at;
}
export function importLegacyBatch(s:ControlState,staff:Staff,raw:unknown,branchId:string,options:{attested:boolean;postOpening:boolean;phoneAttested:boolean;enabled:boolean}){
 requireAdmin(staff);if(!options.attested)throw Error("Confirm source records and contractual amounts before import.");
 const view=previewLegacyBatch(s,staff,raw,branchId);if(!view.ready)throw Error("Resolve all source validation errors before import.");
 if(options.postOpening){if(!options.enabled)throw Error("Loan recording is not commissioned.");validMapping(s);}
 const rows=(raw as LegacyLoanInput[]).map(r=>parseLegacyLoan(r,today(),r.pendingReview===true)),at=new Date().toISOString();
 if(rows.some(r=>r.phoneAuthorized&&!r.pendingReview)&&!options.phoneAttested)throw Error("Confirm primary phone ownership and authorization before enabling activation.");
 const d=s.servicing??={plans:[],accounts:[],transactions:[]};
 const result=[];
 for(const r of rows){
 const branch=validateBranch(s,r.branchId||branchId),existing=checkDuplicate(s,r,branch);
 if(r.pendingReview){const drafts=s.legacyDrafts??=[];const prior=drafts.findIndex(x=>x.row.reference===r.reference);const draft:LegacyDraft={...(prior>=0?drafts[prior]:{}),row:{...r,branchId:branch,phoneAuthorized:false},stagedAt:at,stagedBy:staff.id};if(prior<0)drafts.push(draft);else drafts[prior]=draft;s.audit.unshift({at,actorId:staff.id,action:"legacy.review_stage",detail:authorizationDetail(staff,r.reference)});result.push({reference:r.reference,pending:true as const});continue;}
 let c:Customer=existing||{id:crypto.randomUUID(),name:r.name,phone:r.phone,branchId:branch,createdBy:staff.id,active:true,registeredAt:at};
 if(!existing)s.customers.push(c);
 const staged=s.legacyDrafts?.find(x=>x.row.reference===r.reference);
 c.location=r.location;if(r.alternatePhone)c.alternatePhone=r.alternatePhone;
 if(r.phoneAuthorized&&staged?.createdPendingCustomer&&staged.customerId===c.id)c.portalBlocked=false;
 if(r.phoneAuthorized){if(!options.phoneAttested)throw Error("Confirm primary phone ownership and authorization before enabling activation.");c.portalMigrationAuthorizedAt=at;c.portalPhoneConfirmedBy=staff.id;s.audit.unshift({at,actorId:staff.id,action:"legacy.phone_authorized",detail:authorizationDetail(staff,c.id)});}
 const input=prepared(r),appId=crypto.randomUUID(),loanId="LN-"+crypto.randomUUID(),interest=r.repaymentPesewas-r.principalPesewas;
 const rate=String(Number((interest/r.principalPesewas*100).toFixed(4))).slice(0,12);
 const contract=legacySchedule(r);let balance=r.principalPesewas;const schedule=contract.map(d=>({number:d.number,principalPesewas:d.principalPesewas,interestPesewas:d.interestPesewas,paymentPesewas:d.paymentPesewas,principalBalancePesewas:balance-=d.principalPesewas}));
 const policy={...blankProduct("BUSINESS"),id:"loan-type-business",code:"BUSINESS",name:"Business Loan",method:"FLAT" as const,frequency:r.frequency,annualRatePercent:rate,rateBasis:"FOR_THE_TERM" as const,lateAnnualRatePercent:"0",lateMode:"NONE" as const,lateIntervalDays:0,allowPartial:true,collateralFixedPesewas:r.lienHeldPesewas,collateralBps:0};
 const max=Math.max(...contract.map(x=>x.paymentPesewas)),meta:LegacyAccountMeta={reference:r.reference,importedAt:at,importedBy:staff.id,sourceRate:r.sourceRate,lienPercent:r.lienPercent,netReceivedKnown:r.netReceivedPesewas!==null,processingFeePesewas:r.processingFeePesewas,priorLoanCreditPesewas:r.priorLoanCreditPesewas,lienExempt:r.lienExempt,reviewNotes:r.reviewNotes,guarantorName:r.guarantorName,guarantorPhone:r.guarantorPhone,firstDueDate:r.firstDueDate,lastDueDate:r.lastDueDate,regularInstalmentPesewas:r.regularInstalmentPesewas};
 const a:Application={id:appId,customerId:c.id,productId:"loan-type-business",branchId:branch,principalPesewas:r.principalPesewas,termMonths:r.termMonths,purpose:"Existing business loan — historical contract",guarantors:r.guarantorName?1:0,monthlyIncomePesewas:0,status:"approved",originatedBy:staff.id,reviewedBy:staff.id,decidedBy:staff.id,feePesewas:r.processingFeePesewas??0,interestPesewas:interest,repaymentPesewas:r.repaymentPesewas,createdAt:r.issuedOn+"T00:00:00.000Z",updatedAt:at,policy,price:{processingFeePesewas:r.processingFeePesewas??0,collateralPesewas:r.lienHeldPesewas,riskPremiumPesewas:0,interestPesewas:interest,repaymentPesewas:r.repaymentPesewas,instalments:r.instalments,instalmentPesewas:max,netBeforeOldLoanPesewas:r.netReceivedPesewas===null?0:r.netReceivedPesewas-(r.priorLoanCreditPesewas??0),totalCostPesewas:interest+(r.processingFeePesewas??0),effectiveAnnualRatePercent:null,schedule,monthlyCommitmentPesewas:max*(r.frequency==="WEEKLY"?4:1),eligible:true,reasons:[],approvalChain:[staff.id===OWNER_MIGRATION_ACTOR?"Historical record · owner-authorized migration":"Historical record · imported by Super Administrator"]},legacyImported:true,legacyFinancial:{actualNetReceivedPesewas:r.netReceivedPesewas,processingFeePesewas:r.processingFeePesewas??null,priorLoanCreditPesewas:r.priorLoanCreditPesewas??null,sourceRate:r.sourceRate,lienExempt:!!r.lienExempt}};
 const ac:LoanAccount={id:loanId,applicationId:appId,customerId:c.id,branchId:branch,releaseDate:r.issuedOn,receivedPesewas:r.netReceivedPesewas??0,principalPesewas:r.principalPesewas,totalRepaymentPesewas:r.repaymentPesewas,collateralHeldPesewas:r.lienHeldPesewas,collateralReturnedPesewas:0,mapping:emptyMapping,dues:input.dues,releasedBy:staff.id,releaseTransactionId:"",legacy:meta};
 s.applications.push(a);d.accounts.push(ac);
 for(const [i,p] of input.payments.entries()){const tx:Transaction={id:crypto.randomUUID(),applicationId:appId,branchId:branch,kind:"payment",source:"legacy_import",amountPesewas:p.amountPesewas,date:p.date,method:"legacy",reference:r.reference+"-PAY-"+(i+1),evidenceId:"",createdBy:staff.id,createdAt:at,status:"posted",reviewedBy:staff.id,reviewedAt:at,principalPesewas:p.principal,interestPesewas:p.interest,lateInterestPesewas:0,balanceAfterPesewas:p.balance};d.transactions.push(tx);}
 if(options.postOpening)postLegacyOpening(s,staff,ac,options.enabled);
 s.audit.unshift({at,actorId:staff.id,action:"legacy.loan_import",detail:authorizationDetail(staff,appId,r.reference)});
 s.legacyDrafts=s.legacyDrafts?.filter(x=>x.row.reference!==r.reference);
 result.push({reference:r.reference,pending:false as const,loanId,applicationId:appId,customerId:c.id,balance:r.repaymentPesewas-input.paid});
 }
 return result;
}
export function legacyView(s:ControlState,staff:Staff){
 requireAdmin(staff);
 return {drafts:s.legacyDrafts||[],branches:s.branches.filter(b=>b.active&&!b.id.startsWith("bs-test-v1-")),records:(s.servicing?.accounts||[]).filter(a=>a.legacy).map(a=>({id:a.id,applicationId:a.applicationId,reference:a.legacy!.reference,name:s.customers.find(c=>c.id===a.customerId)?.name||"Customer",balance:accountMetrics(a).totalDue,openingPosted:!!a.legacy!.openingPostedAt,importedAt:a.legacy!.importedAt})),mappingReady:(()=>{try{validMapping(s);return true;}catch{return false;}})(),recordingEnabled:postingAllowed()};
}
export function loanScheduleReport(s:ControlState,a:LoanAccount):ReportPacket{
 const c=s.customers.find(c=>c.id===a.customerId),app=s.applications.find(f=>f.id===a.applicationId),m=accountMetrics(a),paid=a.totalRepaymentPesewas-m.balance;
 const allocatedDates=new Map<number,string[]>();let remainder=a.dues.map(d=>d.paymentPesewas);for(const tx of (s.servicing?.transactions||[]).filter(t=>t.applicationId===a.applicationId&&t.kind==="payment"&&t.status==="posted"&&!t.reversedByTransactionId)){let value=(tx.principalPesewas??0)+(tx.interestPesewas??0);for(let i=0;i<remainder.length&&value>0;i++){const used=Math.min(value,remainder[i]);if(used>0){const dates=allocatedDates.get(i+1)||[];if(!dates.includes(tx.date))dates.push(tx.date);allocatedDates.set(i+1,dates);remainder[i]-=used;value-=used;}}}
 const columns:Column[]=[{id:"number",label:"Instalment",type:"count"},{id:"date",label:"Due date",type:"date"},{id:"principal",label:"Principal",type:"money"},{id:"interest",label:"Interest",type:"money"},{id:"due",label:"Scheduled payment",type:"money"},{id:"paid",label:"Paid",type:"money"},{id:"paymentDates",label:"Actual payment date(s)",type:"text",wide:true},{id:"remaining",label:"Remaining",type:"money"},{id:"status",label:"Status",type:"text"}];
 const rows=a.dues.map(d=>[d.number,d.date,d.principalPesewas,d.interestPesewas,d.paymentPesewas,d.principalPaid+d.interestPaid,(allocatedDates.get(d.number)||[]).join(", "),d.paymentPesewas-d.principalPaid-d.interestPaid,d.paymentPesewas===d.principalPaid+d.interestPaid?"Paid":d.date<today()?"Overdue":"Upcoming"]);
 const notes=["Historical allocation between principal and interest uses the recorded contractual principal, interest and instalments; it is not a reconstruction of unavailable past accounting entries.","Payments are allocated to contractual instalments. Late charges, if applicable, are shown separately in the account balance.",...(a.legacy?["Imported historical contract. Source rate: "+a.legacy.sourceRate+". No unsupported late fees or cash movements were reconstructed.",a.legacy.openingPostedAt?"Migration opening balances are recorded separately from cash activity.":"Historical account awaits opening-balance reconciliation."]:[])];
 return {kind:"loan-accounts",title:"Loan repayment schedule",description:"Customer account statement and instalment progress",organization:s.organization.legalName,scope:c?.name||"Customer",period:a.dues[0]?.date+" to "+a.dues.at(-1)?.date,generatedAt:new Date().toISOString(),classification:"PRIVATE · CUSTOMER LOAN RECORD",includesTest:a.id.startsWith("bs-test-v1-"),notes,filters:[{label:"Customer",value:c?.name||"Customer"},{label:"Account",value:a.id},{label:"Loan type",value:app?.policy?.name||"Business Loan"},{label:"Location",value:c?.location||"Not recorded"},{label:"Issue date",value:a.releaseDate},{label:"Interest",value:a.legacy?.sourceRate||app?.policy?.annualRatePercent+"%"},{label:"Lien held",value:"GHS "+((a.collateralHeldPesewas-a.collateralReturnedPesewas)/100).toFixed(2)+(a.legacy?.lienExempt?" (exempted)":"")},...(a.legacy?[{label:"Historical processing fee",value:a.legacy.processingFeePesewas==null?"Not recorded":"GHS "+(a.legacy.processingFeePesewas/100).toFixed(2)},{label:"Previous-loan credit",value:a.legacy.priorLoanCreditPesewas==null?"Not recorded":"GHS "+(a.legacy.priorLoanCreditPesewas/100).toFixed(2)},{label:"Actual cash received",value:a.legacy.netReceivedKnown?"GHS "+(a.receivedPesewas/100).toFixed(2):"Not recorded"}]:[])],columns,availableColumns:columns,rows,rowCount:rows.length,sourceCount:rows.length,metrics:[{label:"Original principal",value:a.principalPesewas,type:"money"},{label:"Contract total",value:a.totalRepaymentPesewas,type:"money"},{label:"Paid to date",value:paid,type:"money"},{label:"Balance due",value:m.totalDue,type:"money"},{label:"Overdue",value:m.overdue,type:"money"},{label:"Balance less held collateral (reference only)",value:Math.max(0,m.totalDue-(a.collateralHeldPesewas-a.collateralReturnedPesewas)),type:"money"}],charts:[{title:"Repayment progress",unit:"money",points:[{label:"Paid",value:paid},{label:"Outstanding",value:m.balance}]},{title:"Repayment schedule",unit:"money",points:a.dues.slice(0,12).map(d=>({label:d.date,value:d.paymentPesewas-d.principalPaid-d.interestPaid}))}]};
}
