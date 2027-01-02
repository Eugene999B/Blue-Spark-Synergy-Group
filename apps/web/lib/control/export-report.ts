import {loanTypes,lateTermsLabel} from "./engine.ts";
import type {ControlState,Staff,Permission} from "./engine.ts";
import {scopeFor,statusNames,smsRows,reportingAllowed} from "./reporting.ts";
import {accountMetrics} from "./loan-metrics.ts";
import {isSyntheticId,containsSyntheticId} from "./test-data.ts";
import {financialReport,reportDate} from "./financial-statements.ts";
import {canBuildReport,reportDefinitions,dayNow,type ReportFilter,type ReportKind,type ReportPacket,type Column,type Cell,type Metric,type ChartData} from "./export-model.ts";
type Row={v:Record<string,Cell>;date?:string;branch?:string|null;status?:string;category:string;test:boolean};
const title=(s:string)=>s.replace(/_/g," ").replace(/^./,c=>c.toUpperCase());
const c=(id:string,label:string,type:Column["type"]="text",wide=false):Column=>({id,label,type,wide});
const ref=c("ref","Reference","text",true),branch=c("branch","Branch"),date=c("date","Date","date"),status=c("status","Status"),money=(id:string,label:string)=>c(id,label,"money");
const appColumns=[ref,c("customer","Customer ref","text",true),branch,date,status,c("product","Product","text",true),c("term","Term (months)","count"),c("rate","Interest rate","percent"),c("basis","Interest basis"),c("frequency","Repayment frequency"),c("overdueTerms","Overdue terms","text",true),money("principal","Principal"),money("interest","Interest"),money("fee","Fee"),money("collateral","Collateral"),money("net","Net cash"),money("repayment","Repayment")];
const txColumns=[ref,c("application","Application ref","text",true),branch,date,c("status","Transaction type"),c("method","Method"),money("amount","Amount"),money("principal","Principal"),money("interest","Interest"),money("late","Late interest"),c("external","External reference","text",true),c("prepared","Prepared by"),c("reviewed","Reviewed by"),c("reverses","Reverses","text",true),c("reversed","Reversed by","text",true)];
export const reportColumns:Record<ReportKind,Column[]>={
 portfolio:[branch,c("status","Stage"),c("count","Loan files","count"),money("principal","Requested principal")],
 applications:appColumns,
 "loan-accounts":[ref,c("application","Application ref","text",true),branch,c("date","Release date","date"),status,money("net","Net cash released"),money("principal","Principal outstanding"),money("balance","Contract balance"),money("late","Late interest due"),money("due","Total due"),money("collateral","Collateral held")],
 arrears:[ref,branch,c("date","Release date","date"),status,c("asOf","As of","date"),money("principal","Principal outstanding"),money("balance","Contract balance"),money("overdue","Overdue"),money("late","Late interest due"),c("days","Days past due","count"),money("today","Due today"),money("week","Due next 7 days")],
 repayments:txColumns,disbursements:txColumns,"loan-transactions":txColumns,
 "posted-ledger":[ref,branch,date,c("status","Transaction type"),c("account","Account"),money("debit","Debit"),money("credit","Credit"),c("reviewed","Reviewed by")],
 journals:[ref,branch,date,c("description","Description","text",true),status,c("account","Account"),money("debit","Debit"),money("credit","Credit"),c("posted","Posted by"),c("source","Source reference","text",true),c("reverses","Reverses","text",true),c("reversed","Reversed by","text",true)],
 reconciliation:[ref,branch,c("date","Transaction date","date"),status,money("amount","Transaction amount"),money("actual","Statement amount"),money("difference","Difference"),c("statementDate","Statement date","date"),c("statement","Statement reference","text",true),c("prepared","Prepared by"),c("reviewed","Reviewed by")],
 collections:[c("application","Application ref","text",true),branch,c("status","Outcome"),c("date","Recorded","datetime"),c("next","Next follow-up","date"),money("promised","Promised amount"),c("prepared","Recorded by")],
 products:[c("code","Code"),c("name","Product name","text",true),c("version","Version","count"),status,c("rate","Rate","percent"),c("basis","Rate basis"),c("method","Interest method"),c("frequency","Repayment frequency"),c("min","Min months","count"),c("max","Max months","count"),c("late","Late annual rate","percent"),c("grace","Grace days","count"),c("guarantors","Min guarantors","count")],
 customers:[ref,branch,c("date","Registered","date"),status,c("kyc","Verification")],
 "financial-statements":[c("code","Account code"),c("name","Account","text",true),c("type","Classification"),money("opening","Opening net debit"),money("debit","Period debit"),money("credit","Period credit"),money("closing","Closing net debit")],
 accounts:[c("code","Account code"),c("name","Account name","text",true),c("type","Classification"),status],
 staff:[c("name","Name","text",true),c("role","Role"),branch,status],
 audit:[c("date","Timestamp","datetime"),c("actor","Actor reference","text",true),c("action","Action","text",true),c("detail","Detail","text",true)],
 sms:[c("type","Message type"),c("phone","Masked mobile"),c("date","Requested / updated","datetime"),c("expires","Expires","datetime"),status]
};
function text(value:unknown):Cell{return typeof value==="string"?value:typeof value==="number"&&Number.isFinite(value)?value:typeof value==="boolean"?value:null;}
const asDay=(s:unknown)=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(0,10):undefined;
function signed(value:number,reverse:boolean){return reverse?-Math.abs(value):value;}
function sum(rows:Row[],id:string){let n=0;for(const r of rows){const value=r.v[id];if(typeof value==="number"){n+=value;if(!Number.isSafeInteger(n))throw Error("Report exceeds safe currency precision.");}}return n;}
function histogram(rows:Row[],key:(r:Row)=>string,title:string):ChartData{
 const a=new Map<string,number>();for(const r of rows){const k=key(r);a.set(k,(a.get(k)||0)+1);}
 const values=[...a].sort((x,y)=>y[1]-x[1]||x[0].localeCompare(y[0])),points=values.slice(0,7).map(([label,value])=>({label,value}));if(values.length>7)points.push({label:"Other",value:values.slice(7).reduce((n,x)=>n+x[1],0)});
 return {title,unit:"count",points};
}
export function buildReport(s:ControlState,staff:Staff,p:Permission[],raw:Record<string,unknown>,now=new Date()):ReportPacket{
 const kind=String(raw.kind||"");
 if(staff.status!=="active"||staff.mustChangePassword||!canBuildReport(kind,p,staff.roleId))throw Error("Report access denied.");
 const def=reportDefinitions[kind],all=reportColumns[kind],canScope=scopeFor(staff,p),today=now.toISOString().slice(0,10);
 const from=typeof raw.from==="string"?raw.from:"",to=typeof raw.to==="string"?raw.to:"",branchId=String(raw.branchId||"all"),selectedStatus=String(raw.status||"all"),query=String(raw.query||"").trim(),source=String(raw.source||"all");
 if(!["all","real","test"].includes(source)||query.length>100||selectedStatus.length>80)throw Error("Invalid report filters.");
 if(!def.dateBasis&&(from||to))throw Error("This register does not have historical dates.");
 if(from)reportDate(from);if(to)reportDate(to);if(from&&to&&from>to||to&&to>today||from&&from>today)throw Error("Choose a valid date range ending no later than today.");
 if(branchId!=="all"&&(!def.branch||(branchId==="head-office"?kind!=="staff"||!canScope(null):!canScope(branchId)||!s.branches.some(b=>b.id===branchId))))throw Error("Branch access denied.");
 if(selectedStatus!=="all"&&!def.statuses.includes(selectedStatus))throw Error("Choose a valid report status.");
 if(raw.columns!==undefined&&(!Array.isArray(raw.columns)||raw.columns.length===0||raw.columns.length>all.length||raw.columns.some(id=>typeof id!=="string"||!all.some(col=>col.id===id))||new Set(raw.columns).size!==raw.columns.length))throw Error("Choose valid report columns.");
 const columns=raw.columns===undefined?all:all.filter(col=>(raw.columns as string[]).includes(col.id));
 const branchName=(id:string|null|undefined)=>id?s.branches.find(b=>b.id===id)?.name||id:"Head Office";
 const staffName=(id:string|null|undefined)=>id?s.staff.find(a=>a.id===id)?.name||id:null;
 const productName=(id:string)=>loanTypes(s).find(x=>x.id===id)?.name||s.products.find(x=>x.id===id)?.name||id;
 const accounts=s.servicing?.accounts||[],transactions=s.servicing?.transactions||[],released=new Map(accounts.map(a=>[a.applicationId,a]));
 const inBranch=(id:string|null)=>canScope(id)&&(branchId==="all"||(branchId==="head-office"?id===null:branchId===id));
 const testFilter=(test:boolean)=>source==="all"||(source==="test")===test;
 const rows:Row[]=[];
 const add=(v:Record<string,unknown>,meta:{date?:string;branch?:string|null;status?:string;category?:string;test:boolean})=>{
  const values=Object.fromEntries(Object.entries(v).map(([k,value])=>[k,text(value)]));
  const day=asDay(meta.date);if(!testFilter(meta.test)||(def.branch&&(!inBranch(meta.branch??null)))||selectedStatus!=="all"&&meta.status!==selectedStatus||((from||to)&&(!day||from&&day<from||to&&day>to)))return;
  if(query&&!Object.values(values).some(v=>String(v??"").toLowerCase().includes(query.toLowerCase())))return;
  rows.push({v:values,date:day,branch:meta.branch,status:meta.status,category:meta.category||meta.status||"Records",test:meta.test});
 };
 let metrics:Metric[]=[],charts:ChartData[]=[],notes=[def.notes||""],financial=false;
 const total=(label:string,id:string):Metric=>({label,value:sum(rows,id),type:"money"});
 const applicationStatus=(a:ControlState["applications"][number])=>{const ac=released.get(a.id);return ac?accountMetrics(ac,today).totalDue===0?"Settled account":"Released account":statusNames[a.status]||title(a.status);};
 const txStatus=(kind:string)=>({release:"Release",payment:"Repayment",collateral_return:"Collateral return",reversal:"Reversal"}[kind]||title(kind));
 switch(kind){
 case "portfolio":case "applications":{
  for(const a of s.applications){if(!canScope(a.branchId)||kind==="applications"&&p.includes("lending.originate")&&!p.includes("lending.branch_review")&&!p.includes("lending.head_office")&&a.originatedBy!==staff.id)continue;
   const st=applicationStatus(a);add({ref:a.id,customer:a.customerId,branch:branchName(a.branchId),date:asDay(a.createdAt),status:st,product:a.policy?.name||productName(a.productId),term:a.termMonths,rate:a.policy?Number(a.policy.annualRatePercent):null,basis:a.policy?.rateBasis==="FOR_THE_TERM"?"For the term":a.policy?.rateBasis==="ANNUAL"?"Annual":null,frequency:a.policy?.frequency,overdueTerms:a.policy?lateTermsLabel(a.policy):null,principal:a.principalPesewas,interest:a.interestPesewas,fee:a.feePesewas,collateral:a.price?.collateralPesewas,net:a.price?.netBeforeOldLoanPesewas,repayment:a.repaymentPesewas},{date:a.createdAt,branch:a.branchId,status:st,test:isSyntheticId(a.id)});
  }
  metrics=[{label:"Loan files",value:rows.length,type:"count"},total("Requested principal","principal"),{label:"Awaiting review",value:rows.filter(r=>["Branch review","Head Office review"].includes(r.status||"")).length,type:"count"},{label:"Released / settled",value:rows.filter(r=>["Released account","Settled account"].includes(r.status||"")).length,type:"count"}];
  if(kind==="applications")metrics.push(total("Contractual repayment","repayment"));
  break;
 }
 case "loan-accounts":case "arrears":{
  for(const a of accounts){const m=accountMetrics(a,today),st=m.totalDue===0?"Settled":kind==="arrears"?m.overdue>0||m.lateInterest>0?"Overdue":"Current":"Active";add({ref:a.id,application:a.applicationId,branch:branchName(a.branchId),date:a.releaseDate,status:st,asOf:today,net:a.receivedPesewas,principal:m.principal,balance:m.balance,late:m.lateInterest,due:m.totalDue,overdue:m.overdue,days:m.daysPastDue,today:m.dueToday,week:m.dueNext7,collateral:a.collateralHeldPesewas-a.collateralReturnedPesewas},{date:a.releaseDate,branch:a.branchId,status:st,test:isSyntheticId(a.id)||isSyntheticId(a.applicationId)});}
  metrics=[{label:"Loan accounts",value:rows.length,type:"count"},total("Principal outstanding","principal"),total(kind==="arrears"?"Scheduled overdue":"Total outstanding",kind==="arrears"?"overdue":"due"),total("Late interest due","late")];break;
 }
 case "repayments":case "disbursements":case "loan-transactions":{
  const txById=new Map(transactions.map(t=>[t.id,t]));
  for(const t of transactions){if(t.status!=="posted")continue;const reversal=t.kind==="reversal",original=reversal&&t.reversesId?txById.get(t.reversesId):undefined;if(kind==="repayments"&&t.kind!=="payment"&&!(reversal&&original?.kind==="payment")||kind==="disbursements"&&t.kind!=="release"&&!(reversal&&original?.kind==="release"))continue;
   const st=txStatus(t.kind),meth=t.source==="legacy_import"?"Historical (method unknown)":title((kind==="disbursements"&&original?original:t).method);add({ref:t.id,application:t.applicationId,branch:branchName(t.branchId),date:t.date,status:st,method:meth,amount:signed(t.amountPesewas,reversal),principal:t.principalPesewas===undefined?null:signed(t.principalPesewas,reversal),interest:t.interestPesewas===undefined?null:signed(t.interestPesewas,reversal),late:t.lateInterestPesewas===undefined?null:signed(t.lateInterestPesewas,reversal),external:t.reference,prepared:staffName(t.createdBy),reviewed:staffName(t.reviewedBy),reverses:t.reversesId,reversed:t.reversedByTransactionId},{date:t.date,branch:t.branchId,status:kind==="disbursements"?meth:st,category:kind==="disbursements"?meth:st,test:isSyntheticId(t.id)||isSyntheticId(t.applicationId)});
  }
  metrics=[{label:"Confirmed transactions",value:rows.length,type:"count"}];if(kind==="repayments")metrics.push(total("Net recorded repayments","amount"),total("Net principal","principal"),total("Net interest","interest"),total("Net late interest","late"));else if(kind==="disbursements")metrics.push(total("Net cash released","amount"));else metrics.push({label:"Reversal records",value:rows.filter(r=>r.status==="Reversal").length,type:"count"});break;
 }
 case "posted-ledger":for(const t of transactions){if(t.status!=="posted")continue;for(const l of t.lines||[])add({ref:t.id,branch:branchName(t.branchId),date:t.date,status:txStatus(t.kind),account:s.ledgerAccounts?.find(a=>a.id===l.accountId)?.code||l.accountId,debit:l.debitPesewas,credit:l.creditPesewas,reviewed:staffName(t.reviewedBy)},{branch:t.branchId,date:t.date,status:txStatus(t.kind),category:txStatus(t.kind),test:isSyntheticId(t.id)||isSyntheticId(t.applicationId)});}metrics=[{label:"Ledger lines",value:rows.length,type:"count"},total("Debits","debit"),total("Credits","credit")];break;
 case "journals":for(const j of s.journalDrafts||[]){for(const l of j.lines)add({ref:j.reference,branch:branchName(j.branchId),date:j.date,description:j.description,status:title(j.status),account:s.ledgerAccounts?.find(a=>a.id===l.accountId)?.code||l.accountId,debit:l.debitPesewas,credit:l.creditPesewas,posted:staffName(j.postedBy),source:j.sourceReference,reverses:j.reversesId,reversed:j.reversedById},{branch:j.branchId,date:j.date,status:title(j.status),test:isSyntheticId(j.id)});}metrics=[{label:"Journal lines",value:rows.length,type:"count"},total("Selected debits","debit"),total("Selected credits","credit")];break;
 case "reconciliation":{
  const by=new Map<string,NonNullable<ControlState["servicing"]>["reconciliations"]>();for(const r of s.servicing?.reconciliations||[])by.set(r.transactionId,[...(by.get(r.transactionId)||[]),r]);
  for(const t of transactions){if(t.status!=="posted")continue;const comparisons=by.get(t.id)||[];for(const r of comparisons.length?comparisons:[undefined]){const st=r?title(r.status):"Unreconciled";add({ref:t.id,branch:branchName(t.branchId),date:t.date,status:st,amount:t.amountPesewas,actual:r?.actualPesewas,difference:r?r.actualPesewas-t.amountPesewas:null,statementDate:r?.statementDate,statement:r?.statementReference,prepared:staffName(r?.createdBy),reviewed:staffName(r?.reviewedBy)},{branch:t.branchId,date:t.date,status:st,test:isSyntheticId(t.id)||isSyntheticId(r?.id)});}}
  metrics=[{label:"Comparison records",value:rows.length,type:"count"},{label:"Matched",value:rows.filter(r=>r.status==="Matched").length,type:"count"},{label:"Unreconciled / exception",value:rows.filter(r=>["Unreconciled","Exception"].includes(r.status||"")).length,type:"count"}];break;
 }
 case "collections":for(const f of s.servicing?.followups||[]){add({application:f.applicationId,branch:branchName(f.branchId),status:title(f.kind),date:f.createdAt,next:f.nextDate,promised:f.promisePesewas,prepared:staffName(f.createdBy)},{branch:f.branchId,date:f.createdAt,status:title(f.kind),test:isSyntheticId(f.id)||isSyntheticId(f.applicationId)});}metrics=[{label:"Follow-ups",value:rows.length,type:"count"},total("Promised repayments (not received)","promised")];break;
 case "products":for(const t of loanTypes(s))add({code:t.code,name:t.name,status:"Available",basis:"Set on each loan"},{status:"Available",test:false});for(const x of s.products){if(x.status!=="approved"&&!p.includes("products.propose")&&!p.includes("products.approve"))continue;add({code:x.code,name:x.name,version:x.version,status:title(x.status),rate:x.annualRatePercent?Number(x.annualRatePercent):null,basis:x.rateBasis==="ANNUAL"?"Annual":"For the term",method:title(x.method.toLowerCase()),frequency:title(x.frequency.toLowerCase()),min:x.minTermMonths,max:x.maxTermMonths,late:x.lateAnnualRatePercent?Number(x.lateAnnualRatePercent):null,grace:x.graceDays,guarantors:x.minGuarantors},{status:title(x.status),test:isSyntheticId(x.id)});}break;
 case "customers":for(const x of s.customers){const k=s.customerPortal?.kyc.find(k=>k.customerId===x.id&&k.status==="verified"&&k.method==="authorized_biometric"&&k.reference&&k.verifiedAt&&k.verifiedBy);add({ref:x.id,branch:branchName(x.branchId),date:asDay(x.registeredAt),status:x.active?"Active":"Inactive",kyc:k?"Verified":"Not verified"},{date:x.registeredAt,branch:x.branchId,status:x.active?"Active":"Inactive",test:isSyntheticId(x.id)});}break;
 case "accounts":for(const a of s.ledgerAccounts||[])add({code:a.code,name:a.name,type:title(a.type.toLowerCase()),status:a.active?"Active":"Inactive"},{status:a.active?"Active":"Inactive",category:title(a.type.toLowerCase()),test:isSyntheticId(a.id)});break;
 case "staff":for(const a of s.staff)add({name:a.name,role:s.roles.find(r=>r.id===a.roleId)?.name||a.roleId,branch:branchName(a.branchId),status:title(a.status)},{branch:a.branchId,status:title(a.status),category:s.roles.find(r=>r.id===a.roleId)?.name||a.roleId,test:isSyntheticId(a.id)});break;
 case "audit":if(staff.branchId!==null)throw Error("Institution-wide audit access required.");for(const a of s.audit)add({date:a.at,actor:a.actorId,action:a.action,detail:a.detail},{date:a.at,category:a.action,test:isSyntheticId(a.actorId)||a.action.startsWith("test_data.")});break;
 case "sms":for(const r of smsRows(s))add({type:r.kind,phone:r.phone,date:new Date(r.issuedAt).toISOString(),expires:r.expiresAt===null?null:new Date(r.expiresAt).toISOString(),status:title(r.status)},{date:new Date(r.issuedAt).toISOString(),status:title(r.status),test:containsSyntheticId(r)});break;
 case "financial-statements":{
  if(query)throw Error("Search is unavailable for balanced financial statements.");
  const scoped=branchId==="all"?staff:{...staff,branchId};
  const statement=(cohort:"all"|"real"|"test")=>{
   const accepts=(test:boolean)=>cohort==="all"||(cohort==="test")===test;
   const filtered:ControlState={...s,servicing:s.servicing?{...s.servicing,transactions:transactions.filter(t=>accepts(isSyntheticId(t.id)||isSyntheticId(t.applicationId)))}:undefined,journalDrafts:(s.journalDrafts||[]).filter(j=>accepts(isSyntheticId(j.id)))};
   return financialReport(filtered,scoped,p,from||"1900-01-01",to||today);
  };
  const r=statement(source as "all"|"real"|"test");
  const cohorts:("real"|"test")[]=source==="all"?["real","test"]:[source as "real"|"test"];
  for(const cohort of cohorts){const detail=source==="all"?statement(cohort):r;for(const a of detail.rows)rows.push({v:{code:a.code,name:a.name,type:title(a.type.toLowerCase()),opening:a.opening,debit:a.debit,credit:a.credit,closing:a.closing},test:cohort==="test",category:title(a.type.toLowerCase())});}
  notes.push("Account lines are separated by recorded and synthetic entry source; totals reflect the selected source.");
  metrics=[{label:"Posted entries",value:r.postedCount,type:"count"},{label:"Period income",value:r.income,type:"money"},{label:"Period expenses",value:r.expense,type:"money"},{label:"Recorded surplus / deficit",value:r.surplus,type:"money"},{label:"Closing assets",value:r.assets,type:"money"},{label:"Closing liabilities",value:r.liabilities,type:"money"},{label:"Closing equity",value:r.equity,type:"money"},{label:"Cumulative earnings",value:r.cumulativeEarnings,type:"money"},{label:"Period debits",value:r.debit,type:"money"},{label:"Period credits",value:r.credit,type:"money"},{label:"Balance difference",value:r.difference,type:"money"}];
  charts=[{title:"Period operating results",unit:"money",points:[{label:"Income",value:r.income},{label:"Expenses",value:r.expense},{label:"Surplus / deficit",value:r.surplus}]},{title:"Closing financial position",unit:"money",points:[{label:"Assets",value:r.assets},{label:"Liabilities",value:r.liabilities},{label:"Equity",value:r.equity},{label:"Cumulative earnings",value:r.cumulativeEarnings}]}];notes.push(r.pendingCount+" unposted journals and "+r.pendingLoanCount+" unconfirmed loan transactions excluded.");financial=true;break;
 }
 }
 if(!metrics.length)metrics=[{label:"Matching records",value:rows.length,type:"count"}];
 if(!financial){charts.push(histogram(rows,r=>r.category,kind==="staff"?"Records by role":kind==="audit"?"Actions by type":"Records by category"));
  const moneyTrend={portfolio:["principal","Requested principal by month"],applications:["principal","Requested principal by month"],repayments:["amount","Net repayments by month"],disbursements:["amount","Net disbursements by month"],"loan-accounts":["due","Current outstanding by release month"],arrears:["overdue","Current overdue by release month"]}[kind as "portfolio"|"applications"|"repayments"|"disbursements"|"loan-accounts"|"arrears"];
  const trend=new Map<string,number>();for(const r of rows)if(r.date){const k=r.date.slice(0,7),v=moneyTrend?Number(r.v[moneyTrend[0]]||0):1;const n=(trend.get(k)||0)+v;if(!Number.isSafeInteger(n))throw Error("Report exceeds safe currency precision.");trend.set(k,n);}
  if(trend.size){const sorted=[...trend].sort((a,b)=>a[0].localeCompare(b[0]));if(sorted.length>18){const earlier=sorted.splice(0,sorted.length-17);sorted.unshift(["Earlier months",earlier.reduce((n,x)=>n+x[1],0)]);}charts.push({title:moneyTrend?moneyTrend[1]:"Records by month",unit:moneyTrend?"money":"count",points:sorted.map(([label,value])=>({label,value}))});}
  else if(def.branch)charts.push(histogram(rows,r=>branchName(r.branch),"Records by branch"));
 }
 const sourceCount=rows.length,includesTest=rows.some(r=>r.test);
 let finalRows=rows;
 if(kind==="portfolio"){const grouped=new Map<string,Row>();for(const a of rows){const key=JSON.stringify([a.branch,a.status,a.test]);let g=grouped.get(key);if(!g){g={v:{branch:a.v.branch,status:a.v.status,count:0,principal:0},category:a.category,test:a.test,branch:a.branch,status:a.status};grouped.set(key,g);}g.v.count=Number(g.v.count)+1;g.v.principal=Number(g.v.principal)+Number(a.v.principal||0);}finalRows=[...grouped.values()];}
 // Newest-first dates, stable otherwise; unrecorded dates are explicitly excluded from bounded periods.
 finalRows.sort((a,b)=>(b.date||"").localeCompare(a.date||""));
 const scope=branchId==="all"?(staff.branchId?branchName(staff.branchId):"Authorized institution scope"):branchId==="head-office"?"Head Office":branchName(branchId);
 const period=def.dateBasis?(from||to?((from||"Earliest")+" to "+(to||"Today")):kind==="financial-statements"?"All dates to "+today:"All recorded dates"):"Current register";
 const classification=includesTest?"PRE-LAUNCH TEST DATA INCLUDED — not genuine business activity":source==="test"?"Synthetic test records only — no matching records": "Recorded business data";
 if((from||to)&&!financial)notes.push("Records without a stored "+def.dateBasis!.toLowerCase()+" are excluded from a bounded date range.");
 return {kind,title:def.title,description:def.description,organization:s.organization.legalName||"Blue Spark Synergy Group",scope,period,generatedAt:now.toISOString(),classification,includesTest,filters:[{label:"Date basis",value:def.dateBasis||"Current register"},{label:"Period",value:period},{label:"Branch",value:scope},{label:def.statusLabel||"Status",value:selectedStatus==="all"?"All":selectedStatus},{label:"Search",value:query||"None"},{label:"Record source",value:source==="all"?"All permitted records":source==="real"?"Recorded data only":"Synthetic test only"}],availableColumns:all,columns:[...columns,{id:"classification",label:"Record source",type:"text"}],rows:finalRows.map(r=>[...columns.map(col=>r.v[col.id]??null),r.test?"TEST — fictional":"Recorded"]),rowCount:finalRows.length,sourceCount,metrics,charts:charts.filter(c=>c.points.length),notes:notes.filter(Boolean)};
}
