import test from "node:test";
import assert from "node:assert/strict";
import {emptyState,blankProduct,type Staff,type Application} from "../lib/control/engine.ts";
import {cases,revisionOf,safeVerification} from "../lib/control/case-files.ts";
import {portal,customerView} from "../lib/control/customer-portal.ts";
import {saveMapping,datedSchedule,createPlan,createTransaction,reviewTransaction,outstanding,allocatePayment,servicingView} from "../lib/control/servicing.ts";
import {reportFor,exportRows} from "../lib/control/reporting.ts";
const today=new Date().toISOString().slice(0,10);
function fixture(late=false){
 const s=emptyState(),maker={id:"maker",name:"Maker",roleId:"cashier",branchId:"b",status:"active"} as Staff,reviewer={id:"reviewer",name:"Reviewer",roleId:"head",branchId:null,status:"active"} as Staff,admin={...reviewer,id:"admin",roleId:"super"};
 const mp=["lending.disburse","lending.collect"] as const,rp=["finance.read","finance.review","scope.all"] as const;
 s.staff.push(maker,reviewer,admin);s.branches.push({id:"b",name:"Branch",code:"B",active:true});
 s.customers.push({id:"c",name:"Customer",phone:"+233555555555",branchId:"b",active:true,createdBy:"officer"});
 const data=cases(s);data.profiles.push({customerId:"c",vaultId:"x",identityHash:"hash",updatedAt:"now",updatedBy:"officer",version:1});
 for(const kind of ["portrait","ghana-card-front","ghana-card-back","bank-statement","signed-agreement","transaction-proof"] as const)data.evidence.push({id:kind,customerId:"c",kind,mime:"application/pdf",size:10,createdAt:"9999-01-01",createdBy:maker.id});
 data.terms.push({version:1,title:"Terms",text:"Test",publishedAt:"now",publishedBy:"admin"});
 portal(s).kyc.push({customerId:"c",status:"verified",method:"authorized_biometric",requestedAt:"now",reference:"verified",verifiedAt:"now",verifiedBy:"verifier"});
 const a={id:"app",customerId:"c",productId:"P",branchId:"b",principalPesewas:100000,termMonths:2,status:"approved",originatedBy:"officer",termsVersion:1,identityReviewedBy:"verifier",repaymentPesewas:120000,interestPesewas:20000,feePesewas:1000,policy:{...blankProduct("P"),frequency:"MONTHLY",lateAnnualRatePercent:late?"36.5":"0",lateInterestBasis:late?"OVERDUE_PRINCIPAL":undefined,graceDays:late?5:0,allowPartial:true},price:{processingFeePesewas:1000,collateralPesewas:5000,riskPremiumPesewas:0,netBeforeOldLoanPesewas:94000,schedule:[1,2].map(number=>({number,principalPesewas:50000,interestPesewas:10000,paymentPesewas:60000,principalBalancePesewas:100000-number*50000}))}} as Application;
 s.applications.push(a);const mapping={cash:"cash",principal:"principal",fee:"fee",interest:"interest",collateral:"collateral"};
 s.ledgerAccounts=(["cash","principal","fee","interest","collateral"] as const).map(id=>({id,code:id,name:id,type:id==="cash"||id==="principal"?"ASSET":id==="collateral"?"LIABILITY":"INCOME",active:true}));
 saveMapping(s,admin,["scope.all"],mapping);
 const plan=createPlan(s,maker,mp,a.id,today);
 if(late){const date=new Date(today+"T00:00:00Z");date.setUTCDate(date.getUTCDate()-50);plan.releaseDate=date.toISOString().slice(0,10);}
 for(const kind of ["dated-agreement","disclosure"]){data.issued.push({id:kind,token:"a".repeat(48),applicationId:a.id,customerId:"c",kind,issuedAt:"2020-01-01",issuedBy:maker.id,revision:revisionOf(a),sha256:"hash",termsVersion:1,planId:kind==="dated-agreement"?plan.id:undefined});}
 function tx(kind:"release"|"payment"|"collateral_return",amountPesewas:number,reference:string,date=kind==="release"?plan.releaseDate:today){const evidenceId=reference;data.evidence.push({id:evidenceId,customerId:"c",kind:"transaction-proof",mime:"application/pdf",size:10,createdAt:today,createdBy:maker.id});return createTransaction(s,maker,mp,{id:a.id,kind,amountPesewas,date,method:"bank",reference,evidenceId,agreementId:"dated-agreement",signedEvidenceId:"signed-agreement",attested:true});}
 return {s,maker,reviewer,mp,rp,a,plan,tx,data};
}
test("contract dates clip monthly end-date and weekly remain seven days apart",()=>{
 const {a}=fixture();assert.deepEqual(datedSchedule(a,"2025-01-31").map(d=>d.date),["2025-02-28","2025-03-31"]);a.policy!.frequency="WEEKLY";assert.deepEqual(datedSchedule(a,"2025-01-31").map(d=>d.date),["2025-02-07","2025-02-14"]);
});
test("no release without independent review and gate; posted transactions balance and settle",()=>{
 const {s,maker,reviewer,mp,rp,a,tx,data}=fixture();
 const release=tx("release",94000,"REF-001");
 assert.throws(()=>reviewTransaction(s,maker,[...rp,...mp],release.id,true,"",true));assert.throws(()=>reviewTransaction(s,reviewer,rp,release.id,true,"",false));assert.equal(s.servicing!.accounts.length,0);
 reviewTransaction(s,reviewer,rp,release.id,true,"",true);
 const account=s.servicing!.accounts[0];assert.equal(outstanding(account),120000);assert.equal(release.lines!.reduce((n,l)=>n+l.debitPesewas-l.creditPesewas,0),0);
 assert.throws(()=>tx("payment",100,"REF-001"));assert.throws(()=>tx("collateral_return",5000,"REF-REFUND"));assert.throws(()=>allocatePayment(account,20000,false));
 const p=tx("payment",20000,"REF-002");reviewTransaction(s,reviewer,rp,p.id,true,"",true);assert.equal(p.interestPesewas,10000);assert.equal(p.principalPesewas,10000);assert.equal(outstanding(account),100000);
 const end=tx("payment",100000,"REF-003");reviewTransaction(s,reviewer,rp,end.id,true,"",true);assert.equal(outstanding(account),0);
 const refund=tx("collateral_return",5000,"REF-004");reviewTransaction(s,reviewer,rp,refund.id,true,"",true);assert.equal(account.collateralReturnedPesewas,5000);
 for(const t of s.servicing!.transactions)assert.equal(t.lines!.reduce((n,l)=>n+l.debitPesewas-l.creditPesewas,0),0);
 const report=reportFor(s,reviewer,rp)!;assert.equal(report.servicing!.repayments,120000);assert.equal(report.servicing!.settled,1);assert.equal(report.approvedPesewas,0);
 const view=customerView(s,s.customers[0]);assert.equal(view.loanAccounts[0].balance,0);assert.equal(view.activeRequest,false);assert.equal(customerView(s,{...s.customers[0],id:"other"}).loanAccounts.length,0);
 const other={...maker,branchId:"elsewhere"};assert.equal(servicingView(s,other,mp).files.length,0);
 const token="b".repeat(48);data.issued.push({id:"receipt",token,applicationId:a.id,customerId:"c",kind:"receipt",issuedAt:"now",issuedBy:reviewer.id,revision:p.id,transactionId:p.id,sha256:"hash"});assert.equal(safeVerification(s,token)?.status,"Current record");
 assert.equal(JSON.stringify(safeVerification(s,token)).includes(s.customers[0].phone),false);
});

