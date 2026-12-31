/** Isolated, non-operational pre-launch teaching records. No provider calls or financial posting. */
import {blankProduct,contractInput,flatInterestPesewas,priceProduct,type ControlState,type CanonicalContract,type Product,type Application,type Staff} from "./engine.ts";
import type {JournalLine} from "./journal.ts";
import {datedSchedule,type Mapping,type LoanAccount,type Transaction} from "./servicing.ts";
const prefix="bs-test-v1-";
export const isSyntheticId=(value:unknown):value is string=>typeof value==="string"&&value.startsWith(prefix);
export function containsSyntheticId(value:unknown):boolean{return isSyntheticId(value)||(Array.isArray(value)?value.some(containsSyntheticId):!!value&&typeof value==="object"&&Object.values(value).some(containsSyntheticId));}
const id=(name:string|number)=>prefix+name;
const date=(days:number,now:Date)=>new Date(now.valueOf()+days*86400000).toISOString().slice(0,10);
const stamp=(days:number,now:Date)=>date(days,now)+"T10:00:00.000Z";
const line=(accountId:string,debitPesewas:number,creditPesewas:number):JournalLine=>({accountId,debitPesewas,creditPesewas});
function flatFixture(p:Product,principal:number,term:number):CanonicalContract{
 const input=contractInput(p,principal,term),count=p.frequency==="WEEKLY"?term*4:term,interest=flatInterestPesewas(principal,p.annualRatePercent,term);
 let balance=principal;
 const split=(n:number,i:number)=>Math.floor(n/count)+(i<n%count?1:0);
 const schedule=Array.from({length:count},(_,i)=>{const pr=split(principal,i),ir=split(interest,i);balance-=pr;return {number:i+1,principalPesewas:pr,interestPesewas:ir,paymentPesewas:pr+ir,principalBalancePesewas:balance};});
 return {quote:{principalPesewas:principal,interestPesewas:interest,repaymentPesewas:principal+interest,netCashPesewas:principal-input.processingFeePesewas-input.newCollateralPesewas,instalments:count,method:p.method},schedule};
}
export function seedSyntheticData(s:ControlState,now=new Date()){
 if(s.syntheticTestData)return {changed:false,reason:"Test cohort already exists"};
 if(!s.staff.some(x=>x.roleId==="super"&&x.status==="active"&&!isSyntheticId(x.id)))throw new Error("Set up the real administrator before populating test data.");
 if(s.branches.some(x=>isSyntheticId(x.id)))throw new Error("Existing fixture identifiers require investigation.");
 const branches=["Accra","Kumasi","Tema"].map((name,i)=>({id:id("branch"+i),code:"TEST-"+name.toUpperCase(),name:"TEST · "+name,active:true}));
 s.branches.push(...branches);
 const roles=["credit","manager","cashier","accountant","collections","support"];
 for(const b of branches)for(const roleId of roles)s.staff.push({id:id(b.code+"-"+roleId),name:"TEST · "+b.name.slice(7)+" "+roleId,phone:"TEST-NO-DIAL-"+b.code+"-"+roleId,roleId,branchId:b.id,status:"active",passwordHash:"fixture-disabled",failedAttempts:0,lockedUntil:null,mustChangePassword:false,createdBy:null});
 for(const roleId of ["head","auditor","shareholder"])s.staff.push({id:id(roleId),name:"TEST · "+roleId,phone:"TEST-NO-DIAL-"+roleId,roleId,branchId:null,status:"active",passwordHash:"fixture-disabled",failedAttempts:0,lockedUntil:null,mustChangePassword:false,createdBy:null});
 const products:Product[]=["Working capital","Enterprise equipment","Stock replenishment"].map((name,i)=>({...blankProduct("TEST-"+(i+1)),id:id("product"+i),version:1,name:"TEST · "+name,status:"approved",pricingVerified:false,method:"FLAT",frequency:i===1?"MONTHLY":"WEEKLY",annualRatePercent:["24","18","30"][i],minTermMonths:2,maxTermMonths:12,minPrincipalPesewas:100000,maxPrincipalPesewas:3000000,processingFeeBps:200,collateralBps:500,lateAnnualRatePercent:"0",maxInstallmentToIncomeBps:4000,minGuarantors:1,branchApprovalLimitPesewas:700000,allowPartial:true,proposedBy:id(branches[0].code+"-credit"),approvedBy:id("head")}));
 s.products.push(...products);
 const ledger=[
  ["cash","TEST-CASH","Cash and bank","ASSET"],["principal","TEST-PRINCIPAL","Loans receivable","ASSET"],["interest","TEST-INTEREST","Interest income","INCOME"],["fee","TEST-FEE","Processing fee income","INCOME"],["collateral","TEST-COLLATERAL","Collateral held","LIABILITY"],["capital","TEST-CAPITAL","Test capital","EQUITY"],["expense","TEST-EXPENSE","Operating expenses","EXPENSE"]
 ] as const;
 s.ledgerAccounts??=[];s.ledgerAccounts.push(...ledger.map(([key,code,name,type])=>({id:id(key),code,name:"TEST · "+name,type,active:true})));
 const mapping:Mapping={cash:id("cash"),principal:id("principal"),interest:id("interest"),fee:id("fee"),collateral:id("collateral")};
 const d=s.servicing??={accounts:[],plans:[],transactions:[]};d.followups??=[];d.reconciliations??=[];
 const portal=s.customerPortal??={accounts:[],challenges:[],sessions:[],requests:[],messages:[],kyc:[],allowNew:false,enabled:false,rateAttempts:[],recentNonces:[]};
 s.journalDrafts??=[];
 const trade=["Tailoring","Provisions","Food vending","Hair salon","Phone repairs","Poultry","Baking","Carpentry","Textile sales","Shoe repair","Vegetable retail","Motor repair"];
 const names=["Ama","Kwame","Akosua","Kofi","Abena","Yaw","Adwoa","Kojo","Afia","Kwaku","Esi","Kwesi"];
 const statuses:Application["status"][]=["draft","submitted","recommended","approved","declined","cancelled","approved","approved","approved","approved","approved","approved"];
 for(let bi=0;bi<branches.length;bi++){
  const b=branches[bi],actor=(role:string)=>id(b.code+"-"+role),head=id("head");
  const capital=15000000;
  for(const [j,amount,status] of [[0,capital,"posted"],[1,125000+bi*10000,"posted"],[2,45000,"pending"],[3,72000,"reviewed"],[4,33000,"returned"]] as const){
   const lines=j===0?[line(mapping.cash,amount,0),line(id("capital"),0,amount)]:[line(id("expense"),amount,0),line(mapping.cash,0,amount)];
   s.journalDrafts.push({id:id("journal-"+bi+"-"+j),branchId:b.id,date:date(-120+j*12,now),reference:"TEST-JRN-"+bi+"-"+j,description:"TEST · "+(j===0?"Capital allocation":"Office and trading support expense"),lines,status,createdBy:actor("accountant"),createdAt:stamp(-120+j*12,now),...(status!=="pending"?{decidedBy:head,decidedAt:stamp(-119+j*12,now)}:{}),...(status==="posted"?{postedBy:head,postedAt:stamp(-119+j*12,now)}:{}),...(status==="returned"?{reason:"TEST · Supporting invoice needed"}:{})});
  }
  for(let i=0;i<12;i++){
   const n=bi*12+i,customerId=id("customer-"+n),appId=id("application-"+n),product=products[(i+bi)%products.length],principal=(1800+(n%9)*650+bi*250)*100,term=product.frequency==="MONTHLY"?3:2+(i%3),income=Math.max(principal*2,600000),created=stamp(-125+n*2,now),status=statuses[i],price=priceProduct(product,principal,term,income,flatFixture(product,principal,term));
   s.customers.push({id:customerId,name:"TEST · "+names[i]+" "+trade[(i+bi)%trade.length],phone:"TEST-NO-DIAL-"+String(n+1),branchId:b.id,createdBy:actor("credit"),active:true,portalBlocked:true,registeredAt:created});
   const app:Application={id:appId,customerId,productId:product.id,branchId:b.id,principalPesewas:principal,termMonths:term,purpose:"TEST · "+trade[(i+bi)%trade.length]+" business stock and equipment",guarantors:1,monthlyIncomePesewas:income,externalDebtPesewas:0,incomeEvidenceRef:"TEST-SIMULATION-NOT-EVIDENCE",guarantorEvidence:[{name:"TEST · Guarantor "+(n+1),phone:"TEST-NO-DIAL-G"+n,consentRef:"TEST-SIMULATED-NOT-CONSENT",liabilityPesewas:principal}],status,originatedBy:actor("credit"),reviewedBy:["recommended","approved","declined","cancelled"].includes(status)?actor("manager"):null,decidedBy:["approved","declined","cancelled"].includes(status)?head:null,feePesewas:price.processingFeePesewas,interestPesewas:price.interestPesewas,repaymentPesewas:price.repaymentPesewas,price,policy:structuredClone(product),createdAt:created,updatedAt:created,...(status==="declined"?{decisionReason:"TEST · Insufficient documented cash flow"}:status==="cancelled"?{decisionReason:"TEST · Applicant withdrew before release",cancelledBy:actor("manager"),cancelledAt:created}:{})};
   s.applications.push(app);
   if(i<6){portal.requests.push({id:id("request-"+n),customerId,productId:product.id,principalPesewas:principal,termMonths:term,purpose:app.purpose,createdAt:created,status:(["new","reviewing","needs_info","linked","declined","withdrawn"] as const)[i],...(i===3?{applicationId:appId}:{}),assignedTo:actor("credit"),note:"TEST · Fictional request"});portal.kyc.push({customerId,requestedAt:created,status:(["requested","reviewing","returned","requested","returned","reviewing"] as const)[i],note:"TEST · No actual identity documents or verification"});}
   if(i%2===0){portal.messages.push({id:id("msg-"+n),customerId,sender:"customer",text:"TEST · Please clarify my next instalment and application requirements.",at:created,readByCustomer:true,readByStaff:i%4===0});portal.messages.push({id:id("reply-"+n),customerId,sender:"staff",staffId:actor("support"),text:"TEST · We will review the file and respond here.",at:stamp(-10-i,now),readByCustomer:false,readByStaff:true});}
   if(i===3){d.plans.push({id:id("plan-"+n),applicationId:appId,revision:"TEST",releaseDate:date(5,now),createdAt:created,createdBy:actor("cashier"),mapping,status:"planned"});}
   if(i<6)continue;
   const releaseOffset=-105+(i-6)*12,releaseDate=date(releaseOffset,now),txId=id("release-"+n);
   const account:LoanAccount={id:id("account-"+n),applicationId:appId,customerId,branchId:b.id,releaseDate,receivedPesewas:price.netBeforeOldLoanPesewas,principalPesewas:principal,totalRepaymentPesewas:price.repaymentPesewas,collateralHeldPesewas:price.collateralPesewas,collateralReturnedPesewas:0,mapping,releasedBy:actor("cashier"),releaseTransactionId:txId,dues:datedSchedule(app,releaseDate)};
   d.accounts.push(account);
   const release:Transaction={id:txId,applicationId:appId,branchId:b.id,kind:"release",amountPesewas:price.netBeforeOldLoanPesewas,date:releaseDate,method:i%2?"momo":"cash",reference:"TEST-RELEASE-"+n,evidenceId:"TEST-NO-EVIDENCE",createdBy:actor("cashier"),createdAt:stamp(releaseOffset,now),status:"posted",reviewedBy:head,reviewedAt:stamp(releaseOffset,now),lines:[line(mapping.principal,principal,0),line(mapping.cash,0,price.netBeforeOldLoanPesewas),line(mapping.fee,0,price.processingFeePesewas),line(mapping.collateral,0,price.collateralPesewas)]};
   d.transactions.push(release);
   const matured=account.dues.filter(r=>r.date<=date(0,now)),paid=i===6?matured.length:i===7?Math.max(0,matured.length-1):i===8?Math.max(0,matured.length-4):i===9?1:i===10?0:Math.min(2,matured.length);
   let outstanding=price.repaymentPesewas;
   for(const row of matured.slice(0,paid)){row.principalPaid=row.principalPesewas;row.interestPaid=row.interestPesewas;outstanding-=row.paymentPesewas;d.transactions.push({id:id("payment-"+n+"-"+row.number),applicationId:appId,branchId:b.id,kind:"payment",amountPesewas:row.paymentPesewas,date:row.date,method:row.number%2?"momo":"cash",reference:"TEST-REPAY-"+n+"-"+row.number,evidenceId:"TEST-NO-EVIDENCE",createdBy:actor("cashier"),createdAt:row.date+"T12:00:00.000Z",status:"posted",reviewedBy:head,reviewedAt:row.date+"T12:00:00.000Z",principalPesewas:row.principalPesewas,interestPesewas:row.interestPesewas,balanceAfterPesewas:outstanding,lines:[line(mapping.cash,row.paymentPesewas,0),line(mapping.principal,0,row.principalPesewas),line(mapping.interest,0,row.interestPesewas)]});}
   d.reconciliations.push({id:id("recon-"+n),transactionId:txId,applicationId:appId,branchId:b.id,statementDate:releaseDate,statementReference:"TEST-STATEMENT-"+n,actualPesewas:release.amountPesewas+(i===9?500:0),evidenceId:"TEST-NO-EVIDENCE",note:"TEST · Synthetic statement comparison",createdBy:actor("accountant"),createdAt:created,status:i===9?"exception":i===10?"pending":"matched",...(i===10?{}:{reviewedBy:head,reviewedAt:created})});
   if(paid<matured.length)d.followups.push({id:id("followup-"+n),applicationId:appId,branchId:b.id,kind:i%2?"promise":"no_response",note:"TEST · Follow-up on overdue instalment",nextDate:date(3+i%4,now),...(i%2?{promisePesewas:matured[paid]?.paymentPesewas||0}:{}),createdBy:actor("collections"),createdAt:stamp(-2,now)});
  }
 }
 const sms=s.smsCentre??={campaigns:[],templates:[]};
 sms.campaigns.push({id:id("sms-history"),title:"TEST · Repayment reminder scenario",message:"TEST ONLY - No message sent.",createdAt:now.valueOf(),createdBy:id("head"),recipients:[{key:"customer:"+id("customer-0"),phone:"TEST-NO-DIAL",name:"TEST · Fictional recipient",kind:"customer",status:"skipped",attempts:0,updatedAt:now.valueOf(),reason:"Synthetic record; no provider contact"}]});
 s.syntheticTestData={version:1,seededAt:now.toISOString()};
 s.audit.unshift({at:now.toISOString(),actorId:"system",action:"test_data.populate",detail:"TEST v1: fictional portfolio only; all records identified by bs-test-v1-; no money or SMS moved."});
 return {changed:true,customers:36,applications:36,branches:3,loans:18,transactions:d.transactions.filter(t=>isSyntheticId(t.id)).length};
}
export function purgeSyntheticData(s:ControlState,now=new Date()){
 if(!s.syntheticTestData)return {changed:false};
 const own=<T extends {id:string}>(rows:T[])=>rows.filter(x=>!isSyntheticId(x.id));
 // Reject cleanup if an unexpected operational record references the synthetic cohort.
 const linked=(rows:unknown[])=>rows.some(r=>!!r&&typeof r==="object"&&!isSyntheticId((r as {id?:string}).id)&&containsSyntheticId(r));
 if(linked([...s.customers,...s.applications,...s.staff,...s.products,...(s.servicing?.transactions||[]),...(s.journalDrafts||[])]))throw new Error("Unexpected linkage to test records; review before removal.");
 s.branches=own(s.branches);s.staff=own(s.staff);s.products=own(s.products);s.customers=own(s.customers);s.applications=own(s.applications);
 s.ledgerAccounts=own(s.ledgerAccounts||[]);s.journalDrafts=own(s.journalDrafts||[]);
 if(s.servicing){s.servicing.accounts=own(s.servicing.accounts);s.servicing.plans=own(s.servicing.plans);s.servicing.transactions=own(s.servicing.transactions);s.servicing.reconciliations=own(s.servicing.reconciliations||[]);s.servicing.followups=own(s.servicing.followups||[]);}
 if(s.customerPortal){s.customerPortal.requests=own(s.customerPortal.requests);s.customerPortal.messages=own(s.customerPortal.messages);s.customerPortal.kyc=s.customerPortal.kyc.filter(x=>!isSyntheticId(x.customerId));}
 if(s.smsCentre)s.smsCentre.campaigns=own(s.smsCentre.campaigns);
 delete s.syntheticTestData;s.audit.unshift({at:now.toISOString(),actorId:"system",action:"test_data.purge",detail:"Removed synthetic test v1 cohort. Immutable audit history retained."});return {changed:true};
}
