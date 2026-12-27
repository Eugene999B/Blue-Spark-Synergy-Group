/**
 * Blue Spark export registry.
 * NOTE: Every row is deterministic, synthetic DEMO data. No database or personal data access.
 * Production source adapters will require authenticated, branch-scoped queries and audited jobs.
 */
export type Cell = string | number;
export type RecordRow = Record<string, Cell>;
export type Column = { key: string; label: string; type: "text" | "money" | "number" | "date" };
export type Dataset = {
  id: string; title: string; description: string; group: string;
  columns: Column[]; rows: RecordRow[]; dateField: string;
};
export type ExportFormat = "xlsx" | "pdf" | "docx" | "csv" | "zip";
export type ExportRequest = {scope: string; branch: string; from: string; to: string; format: ExportFormat};
export const BRANCHES = ["Kumasi Central", "Adum", "Tafo", "Sunyani"] as const;
export const GROUPS = ["Portfolio", "Customers", "Treasury", "Risk & compliance", "Operations"] as const;
export const PACKS = [
  {id:"all",title:"Complete Business Archive",short:"The full Blue Spark reporting library",category:"Flagship",description:"All business registers and oversight schedules, bundled with a board summary and a machine-readable manifest."},
  {id:"board",title:"Executive Board Pack",short:"Head Office intelligence",category:"Leadership",description:"Portfolio position, branch comparison, collections, risks, approvals and exception register."},
  {id:"credit",title:"Credit & Portfolio Pack",short:"Full lending lifecycle",category:"Lending",description:"Applications, active loans, schedules, guarantors, collateral, arrears and disbursements."},
  {id:"treasury",title:"Treasury & Reconciliation",short:"Money movements and controls",category:"Finance",description:"Collections, cashbook, daily balancing, collateral exposure, disbursements and financial exceptions."},
  {id:"compliance",title:"Compliance Evidence Pack",short:"Internal audit and follow-up",category:"Controls",description:"Approval history, audit events, overdue positions, document register, SMS activity and exceptions."},
] as const;