test("latest confirmed repayment reversal restores exact schedule, preserves receipt and balances ledger",()=>{
 const {s,maker,reviewer,rp,mp,tx,data,a}=fixture(); const post=(t:ReturnType<typeof tx>)=>reviewTransaction(s,reviewer,rp,t.id,true,"",true);
 post(tx("release",94000,"REV-REL")); const p=tx("payment",20000,"REV-PAY1");post(p);const end=tx("payment",100000,"REV-PAY2");post(end);
 const ac=s.servicing!.accounts[0], token="c".repeat(48);data.issued.push({id:"receipt-reversal",token,applicationId:a.id,customerId:"c",kind:"receipt",issuedAt:"now",issuedBy:reviewer.id,revision:end.id,transactionId:end.id,sha256:"hash"});
 data.evidence.push({id:"reverse-proof",customerId:"c",applicationId:a.id,kind:"transaction-proof",mime:"application/pdf",size:10,createdAt:today,createdBy:maker.id});
 const input={id:a.id,kind:"reversal" as const,amountPesewas:end.amountPesewas,date:today,method:"bank" as const,reference:"REV-CORRECT",evidenceId:"reverse-proof",reversesId:end.id,correctionReason:"External payment reversed",attested:true};
 assert.throws(()=>createTransaction(s,maker,mp,input));
 assert.throws(()=>createTransaction(s,maker,[...mp,"lending.reverse"],{...input,reversesId:p.id,amountPesewas:p.amountPesewas}));
 const reversal=createTransaction(s,maker,[...mp,"lending.reverse"],input);
 assert.throws(()=>reviewTransaction(s,maker,[...rp,...mp,"lending.reverse"],reversal.id,true,"",true));assert.throws(()=>reviewTransaction(s,reviewer,rp,reversal.id,true,"",false));post(reversal);
 assert.equal(outstanding(ac),100000);assert.equal(end.reversedByTransactionId,reversal.id);assert.equal(end.status,"posted");assert.deepEqual(reversal.lines,end.lines!.map(l=>({accountId:l.accountId,debitPesewas:l.creditPesewas,creditPesewas:l.debitPesewas})));
 assert.match(safeVerification(s,token)!.status,/Reversed/);assert.equal(reportFor(s,reviewer,rp)!.servicing!.repayments,20000);assert.equal(customerView(s,s.customers[0]).loanAccounts[0].paymentCount,1);
});
import {createReconciliation,reviewReconciliation,addFollowup} from "../lib/control/servicing.ts";
import {accountMetrics,portfolioRisk,exactPesewas} from "../lib/control/loan-metrics.ts";
test("reconciliation requires independent evidence and records exceptions without altering the ledger",()=>{
 const {s,maker,reviewer,mp,rp,tx,data,a}=fixture();const t=tx("release",94000,"REC-REL");reviewTransaction(s,reviewer,rp,t.id,true,"",true);
 const prepare={...maker,id:"accountant"},p=["finance.read","finance.reconcile"] as const;
 data.evidence.push({id:"recon",customerId:"c",applicationId:a.id,kind:"reconciliation-proof",mime:"application/pdf",size:10,createdAt:today,createdBy:prepare.id});
 const input={transactionId:t.id,statementDate:today,statementReference:"BANK-REF",actualPesewas:93000,evidenceId:"recon",note:"Statement mismatch"};
 assert.throws(()=>createReconciliation(s,maker,p,input));const r=createReconciliation(s,prepare,p,input);assert.throws(()=>reviewReconciliation(s,prepare,[...p,"finance.review"],r.id,true,""));const ledger=JSON.stringify(t.lines);reviewReconciliation(s,reviewer,rp,r.id,true,"");assert.equal(r.status,"exception");assert.equal(JSON.stringify(t.lines),ledger);assert.equal(reportFor(s,reviewer,rp)!.servicing!.reconciliation.exceptions,1);assert.equal(servicingView(s,maker,mp).files[0].reconciliations.length,0);assert.equal(servicingView(s,maker,mp).files[0].evidence.some(f=>f.id==="recon"),false);
 const f=addFollowup(s,maker,mp,{id:a.id,kind:"promise",note:"Will pay next month",nextDate:today,promisePesewas:10000});assert.equal(f.promisePesewas,10000);assert.throws(()=>addFollowup(s,maker,mp,{id:a.id,kind:"promise",note:"Exceeds balance",nextDate:today,promisePesewas:999999}));
});
test("precise currency input, overdue balances and exclusive PAR buckets",()=>{
 assert.equal(exactPesewas("12.34"),1234);assert.equal(exactPesewas("1.005"),0);assert.equal(exactPesewas("1e3"),0);
 const {s,reviewer,rp,tx}=fixture();const t=tx("release",94000,"RISK-REL");reviewTransaction(s,reviewer,rp,t.id,true,"",true);const ac=s.servicing!.accounts[0];ac.dues[0].date="2025-01-01";ac.dues[1].date="2025-04-01";
 const m=accountMetrics(ac,"2025-02-02");assert.equal(m.daysPastDue,32);assert.equal(m.overdue,60000);const r=portfolioRisk([ac],"2025-02-02");assert.equal(r.par30Percent,100);assert.equal(r.bands.reduce((n,b)=>n+b.count,0),1);assert.equal(r.bands.reduce((n,b)=>n+b.principal,0),100000);assert.equal(portfolioRisk([]).par30Percent,null);
});

