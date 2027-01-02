"use client";
import {useState} from "react";
import {Calculator,Loader2} from "lucide-react";

type Outstanding={penaltyPesewas:number;interestPesewas:number;principalPesewas:number;totalPesewas:number};
type Settlement={method:string;payoffPesewas:number;interestDuePesewas:number;interestRebatePesewas:number;penaltyDuePesewas:number;unpaidPrincipalPesewas:number};
type Payment={appliedPenaltyPesewas:number;appliedInterestPesewas:number;appliedPrincipalPesewas:number;suspensePesewas:number};
type Refinance={newPrincipalPesewas:number;netCashToCustomerPesewas:number;cashPayableByCustomerPesewas:number;interestCapitalizedPesewas:number;penaltyCapitalizedPesewas:number};
type Band={name:string;loanCount:number;principalPesewas:number;ratioBasisPoints:number};
type Result={warning:string;outstanding:Outstanding;settlement:Settlement;payment:Payment|null;refinance:Refinance|null;portfolioAtRisk:{bands:Band[]}|null;settlementJournalBalanced:boolean};

const money=(n:number)=>"GH₵ "+(n/100).toLocaleString("en-GH",{minimumFractionDigits:2,maximumFractionDigits:2});
function minor(value:string){
  if(!/^(0|[1-9][0-9]{0,8})(\.[0-9]{1,2})?$/.test(value))throw new Error("Enter GHS amounts with at most two decimal places.");
  const [whole,fraction=""]=value.split(".");
  return Number(whole)*100+Number(fraction.padEnd(2,"0"));
}

