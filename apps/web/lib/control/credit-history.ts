import type {ControlState} from "./engine";
import {activePayment,accountMetrics,currentDay} from "./loan-metrics.ts";
export type RepeatLoanPolicy={limitPesewas:number;minMaturedInstalments:number;minOnTimePercent:number;version:number;updatedAt:string;updatedBy:string};
export function repaymentHistory(s:ControlState,customerId:string,asOf=currentDay()){
 const accounts=(s.servicing?.accounts||[]).filter(a=>a.customerId===customerId),transactions=(s.servicing?.transactions||[]).filter(t=>activePayment(t)&&t.date<=asOf);
 let matured=0,onTime=0,settled=0,overdue=0,daysPastDue=0,consistent=true;
 for(const a of accounts){
  const payments=transactions.filter(t=>t.applicationId===a.applicationId).sort((x,y)=>x.date.localeCompare(y.date)||x.createdAt.localeCompare(y.createdAt));
  const m=accountMetrics(a,asOf);overdue+=m.overdue+m.lateInterest;daysPastDue=Math.max(daysPastDue,m.daysPastDue);
  const effective=payments.reduce((n,t)=>n+t.amountPesewas-(t.lateInterestPesewas||0),0);if(effective!==a.totalRepaymentPesewas-m.balance){consistent=false;continue;}
  if(m.totalDue===0)settled++;
  let required=0,received=0,index=0;
  for(const d of a.dues){
   required+=d.paymentPesewas;
   if(d.date>asOf)break;
   while(index<payments.length&&payments[index].date<=d.date){received+=payments[index].amountPesewas-(payments[index].lateInterestPesewas||0);index++;}
   matured++;if(received>=required)onTime++;
  }
 }
 return {matured,onTime,settled,overdue,daysPastDue,consistent,onTimePercent:matured&&consistent?Math.floor(onTime*10000/matured)/100:null};
}
export function requestCeiling(s:ControlState,id:string){
 const portal=s.customerPortal,policy=portal?.repeatLoanPolicy,first=portal?.firstLoanLimitPesewas,limits=s.businessPolicies.find(p=>p.status==="approved"),h=repaymentHistory(s,id);
 const returning=!!policy&&h.consistent&&h.settled>0&&h.overdue===0&&h.matured>=policy.minMaturedInstalments&&h.onTimePercent!==null&&h.onTimePercent>=policy.minOnTimePercent;
 const pending=s.legacyDrafts?.some(d=>d.customerId===id&&d.confirmedBalance);
 const limit=!pending&&first&&limits?Math.min(returning?Math.max(first,policy!.limitPesewas):first,limits.maxPrincipalPesewas):null;
 return {history:h,ceilingPesewas:limit&&limits&&limit>=limits.minPrincipalPesewas?limit:null,tier:returning?"repeat":"initial",policyVersion:policy?.version??null};
}