import {repaymentHistory,requestCeiling} from "../lib/control/credit-history.ts";
test("credit history uses only matured schedule and unreversed confirmed repayments",()=>{
 const {s,reviewer,rp,tx}=fixture();assert.equal(repaymentHistory(s,"c").onTimePercent,null);
 const post=(t:ReturnType<typeof tx>)=>reviewTransaction(s,reviewer,rp,t.id,true,"",true);
 post(tx("release",94000,"HIST-REL"));const ac=s.servicing!.accounts[0];ac.dues[0].date=today;ac.dues[1].date=today;
 assert.equal(repaymentHistory(s,"c").onTimePercent,0);
 const first=tx("payment",60000,"HIST-PAY1");post(first);
 assert.equal(repaymentHistory(s,"c").onTimePercent,50);
 const end=tx("payment",60000,"HIST-PAY2");post(end);
 const h=repaymentHistory(s,"c");assert.equal(h.onTimePercent,100);assert.equal(h.settled,1);
 assert.equal(requestCeiling(s,"c").tier,"initial");assert.equal(repaymentHistory(s,"other").onTimePercent,null);
});

import {lateInterestDue,initialLateInterest} from "../lib/control/late-interest.ts";
test("late interest uses only overdue principal after grace, is non-compounding, and is allocated before contractual amounts",()=>{
 const {s,maker,reviewer,rp,mp,tx,data,a}=fixture(true);
 const post=(t:ReturnType<typeof tx>)=>reviewTransaction(s,reviewer,rp,t.id,true,"",true);
 post(tx("release",94000,"LATE-REL"));
 const ac=s.servicing!.accounts[0];
 const elapsed=Math.floor((Date.parse(today)-Date.parse(ac.dues[0].date))/86400000)-5;
 const late=elapsed*50; // 36.5% annual = 0.1% daily, 50,000 pesewas of overdue principal
 assert.ok(late>0);assert.equal(lateInterestDue(ac,today),late);assert.equal(outstanding(ac),120000+late);
 const p=tx("payment",late+20000,"LATE-PAY");
 assert.equal(accountMetrics(ac).totalDue,120000+late); // pending cannot alter balance
 post(p);assert.equal(p.lateInterestPesewas,late);assert.equal(p.interestPesewas,10000);assert.equal(p.principalPesewas,10000);assert.equal(p.lines!.reduce((n,l)=>n+l.debitPesewas-l.creditPesewas,0),0);assert.equal(outstanding(ac),100000);
 assert.equal(reportFor(s,reviewer,rp)!.servicing!.lateInterestReceived,late);
 assert.equal(customerView(s,s.customers[0]).loanAccounts[0].balance,100000);
 assert.equal(customerView(s,s.customers[0]).loanAccounts[0].lateInterest,0);
 assert.equal(repaymentHistory(s,"c").consistent,true);
 data.evidence.push({id:"late-correct",customerId:"c",applicationId:a.id,kind:"transaction-proof",mime:"application/pdf",size:10,createdAt:today,createdBy:maker.id});
 const reversal=createTransaction(s,maker,[...mp,"lending.reverse"],{id:a.id,kind:"reversal",amountPesewas:p.amountPesewas,date:today,method:"bank",reference:"LATE-CORRECT",evidenceId:"late-correct",reversesId:p.id,correctionReason:"External payment reversed",attested:true});
 post(reversal);assert.equal(outstanding(ac),120000+late);assert.equal(lateInterestDue(ac),late);assert.equal(reportFor(s,reviewer,rp)!.servicing!.lateInterestReceived,0);
});
test("late calculation keeps exact fractional carry and stops charging principal after payment",()=>{
 const {s,reviewer,rp,tx}=fixture();reviewTransaction(s,reviewer,rp,tx("release",94000,"CALC-REL").id,true,"",true);
 const ac=structuredClone(s.servicing!.accounts[0]);
 ac.releaseDate="2025-01-01";ac.dues[0].date="2025-02-01";ac.dues[1].date="2025-03-01";
 ac.lateInterest=initialLateInterest(ac.releaseDate,"36.5",2);
 assert.equal(lateInterestDue(ac,"2025-02-03"),0);
 assert.equal(lateInterestDue(ac,"2025-02-13"),500);
 const alloc=allocatePayment(ac,20500,true,"2025-02-13");assert.equal(alloc.penalty,500);assert.equal(alloc.principal,10000);ac.dues=alloc.dues;ac.lateInterest=alloc.lateInterest;
 assert.equal(lateInterestDue(ac,"2025-02-23"),400);
 assert.throws(()=>allocatePayment(ac,200000,true,"2025-02-23"),/exceeds/);
 assert.throws(()=>lateInterestDue(ac,"2025-02-12"),/before/);
});

