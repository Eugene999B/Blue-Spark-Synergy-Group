import test from "node:test";
import assert from "node:assert/strict";
import {emptyState, type Staff} from "../lib/control/engine.ts";
import {legacySchedule,parseLegacyLoan,previewLegacyBatch,importLegacyBatch,postLegacyOpening,loanScheduleReport,type LegacyLoanInput} from "../lib/control/legacy-import.ts";
import {accountBound,customerView,portal,accountSetup} from "../lib/control/customer-portal.ts";
import {datedSchedule,outstanding} from "../lib/control/servicing.ts";
const admin={id:"admin",name:"Test Administrator",roleId:"super",status:"active",branchId:null} as Staff;
const row:LegacyLoanInput={reference:"OLD-SAMPLE-001",name:"Example Borrower",phone:"0550000123",alternatePhone:"0240000456",location:"Example Town",issuedOn:"2026-01-01",termMonths:1,frequency:"WEEKLY",firstDueDate:"2026-01-15",instalments:4,lastDueDate:"2026-02-05",principalPesewas:100000,repaymentPesewas:110001,regularInstalmentPesewas:27500,sourceRate:"10% for term",lienPercent:"10",lienHeldPesewas:10000,netReceivedPesewas:null,payments:[{date:"2026-01-16",amountPesewas:30000}],phoneAuthorized:true};
function fixture(){const s=emptyState();s.staff.push(admin);s.branches.push({id:"branch",name:"Example",code:"E",active:true});s.ledgerAccounts=([["cash","ASSET"],["principal","ASSET"],["fee","INCOME"],["interest","INCOME"],["collateral","LIABILITY"]] as const).map(([id,type])=>({id,code:id,name:id,type,active:true}));s.servicing={accounts:[],plans:[],transactions:[],mapping:{cash:"cash",principal:"principal",fee:"fee",interest:"interest",collateral:"collateral"}};return s;}
test("historical source dates and exact instalment totals are validated",()=>{const r=parseLegacyLoan(row);const dues=legacySchedule(r);assert.equal(dues.at(-1)?.paymentPesewas,27501);assert.equal(dues.reduce((n,d)=>n+d.principalPesewas,0),100000);assert.equal(dues.reduce((n,d)=>n+d.paymentPesewas,0),110001);assert.throws(()=>parseLegacyLoan({...row,lastDueDate:"2026-02-01"}),/Last repayment/);assert.throws(()=>parseLegacyLoan({...row,payments:[{date:"2025-12-20",amountPesewas:100}]}),/outside/);assert.throws(()=>parseLegacyLoan({...row,payments:[{date:"2099-01-01",amountPesewas:100}]}),/outside/);assert.throws(()=>parseLegacyLoan({...row,lienHeldPesewas:null as unknown as number}),/lien/);});
test("import preserves real historical chronology, records no new cash, and permits verified primary phone only",()=>{const s=fixture(),opts={attested:true,phoneAttested:true,postOpening:false,enabled:false};assert.throws(()=>importLegacyBatch(s,{...admin,roleId:"head"},[row],"branch",opts));assert.equal(previewLegacyBatch(s,admin,[row],"branch").ready,true);const [r]=importLegacyBatch(s,admin,[row],"branch",opts),ac=s.servicing!.accounts[0];assert.equal(r.pending,false);if(r.pending)throw Error("Unexpected pending record");assert.equal(ac.releaseDate,row.issuedOn);assert.equal(outstanding(ac),80001);assert.equal(ac.legacy?.netReceivedKnown,false);assert.equal(s.servicing!.transactions.length,1);assert.equal(s.servicing!.transactions[0].source,"legacy_import");assert.equal(s.servicing!.transactions[0].lines,undefined);assert.equal(s.journalDrafts?.length||0,0);assert.equal(s.customers[0].location,"Example Town");assert.equal(accountBound(s,s.customers[0]),true);assert.equal(customerView(s,s.customers[0]).loanAccounts[0].balance,80001);assert.equal(previewLegacyBatch(s,admin,[row],"branch").ready,false);assert.equal(previewLegacyBatch(s,admin,[{...row,reference:"OLD-NEW",name:"Other Example",phone:row.alternatePhone!}],"branch").ready,false);
 const view=portal(s),now=Date.now(),challenge={id:"challenge",phone:s.customers[0].phone,source:"test",intent:"activate",issuedAt:now,expiresAt:now+10000,hash:"",attempts:0,status:"verified",proofHash:"proof"} as const;view.challenges.push({...challenge});accountSetup(s,view.challenges[0],"fake-hash",{name:"",branchId:"",consent:true},now);assert.equal(view.accounts[0].customerId,r.customerId);
 const report=loanScheduleReport(s,ac);assert.equal(report.rowCount,4);assert.equal(report.metrics.find(x=>x.label==="Balance due")?.value,80001);assert.ok(report.charts.length>0);
 assert.throws(()=>postLegacyOpening(s,admin,ac,false));postLegacyOpening(s,admin,ac,true);assert.ok(ac.legacy?.openingPostedAt);const j=s.journalDrafts!.at(-1)!;assert.equal(j.migrationOpening,true);assert.equal(j.lines.reduce((n,l)=>n+l.debitPesewas-l.creditPesewas,0),0);assert.ok(j.lines.every(l=>l.accountId!=="cash"&&l.accountId!=="interest"));assert.throws(()=>postLegacyOpening(s,admin,ac,true));
 const a=s.applications[0];assert.deepEqual(datedSchedule(a,"2026-01-01","2026-01-15").map(d=>d.date),legacySchedule(row).map(d=>d.date));assert.throws(()=>datedSchedule(a,"2026-01-01","2025-12-31"));});