export default function ServicingStudio(){
  const [principal,setPrincipal]=useState("10000");
  const [rate,setRate]=useState("24");
  const [months,setMonths]=useState("3");
  const [method,setMethod]=useState("FLAT");
  const [frequency,setFrequency]=useState("WEEKLY");
  const [disbursementDate,setDisbursementDate]=useState("2027-01-04");
  const [asOf,setAsOf]=useState("2027-01-18");
  const [settlement,setSettlement]=useState("REBATE_UNEARNED_INTEREST");
  const [rebate,setRebate]=useState("100");
  const [payment,setPayment]=useState("60");
  const [topUp,setTopUp]=useState("0");
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [result,setResult]=useState<Result|null>(null);

  async function calculate(){
    setLoading(true);setError("");setResult(null);
    try{
      if(!/^(0|[1-9]\d?)(\.\d{1,4})?$/.test(rate)||Number(rate)>100)throw Error("Interest must be between 0 and 100 percent.");
      if(!/^\d{1,2}$/.test(months)||Number(months)<1||Number(months)>60)throw Error("Term must be 1–60 contractual months.");
      const bps=Math.round(Number(rebate)*100);
      if(!Number.isFinite(bps)||bps<0||bps>10000)throw Error("Rebate must be 0–100 percent.");
      const early=settlement==="REDUCING"?"REDUCING_ACCRUED":settlement==="CONTRACTUAL"?"CONTRACTUAL_REMAINING":"REBATE_UNEARNED_INTEREST";
      const body={
        quote:{principalPesewas:minor(principal),annualRatePercent:rate,termMonths:Number(months),frequency,method},
        disbursementDate,asOf,policyVersion:"STAFF-PREVIEW",
        allocationOrder:["PENALTY","INTEREST","PRINCIPAL"],
        surplus:"REJECT",earlySettlement:early,
        unearnedInterestRebateBps:early==="CONTRACTUAL_REMAINING"?0:early==="REDUCING_ACCRUED"?10000:bps,
        paymentPesewas:minor(payment)||undefined,
        refinance:minor(topUp)>0?{topUpPrincipalPesewas:minor(topUp),capitalizeUnpaidPenalty:false,capitalizeUnpaidInterest:false}:undefined
      };
      if(!/^\d{4}-\d{2}-\d{2}$/.test(disbursementDate)||!/^\d{4}-\d{2}-\d{2}$/.test(asOf))throw Error("Choose valid dates.");
      const response=await fetch("/api/servicing",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
      const data=await response.json();
      if(!response.ok)throw Error(typeof data?.error==="string"?data.error:"Cannot calculate this servicing preview.");
      if(data?.illustrativeOnly!==true||!data.outstanding||!data.settlement)throw Error("Unexpected servicing response.");
      setResult(data);
    }catch(e){setError(e instanceof Error?e.message:"Request failed")}finally{setLoading(false)}
  }

  const field=(label:string,value:string,set:(s:string)=>void)=>
    <label className="field"><span>{label}</span><input value={value} onChange={e=>set(e.target.value)} inputMode="decimal"/></label>;

  return <div className="quote-page"><div className="quote-container">
    <div className="quote-title"><h1>Servicing calculator</h1><p>Allocation, early settlement and top-up. Nothing is posted.</p></div>
    <div className="quote-layout">
      <section className="quote-card"><h2><Calculator size={21}/> Contract</h2>
        <div className="quote-fields">
          {field("Principal · GHS",principal,setPrincipal)}
          {field("Annual interest · %",rate,setRate)}
          {field("Contractual months",months,setMonths)}
          <label className="field"><span>Interest method</span><select value={method} onChange={e=>setMethod(e.target.value)}><option value="FLAT">Flat</option><option value="REDUCING">Reducing balance</option></select></label>
          <label className="field"><span>Frequency</span><select value={frequency} onChange={e=>setFrequency(e.target.value)}><option value="WEEKLY">Weekly</option><option value="MONTHLY">Monthly</option></select></label>
          <label className="field"><span>Disbursement date</span><input type="date" value={disbursementDate} onChange={e=>setDisbursementDate(e.target.value)}/></label>
          <label className="field"><span>Value date</span><input type="date" value={asOf} onChange={e=>setAsOf(e.target.value)}/></label>
          <label className="field"><span>Settlement rule</span><select value={settlement} onChange={e=>setSettlement(e.target.value)}><option value="REBATE_UNEARNED_INTEREST">Rebate unearned interest</option><option value="REDUCING">Accrued reducing interest</option><option value="CONTRACTUAL">Full remaining contract</option></select></label>
          {field("Unearned interest rebate · %",rebate,setRebate)}
          {field("Sample receipt · GHS",payment,setPayment)}
          {field("Top-up principal · GHS",topUp,setTopUp)}
        </div>
        <button className="primary quote-submit" onClick={calculate} disabled={loading}>{loading?<Loader2 size={18}/>:<Calculator size={18}/>} {loading?"Calculating":"Calculate"}</button>
        {error&&<p className="calc-error" role="alert">{error}</p>}
      </section>
      <section className="quote-card result-card"><h2>Result</h2>
        {!result?<p>Enter a contract. Rates here are not an approved product.</p>:<>
          <div className="quote-kpis">
            <div><span>Outstanding</span><strong>{money(result.outstanding.totalPesewas)}</strong></div>
            <div><span>Principal</span><strong>{money(result.outstanding.principalPesewas)}</strong></div>
            <div><span>Interest</span><strong>{money(result.outstanding.interestPesewas)}</strong></div>
            <div><span>Payoff</span><strong>{money(result.settlement.payoffPesewas)}</strong></div>
          </div>
          <div className="quote-kpis">
            <div><span>Interest due</span><strong>{money(result.settlement.interestDuePesewas)}</strong></div>
            <div><span>Interest rebate</span><strong>{money(result.settlement.interestRebatePesewas)}</strong></div>
            {result.payment&&<div><span>Receipt to principal</span><strong>{money(result.payment.appliedPrincipalPesewas)}</strong></div>}
            {result.payment&&<div><span>Receipt to interest</span><strong>{money(result.payment.appliedInterestPesewas)}</strong></div>}
            {result.refinance&&<div><span>New principal</span><strong>{money(result.refinance.newPrincipalPesewas)}</strong></div>}
            {result.refinance&&<div><span>Net cash to customer</span><strong>{money(result.refinance.netCashToCustomerPesewas)}</strong></div>}
          </div>
          <p className="result-warning">{result.warning} Journal {result.settlementJournalBalanced?"balances":"does not balance"}.</p>
        </>}
      </section>
    </div>
  </div></div>;
}