test("settled loan corrections cannot reopen a deactivated customer or closed branch",()=>{
 const {s,maker,reviewer,rp,mp,tx,data,a}=fixture();
 const post=(t:ReturnType<typeof tx>)=>reviewTransaction(s,reviewer,rp,t.id,true,"",true);
 post(tx("release",94000,"ACTIVE-REL"));const payment=tx("payment",120000,"ACTIVE-PAY");post(payment);
 data.evidence.push({id:"active-correction",customerId:"c",applicationId:a.id,kind:"transaction-proof",mime:"application/pdf",size:10,createdAt:today,createdBy:maker.id});
 const input={id:a.id,kind:"reversal" as const,amountPesewas:payment.amountPesewas,date:today,method:"bank" as const,reference:"ACTIVE-CORRECT",evidenceId:"active-correction",reversesId:payment.id,correctionReason:"Approved external correction",attested:true};
 s.customers[0].active=false;
 assert.throws(()=>createTransaction(s,maker,[...mp,"lending.reverse"],input),/Restore the customer/);
 s.customers[0].active=true;
 const reversal=createTransaction(s,maker,[...mp,"lending.reverse"],input);
 s.customers[0].active=false;
 assert.throws(()=>post(reversal),/Restore the customer/);
 assert.equal(reversal.status,"pending");assert.equal(outstanding(s.servicing!.accounts[0]),0);
 s.customers[0].active=true;post(reversal);assert.equal(outstanding(s.servicing!.accounts[0]),120000);
});

