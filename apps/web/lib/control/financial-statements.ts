import type {ControlState,Staff} from "./engine";
import type {JournalLine} from "./journal";
import type {LedgerAccount} from "./reporting";
export function reportDate(value:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)throw new Error("Choose valid reporting dates.");return value;}
export function financialReport(s:ControlState,actor:Staff,p:readonly string[],from:string,to:string){
 if(actor.status!=="active"||!p.includes("finance.read")||actor.branchId===null&&!p.includes("scope.all"))throw new Error("Finance access required.");
 reportDate(from);reportDate(to);if(from>to||to>new Date().toISOString().slice(0,10))throw new Error("Choose a reporting period ending no later than today.");
 const scope=(branchId:string)=>actor.branchId===null?p.includes("scope.all"):actor.branchId===branchId;
 const entries:{id:string;date:string;branchId:string;lines:JournalLine[]}[]=[...(s.servicing?.transactions||[]).filter(t=>t.status==="posted"&&t.source!=="legacy_import"&&scope(t.branchId)&&t.date<=to).map(t=>({id:t.id,date:t.date,branchId:t.branchId,lines:t.lines||[]})),...(s.journalDrafts||[]).filter(j=>j.status==="posted"&&scope(j.branchId)&&j.date<=to).map(j=>({id:j.id,date:j.date,branchId:j.branchId,lines:j.lines}))];
 const accounts=s.ledgerAccounts||[],balances=new Map<string,{opening:bigint;debit:bigint;credit:bigint}>();
 const zero=BigInt(0);
 for(const t of entries){
  reportDate(t.date);if(!t.lines.length)throw new Error("Posted entry missing ledger lines. Resolve reconciliation first.");
  let d=zero,c=zero;
  for(const l of t.lines){
   if(!accounts.some(a=>a.id===l.accountId)||!Number.isSafeInteger(l.debitPesewas)||!Number.isSafeInteger(l.creditPesewas)||l.debitPesewas<0||l.creditPesewas<0||(l.debitPesewas>0)===(l.creditPesewas>0))throw new Error("Invalid posted ledger line. Resolve reconciliation first.");
   const debit=BigInt(l.debitPesewas),credit=BigInt(l.creditPesewas);d+=debit;c+=credit;
   const a=balances.get(l.accountId)||{opening:zero,debit:zero,credit:zero};
   if(t.date<from)a.opening+=debit-credit;else{a.debit+=debit;a.credit+=credit;}balances.set(l.accountId,a);
  }
  if(d!==c)throw new Error("Unbalanced posted entry. Resolve reconciliation first.");
 }
 const number=(n:bigint)=>{if(n>BigInt(Number.MAX_SAFE_INTEGER)||n< -BigInt(Number.MAX_SAFE_INTEGER))throw new Error("Report exceeds safe currency precision.");return Number(n);};
 const rows=accounts.filter(a=>balances.has(a.id)).map(a=>{const b=balances.get(a.id)!;const closing=b.opening+b.debit-b.credit;return {id:a.id,code:a.code,name:a.name,type:a.type,opening:number(b.opening),debit:number(b.debit),credit:number(b.credit),closing:number(closing)};});
 const sum=(f:(r:typeof rows[number])=>number)=>number(rows.reduce((n,r)=>n+BigInt(f(r)),zero));
 const accountSum=(type:LedgerAccount["type"],period:boolean,creditNormal:boolean)=>sum(r=>r.type===type?(period?r.debit-r.credit:r.closing)*(creditNormal?-1:1):0);
 const income=accountSum("INCOME",true,true),expense=accountSum("EXPENSE",true,false),assets=accountSum("ASSET",false,false),liabilities=accountSum("LIABILITY",false,true),equity=accountSum("EQUITY",false,true),cumulativeEarnings=number(BigInt(accountSum("INCOME",false,true))-BigInt(accountSum("EXPENSE",false,false)));
 const debit=sum(r=>r.debit),credit=sum(r=>r.credit),closingDebit=sum(r=>Math.max(r.closing,0)),closingCredit=sum(r=>Math.max(-r.closing,0)),difference=number(BigInt(assets)-BigInt(liabilities)-BigInt(equity)-BigInt(cumulativeEarnings));
 if(debit!==credit||closingDebit!==closingCredit||difference!==0)throw new Error("Financial statement does not reconcile.");
 return {from,to,scope:actor.branchId===null?"Institution":s.branches.find(b=>b.id===actor.branchId)?.name||"Assigned branch",rows,postedCount:entries.filter(t=>t.date>=from).length,pendingCount:(s.journalDrafts||[]).filter(j=>scope(j.branchId)&&["pending","reviewed"].includes(j.status)&&j.date<=to).length,pendingLoanCount:(s.servicing?.transactions||[]).filter(t=>scope(t.branchId)&&t.status==="pending"&&t.date<=to).length,debit,credit,closingDebit,closingCredit,income,expense,surplus:number(BigInt(income)-BigInt(expense)),assets,liabilities,equity,cumulativeEarnings,difference};
}
export function financialRows(r:ReturnType<typeof financialReport>){
 return [["Scope",r.scope],["From",r.from,"To",r.to],["Recorded operating statements (cash-recognition loan ledger and posted manual journals; not statutory accounts)"],["Account code","Account","Classification","Opening net debit (pesewas)","Period debits (pesewas)","Period credits (pesewas)","Closing net debit (pesewas)"],...r.rows.map(a=>[a.code,a.name,a.type,a.opening,a.debit,a.credit,a.closing]),["Period debits",r.debit,"Period credits",r.credit],["Closing debit balances",r.closingDebit,"Closing credit balances",r.closingCredit],["Income",r.income,"Expenses",r.expense,"Recorded surplus",r.surplus],["Assets",r.assets,"Liabilities",r.liabilities,"Equity",r.equity,"Cumulative earnings",r.cumulativeEarnings],["Balance difference",r.difference],["Unposted journals",r.pendingCount],["Unconfirmed loan transactions",r.pendingLoanCount]];
}
