import assert from "node:assert/strict";
import {test} from "node:test";
import {emptyState,addFirstAdministrator,createStaff,createCustomer,createLoanType,loanTypes,proposeBusinessPolicy,decideBusinessPolicy,resolveApplicationProduct,saveApplication,submitApplication,reviewApplication,decideApplication,cancelApplication,isSuperAdministrator,contractInput,divHalfEven,percentMillionths,type LoanTerms,type BusinessLimits,type CanonicalContract,type Product} from "../lib/control/engine.ts";
import {portal,customerView} from "../lib/control/customer-portal.ts";
import {initialLateInterest,lateInterestDue} from "../lib/control/late-interest.ts";
import {allocatePayment} from "../lib/control/payment-allocation.ts";
import {accountMetrics} from "../lib/control/loan-metrics.ts";
import type {LoanAccount} from "../lib/control/servicing.ts";

const limits:BusinessLimits={minPrincipalPesewas:100,maxPrincipalPesewas:10000000,minTermMonths:1,maxTermMonths:60,maxAnnualRatePercent:"100",maxTermRatePercent:"100",maxLateAnnualRatePercent:"100",maxProcessingFeePesewas:10000,maxProcessingFeeBps:1000,maxCollateralPesewas:100000,maxCollateralBps:2000,maxInstallmentToIncomeBps:5000,minGuarantors:0,maxGuarantors:5,maxBranchApprovalPesewas:500000,minGraceDays:0,maxGraceDays:90};
const terms:LoanTerms={ratePercent:"12",rateBasis:"FOR_THE_TERM",method:"FLAT",frequency:"MONTHLY",lateMode:"RECURRING",lateRatePercent:"8",lateIntervalDays:60,graceDays:2,processingFeeBps:200,processingFeePesewas:100,collateralBps:500,collateralFixedPesewas:0,allowPartial:true};
function fixture(){
 const s=emptyState(),password="Correct-Horse-12",admin=addFirstAdministrator(s,{name:"QA Administrator",phone:"0244000001",password},"hash-admin");
 s.branches.push({id:"b",name:"Branch",code:"BB",active:true});
 const head=createStaff(s,admin.id,{name:"Head Office",roleId:"head",branchId:null,phone:"0244000002",password},"hash-head");
 const officer=createStaff(s,admin.id,{name:"Credit Officer",roleId:"credit",branchId:"b",phone:"0244000003",password},"hash-officer");
 const manager=createStaff(s,admin.id,{name:"Branch Manager",roleId:"manager",branchId:"b",phone:"0244000004",password},"hash-manager");
 for(const st of [head,officer,manager])st.mustChangePassword=false;
 const policy=proposeBusinessPolicy(s,admin.id,limits);assert.equal(policy.status,"approved");
 const customer=createCustomer(s,officer.id,{name:"Fictional Borrower",phone:"0244000010",branchId:"b"});
 portal(s).kyc.push({customerId:customer.id,requestedAt:"2026-01-01",status:"verified",method:"authorized_biometric",reference:"QA-KYC",verifiedBy:manager.id,verifiedAt:"2026-01-02"});
 return {s,admin,head,officer,manager,customer,policy};
}
function contract(product:Product,principal:number,term:number):CanonicalContract{
 const input=contractInput(product,principal,term),count=product.frequency==="MONTHLY"?term:term*4,interest=Number(divHalfEven(BigInt(principal)*BigInt(percentMillionths(product.annualRatePercent))*BigInt(product.rateBasis==="FOR_THE_TERM"?1:term),BigInt(product.rateBasis==="FOR_THE_TERM"?100000000:1200000000)));
 let balance=principal;const schedule=Array.from({length:count},(_,i)=>{const p=Math.floor(principal/count)+(i<principal%count?1:0),n=Math.floor(interest/count)+(i<interest%count?1:0);balance-=p;return {number:i+1,principalPesewas:p,interestPesewas:n,paymentPesewas:p+n,principalBalancePesewas:balance};});
 return {quote:{principalPesewas:principal,interestPesewas:interest,repaymentPesewas:principal+interest,netCashPesewas:principal-input.processingFeePesewas-input.newCollateralPesewas,instalments:count,method:product.method},schedule};
}
test("default loan types, institution-only custom types, one-off terms and independent approval without product pricing setup",()=>{
 const {s,admin,head,officer,manager,customer}=fixture();
 assert.deepEqual(loanTypes(s).map(t=>t.name),["Business Loan","Salary Loan"]);
 assert.throws(()=>createLoanType(s,officer.id,"Education Loan"),/Institution-wide/);
 const custom=createLoanType(s,admin.id,"Education Loan");assert.ok(loanTypes(s).some(t=>t.id===custom.id));
 assert.throws(()=>createLoanType(s,admin.id,"education loan"),/already exists/);
 const input={customerId:customer.id,productId:"loan-type-business",principalPesewas:100000,termMonths:6,purpose:"Test business stock",guarantors:0,monthlyIncomePesewas:1000000,externalDebtPesewas:0,incomeEvidenceRef:"QA-INCOME",guarantorEvidence:[],loanTerms:terms};
 const pricing=resolveApplicationProduct(s,input).product,c=contract(pricing,input.principalPesewas,input.termMonths);
 const a=saveApplication(s,officer.id,input,c);assert.equal(a.price?.interestPesewas,12000);assert.equal(a.price?.netBeforeOldLoanPesewas,92900);assert.equal(a.price?.instalments,6);assert.equal(a.policy?.lateMode,"RECURRING");assert.equal(a.policy?.lateIntervalDays,60);assert.equal(a.status,"draft");assert.equal(s.products.length,0);
 submitApplication(s,officer.id,a.id,c);assert.equal(a.status,"submitted");
 reviewApplication(s,manager.id,a.id,true);assert.equal(a.status,"recommended");decideApplication(s,head.id,a.id,true);assert.equal(a.status,"approved");
 const other={...input,productId:"loan-type-business",termMonths:12,loanTerms:{...terms,ratePercent:"20",lateMode:"ONCE" as const,lateRatePercent:"5",lateIntervalDays:0}};const p=resolveApplicationProduct(s,other).product;
 const b=saveApplication(s,officer.id,other,contract(p,100000,12));assert.equal(b.price?.interestPesewas,20000);assert.equal(a.policy?.annualRatePercent,"12");assert.equal(a.policy?.lateMode,"RECURRING");assert.equal(b.policy?.lateMode,"ONCE");
 assert.throws(()=>saveApplication(s,officer.id,{...input,id:a.id},c),/own draft/);
 const view=customerView(s,customer);assert.equal(view.applications.find(f=>f.id===a.id)?.product,"Business Loan");assert.match(view.applications.find(f=>f.id===a.id)?.overdueTerms||"",/every 60 days/);
});
test("staff-entered terms accept decimal percentages, reject tampering and safeguard policy ceilings",()=>{
 const {s,policy}=fixture();const make=(patch:Partial<LoanTerms>)=>resolveApplicationProduct(s,{productId:"loan-type-salary",loanTerms:{...terms,...patch}});
 for(const rate of ["0.1","100","15.25"])assert.equal(make({ratePercent:rate}).product.annualRatePercent,rate);
 for(const rate of ["0","100.1","-1","NaN","abc"])assert.throws(()=>make({ratePercent:rate}));
 assert.throws(()=>make({method:"REDUCING"}),/yearly/);
 assert.throws(()=>make({lateMode:"NONE",lateRatePercent:"8",lateIntervalDays:0}),/overdue percentage/);
 assert.throws(()=>make({lateMode:"RECURRING",lateIntervalDays:0}),/repeat period/);
 assert.throws(()=>make({lateMode:"RECURRING",lateIntervalDays:30}),/annual late-interest ceiling/);
 assert.throws(()=>make({processingFeeBps:1100}),/outside institution policy/);
 policy.maxTermRatePercent="10";assert.throws(()=>make({ratePercent:"12"}),/ceiling/);
 assert.throws(()=>resolveApplicationProduct(emptyState(),{productId:"loan-type-business",loanTerms:terms}),/approved institution/);
});
function account(mode:"ONCE"|"RECURRING"|"ANNUAL_DAILY",rate:string,period?:number):LoanAccount{
 return {id:"L",applicationId:"A",customerId:"C",branchId:"B",releaseDate:"2026-01-01",receivedPesewas:100000,principalPesewas:100000,totalRepaymentPesewas:120000,collateralHeldPesewas:0,collateralReturnedPesewas:0,mapping:{cash:"a",principal:"b",fee:"c",interest:"d",collateral:"e"},dues:[{number:1,date:"2026-02-01",principalPesewas:50000,interestPesewas:10000,paymentPesewas:60000,principalPaid:0,interestPaid:0},{number:2,date:"2026-03-01",principalPesewas:50000,interestPesewas:10000,paymentPesewas:60000,principalPaid:0,interestPaid:0}],releasedBy:"staff",releaseTransactionId:"TX",lateInterest:initialLateInterest("2026-01-01",rate,2,mode,period)};
}
test("once, repeating and annual overdue rates use exact boundaries, unpaid principal and no compounding",()=>{
 const once=account("ONCE","8");assert.equal(lateInterestDue(once,"2026-02-03"),0);assert.equal(lateInterestDue(once,"2026-02-04"),4000);assert.equal(lateInterestDue(once,"2026-02-28"),4000);assert.equal(lateInterestDue(once,"2026-03-04"),8000);
 const paid=allocatePayment(once,24000,true,"2026-02-04");assert.equal(paid.penalty,4000);assert.equal(paid.principal,10000);once.dues=paid.dues;once.lateInterest=paid.lateInterest;assert.equal(lateInterestDue(once,"2026-02-28"),0);assert.equal(lateInterestDue(once,"2026-03-04"),4000);
 const repeat=account("RECURRING","8",10);assert.equal(lateInterestDue(repeat,"2026-02-12"),0);assert.equal(lateInterestDue(repeat,"2026-02-13"),4000);
 const part=allocatePayment(repeat,24000,true,"2026-02-13");repeat.dues=part.dues;repeat.lateInterest=part.lateInterest;assert.equal(lateInterestDue(repeat,"2026-02-22"),0);assert.equal(lateInterestDue(repeat,"2026-02-23"),3200);assert.equal(accountMetrics(repeat,"2026-02-23").totalDue,103200);
 const early=account("RECURRING","8",10);const pre=allocatePayment(early,60000,true,"2026-02-12");early.dues=pre.dues;early.lateInterest=pre.lateInterest;assert.equal(lateInterestDue(early,"2026-02-23"),0);
 const daily=account("ANNUAL_DAILY","36.5");assert.equal(lateInterestDue(daily,"2026-02-13"),500);
});