test("new one-time and recurring late terms survive actual release, payment, and reversal",()=>{
 for(const mode of ["ONCE","RECURRING"] as const){
  const {s,maker,reviewer,rp,mp,tx,data,a,plan}=fixture(true);
  a.policy!.lateMode=mode;a.policy!.lateAnnualRatePercent="8";a.policy!.lateIntervalDays=mode==="RECURRING"?10:0;
  plan.revision=revisionOf(a);for(const d of data.issued)d.revision=revisionOf(a);
  const post=(t:ReturnType<typeof tx>)=>reviewTransaction(s,reviewer,rp,t.id,true,"",true);
  post(tx("release",94000,"MODE-REL-"+mode));
  const ac=s.servicing!.accounts[0];assert.equal(ac.lateInterest?.mode,mode);
  const elapsed=Math.max(0,Math.floor((Date.parse(today)-Date.parse(ac.dues[0].date))/86400000)-5);
  const expected=4000*(mode==="ONCE"?Math.min(1,elapsed):Math.floor(elapsed/10));
  assert.equal(lateInterestDue(ac,today),expected);
  const p=tx("payment",expected+20000,"MODE-PAY-"+mode);post(p);
  assert.equal(p.lateInterestPesewas,expected);assert.equal(p.principalPesewas,10000);assert.equal(lateInterestDue(ac,today),0);
  data.evidence.push({id:"mode-proof",customerId:"c",applicationId:a.id,kind:"transaction-proof",mime:"application/pdf",size:10,createdAt:today,createdBy:maker.id});
  const reversal=createTransaction(s,maker,[...mp,"lending.reverse"],{id:a.id,kind:"reversal",amountPesewas:p.amountPesewas,date:today,method:"bank",reference:"MODE-REVERSE-"+mode,evidenceId:"mode-proof",reversesId:p.id,correctionReason:"External payment reversed",attested:true});
  post(reversal);assert.equal(lateInterestDue(ac,today),expected);assert.equal(outstanding(ac),120000+expected);assert.equal(ac.lateInterest?.mode,mode);
 }
});