test("unconfirmed source records remain private drafts without balances, transactions or customer access",()=>{
 const s=fixture(),draft={...row,pendingReview:true,phoneAuthorized:false,issuedOn:"2026-02-10",reviewNotes:"Auditor is confirming the issue date."};
 const opts={attested:true,phoneAttested:true,postOpening:false,enabled:false};
 const result=importLegacyBatch(s,admin,[draft],"branch",opts);
 assert.equal(result[0].pending,true);assert.equal(s.customers.length,0);assert.equal(s.servicing!.accounts.length,0);assert.equal(s.servicing!.transactions.length,0);assert.equal(s.legacyDrafts!.length,1);
 assert.equal(previewLegacyBatch(s,admin,[{...draft,pendingReview:false}],"branch").ready,false);
 const confirmed={...row,pendingReview:false,reviewNotes:"Confirmed by auditor."};
 const final=importLegacyBatch(s,admin,[confirmed],"branch",opts);assert.equal(final[0].pending,false);assert.equal(s.legacyDrafts!.length,0);assert.equal(s.customers.length,1);assert.equal(s.servicing!.accounts.length,1);
});
test("historical net cash includes separately confirmed previous-loan credit without making a new cash transaction",()=>{
 const s=fixture(),r={...row,processingFeePesewas:4000,priorLoanCreditPesewas:5000,netReceivedPesewas:91000};
 const opts={attested:true,phoneAttested:true,postOpening:true,enabled:true};
 assert.throws(()=>parseLegacyLoan({...r,netReceivedPesewas:92000}),/reconcile/);
 importLegacyBatch(s,admin,[r],"branch",opts);assert.equal(s.applications[0].price?.netBeforeOldLoanPesewas,86000);assert.equal(s.servicing!.accounts[0].receivedPesewas,91000);
 assert.equal(customerView(s,s.customers[0]).loanAccounts[0].priorLoanCredit,5000);
 assert.ok(s.journalDrafts!.every(j=>j.lines.every(l=>l.accountId!=="cash"&&l.accountId!=="fee")));
 assert.equal(s.servicing!.transactions.some(t=>t.kind==="release"),false);
});
test("account export contains actual payment dates, native Excel charts and a valid PDF",async()=>{
 const {renderReport}=await import("../lib/control/export-formats.ts"),{default:JSZip}=await import("jszip"),{PDFDocument}=await import("pdf-lib");
 const s=fixture();importLegacyBatch(s,admin,[row],"branch",{attested:true,phoneAttested:true,postOpening:false,enabled:false});
 const packet=loanScheduleReport(s,s.servicing!.accounts[0]);assert.equal(packet.rows[0][packet.columns.findIndex(c=>c.id==="paymentDates")],"2026-01-16");
 const book=await renderReport(packet,"xlsx"),zip=await JSZip.loadAsync(book.bytes);
 assert.ok(zip.file("xl/charts/chart1.xml"));assert.ok(zip.file("xl/charts/chart2.xml"));assert.match(await zip.file("xl/worksheets/sheet2.xml")!.async("string"),/Actual payment date/);
 const pdf=await renderReport(packet,"pdf");assert.ok((await PDFDocument.load(pdf.bytes)).getPageCount()>0);
 for(const format of ["csv","docx"] as const)assert.ok((await renderReport(packet,format)).bytes.length>100);
});
