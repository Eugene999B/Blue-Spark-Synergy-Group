import type {LateMode} from "./engine";
import type {LoanAccount} from "./servicing";
import {divHalfEven,percentMillionths} from "./engine.ts";
// Each account snapshots the signed rate and grace period at release. Accrual is
// cumulative and rounded only at the payable total, never compounded.
export type LateInterest={ratePercent:string;graceDays:number;through:string;numerator:string;paidPesewas:number;mode?:LateMode;intervalDays?:number};
const denominator=BigInt("36500000000"),dayMs=86400000;
export function initialLateInterest(date:string,ratePercent:string,graceDays:number,mode?:LateMode,intervalDays?:number):LateInterest{
 percentMillionths(ratePercent);
 if(!Number.isInteger(graceDays)||graceDays<0||graceDays>90)throw new Error("Invalid grace period.");
 if(mode!==undefined&&!["NONE","ANNUAL_DAILY","ONCE","RECURRING"].includes(mode))throw Error("Invalid overdue mode.");
 if(mode==="RECURRING"&&(!Number.isInteger(intervalDays)||intervalDays!<1||intervalDays!>365))throw Error("Invalid repeat period.");
 return {ratePercent,graceDays,through:date,numerator:"0",paidPesewas:0, ...(mode?{mode}:{}),...(mode==="RECURRING"?{intervalDays}:{})};
}
export function accrueLateInterest(account:LoanAccount,asOf:string):LateInterest|undefined{
 const previous=account.lateInterest;
 if(!previous)return undefined;
 const end=Date.parse(asOf),start=Date.parse(previous.through);
 if(!Number.isFinite(end)||!Number.isFinite(start)||end<start)throw new Error("Late interest cannot be calculated before the last confirmed payment.");
 let numerator=BigInt(previous.numerator);
 const rate=BigInt(percentMillionths(previous.ratePercent));
 for(const due of account.dues){const unpaid=due.principalPesewas-due.principalPaid;const afterGrace=Date.parse(due.date)+previous.graceDays*dayMs;
  const days=Math.max(0,Math.floor((end-Math.max(start,afterGrace))/dayMs));
  if(previous.mode==="ONCE"||previous.mode==="RECURRING"){
   const eventCount=(time:number)=>{const elapsed=Math.max(0,Math.floor((time-afterGrace)/dayMs));return previous.mode==="ONCE"?Math.min(1,elapsed):Math.floor(elapsed/previous.intervalDays!);};
   // A charge occurs only at each crossed boundary, using the principal
   // outstanding at that moment. Confirmed payments reset the time cursor.
   numerator+=BigInt(unpaid)*BigInt(eventCount(end)-eventCount(start))*rate*BigInt(365);
  }else if(previous.mode!=="NONE"){numerator+=BigInt(unpaid)*BigInt(days)*rate;}
 }
 return {...previous,through:asOf,numerator:numerator.toString()};
}
export function lateInterestDue(account:LoanAccount,asOf=new Date().toISOString().slice(0,10)):number{
 const state=accrueLateInterest(account,asOf);
 if(!state)return 0;
 const accrued=Number(divHalfEven(BigInt(state.numerator),denominator));
 if(!Number.isSafeInteger(accrued)||accrued<state.paidPesewas)throw new Error("Late interest did not reconcile.");
 return accrued-state.paidPesewas;
}
export function contractualBalance(account:LoanAccount){return account.dues.reduce((n,d)=>n+d.paymentPesewas-d.principalPaid-d.interestPaid,0);}
export function totalDue(account:LoanAccount,asOf=new Date().toISOString().slice(0,10)){return contractualBalance(account)+lateInterestDue(account,asOf);}