const columns=(...specs:[string,string,Column["type"]][]):Column[]=>specs.map(([key,label,type])=>({key,label,type}));
const c={
  id:["id","Reference","text"] as [string,string,Column["type"]],
  branch:["branch","Branch","text"] as [string,string,Column["type"]],
  date:["date","Business date","date"] as [string,string,Column["type"]],
  amount:["amount","Amount (GHS)","money"] as [string,string,Column["type"]],
  status:["status","Status","text"] as [string,string,Column["type"]],
};
const iso=(d:Date)=>d.toISOString().slice(0,10);
const addDays=(date:string,n:number)=>{const d=new Date(date+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return iso(d)};
const asGhs=(minor:number)=>Math.round(minor)/100;
const round2=(n:number)=>Math.round(n*100)/100;
const range=(n:number)=>Array.from({length:n},(_,i)=>i);
const startDate="2026-01-08";
type Loan={id:string; customerId:string; name:string; branch:string; date:string; amount:number; rate:number; months:number; outstanding:number; status:string; industry:string; officer:string};
const loanRows:Loan[]=range(36).map(i=>{
  const amount=asGhs((400000+(i%9)*125000+(i%4)*35000));
  const outstanding=round2(amount*(0.2+((i*7)%9)/13));
  return {id:"BS-DEMO-"+String(i+1).padStart(5,"0"),customerId:"CUST-DEMO-"+String(i+1).padStart(4,"0"),
    name:"Demo Customer "+String(i+1).padStart(3,"0"),branch:BRANCHES[i%4],
    date:addDays(startDate,i*8),amount,rate:[18,21,24,26][i%4],months:[2,3,4,6][i%4],
    outstanding:Math.min(outstanding,amount),status:["Active","Active","Active","Closed","In arrears","Active"][i%6],
    industry:["Retail","Transport","Trading","Agri-business","Services","Food"][i%6],
    officer:"Demo Officer "+String((i%8)+1).padStart(2,"0")};
});
const customers=loanRows.map((l,i)=>({id:l.customerId,branch:l.branch,date:addDays(l.date,-7),customer:l.name,
    customerType:i%3===0?"Sole trader":"Micro business",industry:l.industry,phone:"Masked / sample only",
    kyc:i%8===0?"Review required":"Demo verified",loanCount:1,exposure:l.outstanding}));
const guarantors=loanRows.map((l,i)=>({id:"GUA-DEMO-"+String(i+1).padStart(4,"0"),branch:l.branch,date:addDays(l.date,-6),
  loan:l.id,customer:l.name,guarantor:"Demo Guarantor "+String(i+1).padStart(3,"0"),
  relation:["Business associate","Relative","Colleague"][i%3],contact:"Masked / sample only",verification:i%6===0?"Pending":"Verified (demo)"}));
const applicationRows=loanRows.map((l,i)=>({id:"APP-"+l.id,branch:l.branch,date:addDays(l.date,-5),customer:l.name,amount:l.amount,purpose:l.industry+" working capital",term:l.months,frequency:"Weekly",stage:i%6===3?"Approved and closed":"Approved (demo)",officer:l.officer}));
const approvalRows=loanRows.flatMap((l,i)=>[
  {id:"BM-"+l.id,branch:l.branch,date:addDays(l.date,-3),loan:l.id,step:"Branch Manager",decision:"Recommended",approver:"Demo Manager "+(i%4+1)},
  {id:"HO-"+l.id,branch:l.branch,date:addDays(l.date,-1),loan:l.id,step:"Head Office",decision:"Approved",approver:"Demo HO Reviewer "+(i%3+1)}
]);
const disbursements=loanRows.map((l,i)=>({id:"DIS-"+l.id,branch:l.branch,date:l.date,loan:l.id,method:["MoMo","Bank transfer","Cash"][i%3],amount:l.amount,reference:"DEMO-REF-"+(2000+i),reconciled:i%7===0?"Review":"Matched"}));
const repaymentSchedule=loanRows.flatMap(l=>range(Math.min(l.months*4,16)).map(i=>({id:"S-"+l.id+"-"+(i+1),branch:l.branch,date:addDays(l.date,7*(i+1)),loan:l.id,instalment:i+1,due:round2(l.amount*1.05/(l.months*4)),balance:Math.max(0,round2(l.amount*(1-(i+1)/(l.months*4))))})));
const repayments=loanRows.flatMap((l,i)=>range(4+(i%5)).map(j=>({id:"PAY-DEMO-"+(i+1)+"-"+(j+1),branch:l.branch,date:addDays(l.date,7*(j+1)),loan:l.id,
  channel:["Cash","MoMo","Bank","Cheque"][((i+j)%4)],amount:round2(l.amount/(l.months*4)),
  receipt:"REC-DEMO-"+(i+1)+"-"+(j+1),status:(i+j)%11===0?"Pending clearance":"Posted (demo)"})));
const arrears=loanRows.filter((_,i)=>i%4===0||i%6===4).map((l,i)=>({id:"ARR-"+l.id,branch:l.branch,date:addDays(l.date,28),loan:l.id,customer:l.name,
  daysLate:7+(i%6)*4,due:round2(l.amount/10),outstanding:l.outstanding,bucket:["1–30 days","31–60 days","61–90 days"][i%3],
  followUp:i%3===0?"Promise to pay":"Follow-up scheduled"}));
const collateral=loanRows.map((l,i)=>({id:"COL-"+l.id,branch:l.branch,date:l.date,loan:l.id,type:i%4===0?"Cash + asset":"Cash collateral",
  held:round2(l.amount*.1),applied:i%7===0?round2(l.amount*.02):0,refunded:i%6===3?round2(l.amount*.1):0,
  current:round2(l.amount*.1-(i%7===0?l.amount*.02:0)-(i%6===3?l.amount*.1:0))}));
const cashbook=repayments.map((r,i)=>({id:"CB-"+r.id,branch:r.branch,date:r.date,reference:r.receipt,channel:r.channel,
  direction:"Collection",amount:r.amount,matching:r.status==="Pending clearance"?"Pending":"Matched",
  cashier:"Demo Cashier "+((i%4)+1)}));
const recon=BRANCHES.flatMap((branch,k)=>range(8).map(i=>{
  const date=addDays(startDate,30*i);
  const expected=round2(3600+(k*800)+(i*160));const variance=i%6===0?15.25:0;
  return {id:"REC-"+k+"-"+i,branch,date,channel:["Cash","MoMo","Bank","Cheque"][i%4],expected,actual:round2(expected-variance),
    variance:round2(variance),result:variance?"Investigation required":"Balanced",reviewer:"Demo Treasury"}
}));
const branches=BRANCHES.map((branch,i)=>{
 const loans=loanRows.filter(l=>l.branch===branch);const volume=round2(loans.reduce((s,l)=>s+l.amount,0));return {id:"BR-"+(i+1),branch,date:"2026-12-27",
    loanAccounts:loans.length,disbursed:volume,outstanding:round2(loans.reduce((s,l)=>s+l.outstanding,0)),
    collections:round2(repayments.filter(r=>r.branch===branch).reduce((s,r)=>s+r.amount,0)),staff:5+i,exceptionCount:recon.filter(x=>x.branch===branch&&x.variance>0).length}
});
const loanProducts=range(4).map(i=>({id:"PROD-"+(i+1),branch:"Head Office",date:"2026-01-01",
  product:["Working capital","Market trader","Growth","Seasonal"][i],method:i===0?"Flat":"Reducing",
  annualRate:[18,21,24,26][i],maxMonths:[3,4,6,6][i],repayment:"Weekly",policy:"Illustrative · not approved"}));
const sms=repayments.filter((_,i)=>i%3===0).map((r,i)=>({id:"SMS-"+r.id,branch:r.branch,date:r.date,category:["Receipt reminder","Payment notification","Follow-up"][i%3],loan:r.loan,
  destination:"Masked (sample)",state:["Simulated","Queued simulation","Simulated"][i%3],segments:1}));
const documents=loanRows.flatMap((l,i)=>[
  {id:"DOC-ID-"+(i+1),branch:l.branch,date:addDays(l.date,-7),loan:l.id,document:"Demo ID verification record",storage:"No file stored",status:"Sample only"},
  {id:"DOC-AGR-"+(i+1),branch:l.branch,date:l.date,loan:l.id,document:"Loan agreement placeholder",storage:"No file stored",status:"Not issued"}
]);
const audit=approvalRows.map((a,i)=>({id:"EVT-"+a.id,branch:a.branch,date:a.date,module:"Approvals",action:a.decision,
 actor:a.approver,reference:a.loan,evidence:"Synthetic event · no live audit record"})).concat(
 repayments.filter((_,i)=>i%5===0).map(r=>({id:"EVT-"+r.id,branch:r.branch,date:r.date,module:"Collections",action:"Demo payment event",
 actor:"Demo Cashier",reference:r.loan,evidence:"Synthetic event · no live audit record"}))
);
const exceptions=recon.filter(r=>r.variance>0).map((r,i)=>({id:"EXC-"+r.id,branch:r.branch,date:r.date,category:"Reconciliation variance",
  reference:r.id,severity:i%3===0?"High":"Medium",amount:r.variance,owner:"Demo Treasury",state:"Open (demo)"}));
const integrity=loanRows.map((l,i)=>({id:"CTRL-"+l.id,branch:l.branch,date:l.date,control:"Schedule total equals contracted repayment",
  source:l.id,expected:round2(l.amount*1.05),recorded:round2(l.amount*1.05),difference:0,result:"Passed (synthetic)"}));
const mk=(id:string,title:string,description:string,group:string,cols:Column[],rows:RecordRow[],dateField="date"):Dataset=>({id,title,description,group,columns:cols,rows,dateField});
export const DATASETS: Dataset[]=[
 mk("portfolio","Loan portfolio register","Loans, principal, annual rates, terms and current exposure.","Portfolio",columns(c.id,c.branch,c.date,["customer","Customer","text"],["principal","Principal (GHS)","money"],["annualRate","Annual %","number"],["months","Term · months","number"],["outstanding","Outstanding (GHS)","money"],c.status),loanRows.map(l=>({id:l.id,branch:l.branch,date:l.date,customer:l.name,principal:l.amount,annualRate:l.rate,months:l.months,outstanding:l.outstanding,status:l.status}))),
 mk("applications","Applications register","Purpose, terms, preparation stage and responsible officer.","Portfolio",columns(c.id,c.branch,c.date,["customer","Customer","text"],c.amount,["purpose","Purpose","text"],["term","Term months","number"],["frequency","Frequency","text"],["stage","Stage","text"],["officer","Officer","text"]),applicationRows),
 mk("approvals","Approval decision trail","Maker-checker stages, responsible reviewers and decision evidence.","Risk & compliance",columns(c.id,c.branch,c.date,["loan","Loan","text"],["step","Stage","text"],["decision","Decision","text"],["approver","Reviewed by (demo)","text"]),approvalRows),
 mk("customers","Customer intelligence register","Anonymized demonstration of customer identity and business data.","Customers",columns(c.id,c.branch,c.date,["customer","Customer","text"],["customerType","Type","text"],["industry","Business","text"],["phone","Contact","text"],["kyc","KYC state","text"],["loanCount","Loans","number"],["exposure","Exposure (GHS)","money"]),customers),
 mk("guarantors","Guarantor linkage register","Cross-reference between borrowers, guarantors and verification.","Customers",columns(c.id,c.branch,c.date,["loan","Loan","text"],["customer","Customer","text"],["guarantor","Guarantor","text"],["relation","Relationship","text"],["contact","Contact","text"],["verification","Verification","text"]),guarantors),
 mk("disbursements","Disbursement register","Payment channel, reference, release date and bank match.","Treasury",columns(c.id,c.branch,c.date,["loan","Loan","text"],["method","Channel","text"],c.amount,["reference","Payment reference","text"],["reconciled","Reconciled","text"]),disbursements),
 mk("schedules","Repayment schedule ledger","Weekly due dates, contractual instalments and running balances.","Portfolio",columns(c.id,c.branch,c.date,["loan","Loan","text"],["instalment","Instalment #","number"],["due","Due (GHS)","money"],["balance","Running principal (GHS)","money"]),repaymentSchedule),
 mk("repayments","Collections and receipts","Cash, MoMo, bank and cheque collections with receipt evidence.","Treasury",columns(c.id,c.branch,c.date,["loan","Loan","text"],["channel","Channel","text"],c.amount,["receipt","Receipt","text"],c.status),repayments),
 mk("arrears","Arrears and follow-up","Aging, late days, collection priorities and follow-up status.","Risk & compliance",columns(c.id,c.branch,c.date,["loan","Loan","text"],["customer","Customer","text"],["daysLate","Days late","number"],["due","Overdue (GHS)","money"],["outstanding","Outstanding (GHS)","money"],["bucket","Aging","text"],["followUp","Next action","text"]),arrears),
 mk("collateral","Collateral liability register","Cash collateral received, applied, refunded and held.","Treasury",columns(c.id,c.branch,c.date,["loan","Loan","text"],["type","Security type","text"],["held","Received (GHS)","money"],["applied","Applied (GHS)","money"],["refunded","Refunded (GHS)","money"],["current","Balance held (GHS)","money"]),collateral),
 mk("cashbook","Collection cashbook","Channel movements with receipts, reconciliations and cashiers.","Treasury",columns(c.id,c.branch,c.date,["reference","Reference","text"],["channel","Channel","text"],["direction","Movement","text"],c.amount,["matching","Matching","text"],["cashier","Cashier","text"]),cashbook),
 mk("reconciliation","Reconciliation exceptions","Expected vs recorded collections, variance and ownership.","Treasury",columns(c.id,c.branch,c.date,["channel","Channel","text"],["expected","Expected (GHS)","money"],["actual","Recorded (GHS)","money"],["variance","Variance (GHS)","money"],["result","Result","text"],["reviewer","Reviewer","text"]),recon),
 mk("branches","Branch performance scorecard","Office-by-office volume, portfolio, collections and exceptions.","Portfolio",columns(c.id,c.branch,c.date,["loanAccounts","Loans","number"],["disbursed","Disbursed (GHS)","money"],["outstanding","Outstanding (GHS)","money"],["collections","Collections (GHS)","money"],["staff","Staff","number"],["exceptionCount","Exceptions","number"]),branches),
 mk("products","Loan product configuration","Illustrative product rules and terms — not approved policies.","Operations",columns(c.id,c.branch,c.date,["product","Product","text"],["method","Interest method","text"],["annualRate","Annual %","number"],["maxMonths","Max months","number"],["repayment","Frequency","text"],["policy","Policy status","text"]),loanProducts),
 mk("sms","SMS message evidence","Simulated notices, message states and communication activity.","Operations",columns(c.id,c.branch,c.date,["category","Template","text"],["loan","Loan","text"],["destination","Destination","text"],["state","Delivery","text"],["segments","Segments","number"]),sms),
 mk("documents","Document inventory","Document requirements and their current placeholder status.","Risk & compliance",columns(c.id,c.branch,c.date,["loan","Loan","text"],["document","Document","text"],["storage","Storage","text"],c.status),documents),
 mk("audit","System activity trail","Synthetic events demonstrating intended audit exports.","Risk & compliance",columns(c.id,c.branch,c.date,["module","Module","text"],["action","Action","text"],["actor","Actor","text"],["reference","Reference","text"],["evidence","Evidence","text"]),audit),
 mk("exceptions","Exceptions and investigations","Outstanding reconciliation/control cases with owners.","Risk & compliance",columns(c.id,c.branch,c.date,["category","Category","text"],["reference","Reference","text"],["severity","Severity","text"],c.amount,["owner","Owner","text"],["state","State","text"]),exceptions),
 mk("integrity","Financial integrity checklist","Reconciliation control outcomes and expected/actual comparisons.","Risk & compliance",columns(c.id,c.branch,c.date,["control","Check","text"],["source","Source","text"],["expected","Expected (GHS)","money"],["recorded","Actual (GHS)","money"],["difference","Difference (GHS)","money"],["result","Result","text"]),integrity)
];
const byPack:Record<string,string[]>={
 all:DATASETS.map(d=>d.id),
 board:["portfolio","branches","repayments","arrears","approvals","exceptions","integrity"],
 credit:["portfolio","applications","customers","guarantors","approvals","disbursements","schedules","arrears","collateral"],
 treasury:["disbursements","repayments","cashbook","reconciliation","collateral","branches","exceptions"],
 compliance:["approvals","audit","arrears","documents","sms","exceptions","integrity"]
};
export function buildSelection(input:ExportRequest):{datasets:Dataset[];title:string;filteredLoanCount:number;totalExposure:number;totalDisbursed:number;totalCollections:number;filters:ExportRequest}{
 if(!["xlsx","pdf","docx","csv","zip"].includes(input.format))throw new Error("Unsupported export format");
 if(input.branch!=="ALL"&&!BRANCHES.includes(input.branch as typeof BRANCHES[number]))throw new Error("Unknown branch");
 for(const day of [input.from,input.to]){if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||iso(new Date(day+"T00:00:00Z"))!==day)throw new Error("Use valid ISO calendar dates");}
 if(input.from>input.to)throw new Error("Start date must be before or equal to the end date");
 if(input.from<"2025-01-01"||input.to>"2030-12-31")throw new Error("Date range outside supported demonstration period");
 const ids=byPack[input.scope]|| (DATASETS.some(d=>d.id===input.scope)?[input.scope]:undefined);
 if(!ids)throw new Error("Unknown report pack");
 const datasets=ids.map(id=>DATASETS.find(d=>d.id===id)!).map(d=>({...d,rows:d.rows.filter(r=>
    (input.branch==="ALL"||r.branch===input.branch) &&
    typeof r[d.dateField]==="string" && r[d.dateField]>=input.from && r[d.dateField]<=input.to
 )}));
 const loanScope=loanRows.filter(l=>(input.branch==="ALL"||l.branch===input.branch)&&l.date>=input.from&&l.date<=input.to);
 const receiptScope=repayments.filter(r=>(input.branch==="ALL"||r.branch===input.branch)&&r.date>=input.from&&r.date<=input.to);
 const title=PACKS.find(p=>p.id===input.scope)?.title||DATASETS.find(d=>d.id===input.scope)?.title||"Business export";
 return {datasets,title,filteredLoanCount:loanScope.length,totalExposure:round2(loanScope.reduce((s,l)=>s+l.outstanding,0)),
   totalDisbursed:round2(loanScope.reduce((s,l)=>s+l.amount,0)),
   totalCollections:round2(receiptScope.reduce((s,r)=>s+r.amount,0)),filters:input};
}
export function catalogResponse(){
 return {demo:true,groups:GROUPS,branches:BRANCHES,packs:PACKS,
  datasets:DATASETS.map(({id,title,description,group,rows})=>({id,title,description,group,records:rows.length})),
  formats:[{id:"xlsx",title:"Excel",description:"Styled workbook with filters and multiple worksheets"},
   {id:"pdf",title:"PDF",description:"Print-ready board report with pagination"},
   {id:"docx",title:"Word",description:"Editable company-branded report"},
   {id:"csv",title:"CSV",description:"Plain row data for analysis and import"},
   {id:"zip",title:"Master archive",description:"All formats, CSV registers and manifest"}],
  warning:"ALL VALUES ARE SYNTHETIC DEMONSTRATION DATA. NO REAL BUSINESS RECORDS ARE CONNECTED."};
}
