import type {LoanAccount} from "./servicing";
import {accrueLateInterest,lateInterestDue,contractualBalance} from "./late-interest.ts";
export function allocatePayment(account:LoanAccount,amount:number,partial:boolean,date=new Date().toISOString().slice(0,10)){
 const late=lateInterestDue(account,date);
 if(!Number.isSafeInteger(amount)||amount<=0||amount>contractualBalance(account)+late)throw new Error("Amount exceeds the remaining balance or is invalid.");
 const lateInterest=accrueLateInterest(account,date),penalty=Math.min(amount,late);
 if(lateInterest)lateInterest.paidPesewas+=penalty;
 if(!partial&&penalty<late)throw new Error("This product requires full payment of assessed late interest.");
 const dues=account.dues.map(d=>({...d}));let left=amount-penalty,principal=0,interest=0;
 for(const r of dues){if(!left)break;const i=Math.min(left,r.interestPesewas-r.interestPaid);r.interestPaid+=i;left-=i;interest+=i;const p=Math.min(left,r.principalPesewas-r.principalPaid);r.principalPaid+=p;left-=p;principal+=p;if(!partial&&r.principalPaid+r.interestPaid!==r.paymentPesewas)throw new Error("This product requires full instalments.");}
 if(left||principal+interest+penalty!==amount)throw new Error("Repayment allocation did not reconcile.");return {dues,principal,interest,penalty,lateInterest};
}