test("Super Administrator direct loan approval records identity and audit without bypassing verification or release",()=>{
 const {s,admin,officer,customer}=fixture();
 customer.createdBy=admin.id;
 const k=portal(s).kyc[0];k.verifiedBy=admin.id;k.directAdministrator=true;
 const input={customerId:customer.id,productId:"loan-type-business",principalPesewas:100000,termMonths:6,purpose:"QA business stock",guarantors:0,monthlyIncomePesewas:1000000,externalDebtPesewas:0,incomeEvidenceRef:"QA-INCOME",guarantorEvidence:[],loanTerms:terms};
 const c=contract(resolveApplicationProduct(s,input).product,100000,6);
 const a=saveApplication(s,admin.id,input,c);
 k.status="requested";assert.throws(()=>submitApplication(s,admin.id,a.id,c),/Verified customer identity/);assert.equal(a.status,"draft");
 k.status="verified";submitApplication(s,admin.id,a.id,c);
 assert.equal(a.status,"approved");assert.equal(a.originatedBy,admin.id);assert.equal(a.decidedBy,admin.id);assert.equal(a.reviewedBy,admin.id);assert.equal(a.identityReviewedBy,admin.id);
 assert.deepEqual(a.price?.approvalChain,["Super Administrator"]);assert.equal(s.servicing?.accounts.length??0,0);
 assert.ok(s.audit.some(e=>e.actorId===admin.id&&e.action==="application.approve"&&e.detail.includes(a.id)&&e.detail.includes("direct authorization")));
 cancelApplication(s,admin.id,a.id,"Borrower withdrew");assert.equal(a.status,"cancelled");
 const b=saveApplication(s,officer.id,input,c);submitApplication(s,officer.id,b.id,c);assert.equal(b.status,"submitted");reviewApplication(s,admin.id,b.id,true);assert.equal(b.status,"approved");
 assert.equal(isSuperAdministrator({...admin,status:"suspended"}),false);assert.equal(isSuperAdministrator({...admin,mustChangePassword:true}),false);assert.equal(isSuperAdministrator({...admin,branchId:"b"}),false);assert.equal(isSuperAdministrator(officer),false);
});
test("monthly flat rate converts to the exact contract duration rate and cannot bypass term limits",()=>{
 const {s,policy}=fixture(),input={productId:"loan-type-business",termMonths:6,loanTerms:{...terms,monthlyFlatRatePercent:"4.5",ratePercent:"27"}};
 const p=resolveApplicationProduct(s,input).product;assert.equal(p.annualRatePercent,"27");assert.equal(contract(p,100000,6).quote.interestPesewas,27000);
 assert.throws(()=>resolveApplicationProduct(s,{...input,loanTerms:{...input.loanTerms,ratePercent:"4.5"}}),/Monthly flat/);
 policy.maxTermRatePercent="26";assert.throws(()=>resolveApplicationProduct(s,input),/ceiling/);
});
