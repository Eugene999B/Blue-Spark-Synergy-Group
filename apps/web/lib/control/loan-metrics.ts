import type {LoanAccount,Transaction} from "./servicing";
import {lateInterestDue} from "./late-interest.ts";
const dayMs=86400000;
export function exactPesewas(value:string):number{
 // Avoid floating point rounding and ambiguous input in all transaction forms.
 if(!/^\d{1,12}(?:\.\d{1,2})?$/.test(value.trim()))return 0;
 const [whole,fraction=""]=value.trim().split(".");
 const n=Number(whole)*100+Number(fraction.padEnd(2,"0"));
 return Number.isSafeInteger(n)&&n>0?n:0;
}
export const currentDay=()=>new Date().toISOString().slice(0,10);
export function dateDays(date:string,days:number){const d=new Date(date+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
export function accountMetrics(a:LoanAccount,asOf=currentDay()){
 const unpaid=a.dues.map(d=>({...d,remaining:d.paymentPesewas-d.principalPaid-d.interestPaid})).filter(d=>d.remaining>0);
 const late=unpaid.filter(d=>d.date<asOf),first=late[0];
 const principal=a.dues.reduce((n,d)=>n+d.principalPesewas-d.principalPaid,0);
 const balance=unpaid.reduce((n,d)=>n+d.remaining,0);
 const dueToday=unpaid.filter(d=>d.date===asOf).reduce((n,d)=>n+d.remaining,0);
 const dueNext7=unpaid.filter(d=>d.date>asOf&&d.date<=dateDays(asOf,7)).reduce((n,d)=>n+d.remaining,0);
 const lateInterest=lateInterestDue(a,asOf);
 return {principal,balance,lateInterest,totalDue:balance+lateInterest,overdue:late.reduce((n,d)=>n+d.remaining,0),daysPastDue:first?Math.floor((Date.parse(asOf)-Date.parse(first.date))/dayMs):0,dueToday,dueNext7,totalInstalments:a.dues.length,paidInstalments:a.dues.length-unpaid.length,overdueInstalments:late.length,nextDue:unpaid[0]?.date||null};
}
export const activePayment=(t:Transaction)=>t.status==="posted"&&t.kind==="payment"&&!t.reversedByTransactionId;
export function portfolioRisk(accounts:readonly LoanAccount[],asOf=currentDay()){
 const rows=accounts.map(a=>accountMetrics(a,asOf)),principal=rows.reduce((n,r)=>n+r.principal,0);
 const bands=[{label:"Current",min:0,max:0},{label:"1–30 days",min:1,max:30},{label:"31–60 days",min:31,max:60},{label:"61–90 days",min:61,max:90},{label:"91+ days",min:91,max:Infinity}].map(b=>{const matching=rows.filter(r=>r.totalDue>0&&r.daysPastDue>=b.min&&r.daysPastDue<=b.max);return {label:b.label,count:matching.length,principal:matching.reduce((n,r)=>n+r.principal,0)};});
 const par30Principal=rows.filter(r=>r.daysPastDue>30).reduce((n,r)=>n+r.principal,0);
 return {asOf,principal,par30Principal,par30Percent:principal?Math.round(par30Principal/principal*10000)/100:null,bands,overdue:rows.reduce((n,r)=>n+r.overdue,0),dueToday:rows.reduce((n,r)=>n+r.dueToday,0),dueNext7:rows.reduce((n,r)=>n+r.dueNext7,0),overdueAccounts:rows.filter(r=>r.daysPastDue>0).length};
}