test("Super Administrator can confirm own external release, repayment and reconciliation; gates and exact balances remain",()=>{
 const {s,tx,data,a,mp,rp}=fixture(),admin=s.staff.find(x=>x.roleId==="super")!,p=[...mp,...rp,"finance.reconcile"];
 const release=tx("release",94000,"ADMIN-REL");release.createdBy=admin.id;
 assert.throws(()=>reviewTransaction(s,admin,p,release.id,true,"",false),/commissioned/);
 reviewTransaction(s,admin,p,release.id,true,"",true);assert.equal(release.reviewedBy,admin.id);
 assert.equal(outstanding(s.servicing!.accounts[0]),120000);
 data.evidence.push({id:"admin-proof",customerId:"c",applicationId:a.id,kind:"transaction-proof",mime:"application/pdf",size:10,createdAt:today,createdBy:admin.id});
 const payment=createTransaction(s,admin,p,{id:a.id,kind:"payment",amountPesewas:20000,date:today,method:"bank",reference:"ADMIN-PAY",evidenceId:"admin-proof",attested:true});
 reviewTransaction(s,admin,p,payment.id,true,"",true);assert.equal(payment.createdBy,admin.id);assert.equal(payment.reviewedBy,admin.id);assert.equal(outstanding(s.servicing!.accounts[0]),100000);
 assert.ok(s.audit.some(e=>e.actorId===admin.id&&e.detail.includes(payment.id)&&e.detail.includes("direct authorization")));
 data.evidence.push({id:"admin-recon",customerId:"c",applicationId:a.id,kind:"reconciliation-proof",mime:"application/pdf",size:10,createdAt:today,createdBy:admin.id});
 const r=createReconciliation(s,admin,p,{transactionId:payment.id,statementDate:today,statementReference:"ADMIN-STATEMENT",actualPesewas:20000,evidenceId:"admin-recon",note:"Statement matches"});
 reviewReconciliation(s,admin,p,r.id,true,"");assert.equal(r.status,"matched");assert.equal(r.reviewedBy,admin.id);assert.equal(r.createdBy,admin.id);assert.equal(outstanding(s.servicing!.accounts[0]),100000);
});
