"use client";
import {useState} from "react";
import Link from "next/link";
import {ArrowLeft,Calculator,LockKeyhole,ShieldCheck,Info,CheckCircle2,Loader2} from "lucide-react";
type Quote={principalPesewas:number;interestPesewas:number;repaymentPesewas:number;netCashPesewas:number;instalments:number;schedulePesewas:number[];method:string;illustrative:boolean;warning:string};
type Schedule={instalments:{number:number;dueDate:string;principalPesewas:number;interestPesewas:number;paymentPesewas:number;principalBalancePesewas:number}[];totalRepaymentPesewas:number;lastDueDate:string;contractualMonthDefinition:string};
const money=(n:number)=>"GH₵ "+(n/100).toLocaleString("en-GH",{minimumFractionDigits:2,maximumFractionDigits:2});
function minorUnits(value:string){
  if(!/^(0|[1-9][0-9]{0,8})(\.[0-9]{1,2})?$/.test(value))throw new Error("Enter GHS amounts with no more than two decimal places.");
  const parts=value.split(".");
  return Number(parts[0])*100+Number((parts[1]||"").padEnd(2,"0"));
}
export default function QuotePage(){
  const [principal,setPrincipal]=useState("10000"),[rate,setRate]=useState("24"),[months,setMonths]=useState("3");
  const [method,setMethod]=useState("FLAT"),[frequency,setFrequency]=useState("WEEKLY");
  const [fee,setFee]=useState("200"),[collateral,setCollateral]=useState("500"),[balance,setBalance]=useState("1200"),[refund,setRefund]=useState("300");
  const [disbursementDate,setDisbursementDate]=useState("2027-01-04"),[schedule,setSchedule]=useState<Schedule|null>(null);
  const [loading,setLoading]=useState(false),[error,setError]=useState(""),[quote,setQuote]=useState<Quote|null>(null);
  async function calculate(){
    setLoading(true);setError("");setQuote(null);setSchedule(null);
    try{
      if(!/^(0|[1-9]\d?)(\.\d{1,4})?$/.test(rate)||Number(rate)>100)throw Error("Interest must be between 0 and 100 percent.");
      if(!/^\d{1,2}$/.test(months)||Number(months)<1||Number(months)>60)throw Error("Term must be 1–60 contractual months.");
      const body={principalPesewas:minorUnits(principal),annualRatePercent:rate,termMonths:Number(months),frequency,method,processingFeePesewas:minorUnits(fee),newCollateralPesewas:minorUnits(collateral),oldBalancePesewas:minorUnits(balance),oldCollateralRefundPesewas:minorUnits(refund)};
      if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(disbursementDate))throw Error("Choose a valid illustrative disbursement date.");
      const [response,scheduleResponse]=await Promise.all([
        fetch("/api/quote",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),cache:"no-store"}),
        fetch("/api/schedule",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({quote:body,disbursementDate}),cache:"no-store"})
      ]);
      const [data,dateResult]=await Promise.all([response.json(),scheduleResponse.json()]);
      if(!response.ok)throw Error(typeof data?.error==="string"?data.error:"Cannot calculate this quotation.");
      if(!scheduleResponse.ok)throw Error(typeof dateResult?.error==="string"?dateResult.error:"Cannot calculate the dated repayment schedule.");
      if(!data?.illustrative || !Array.isArray(data.schedulePesewas) || !Array.isArray(dateResult?.instalments))throw Error("Unexpected financial service response.");
      if(dateResult.instalments.reduce((s:number,r:{paymentPesewas:number})=>s+r.paymentPesewas,0)!==data.repaymentPesewas)throw Error("Financial schedule reconciliation failed.");
      setQuote(data);setSchedule(dateResult);
    }catch(e){setError(e instanceof Error?e.message:"Request failed")}finally{setLoading(false)}
  }
  const field=(label:string,value:string,set:(s:string)=>void)=><label className="field"><span>{label}</span><input value={value} onChange={e=>set(e.target.value)} inputMode="decimal" /></label>;
  return <div className="quote-page"><div className="quote-container">
  <header className="quote-header"><Link href="/" className="back-link"><ArrowLeft size={18}/> Dashboard</Link><div className="quote-logo"><span>✦</span><strong>BLUE SPARK</strong><small>SYNERGY GROUP</small></div></header>
  <div className="quote-title"><span className="quote-label"><ShieldCheck size={16}/> FINANCIAL ENGINE · DEVELOPMENT PREVIEW</span><h1>Loan quotation studio</h1><p>Explore precise financial calculations for a proposed microcredit product. This page does not create applications, approve loans or disburse funds.</p></div>
  <div className="quote-layout"><section className="quote-card"><h2><Calculator size={21}/> Loan parameters</h2>
  <div className="quote-fields">{field("Requested principal · GHS",principal,setPrincipal)}{field("Annual interest · %",rate,setRate)}{field("Contractual months",months,setMonths)}
  <label className="field"><span>Interest calculation</span><select value={method} onChange={e=>setMethod(e.target.value)}><option value="FLAT">Flat interest</option><option value="REDUCING">Reducing balance (amortized)</option></select></label>
  <label className="field"><span>Repayment frequency</span><select value={frequency} onChange={e=>setFrequency(e.target.value)}><option value="WEEKLY">Weekly · 4 weeks/month</option><option value="MONTHLY">Monthly</option></select></label>
  {field("Processing fee · GHS",fee,setFee)}{field("New cash collateral · GHS",collateral,setCollateral)}{field("Old loan settlement · GHS",balance,setBalance)}{field("Previously held collateral refunded · GHS",refund,setRefund)}
  <label className="field"><span>Illustrative disbursement date</span><input type="date" value={disbursementDate} onChange={e=>setDisbursementDate(e.target.value)} min="2020-01-01" max="2100-12-31"/></label></div>
  <button className="primary quote-submit" onClick={calculate} disabled={loading}>{loading?<Loader2 size={18}/>:<Calculator size={18}/>} {loading?"Calculating...":"Calculate using financial engine"}</button>{error&&<p className="calc-error" role="alert">{error}</p>}
  <div className="notice"><Info size={17}/><span>Rates, fees and deductions are examples. Contractual rules and disclosures must be approved before operational use.</span></div></section>
  <section className="quote-card result-card"><h2><CheckCircle2 size={21}/> Quotation results</h2>{!quote?<div className="empty-quote"><Calculator size={42}/><h3>No verified quote yet</h3><p>Enter parameters and calculate to get a result from the Kotlin financial engine running on Railway.</p></div>:<><div className="quote-amount"><span>Net cash customer would receive</span><strong>{money(quote.netCashPesewas)}</strong><small>After fees, collateral and previous loan deductions</small></div><div className="quote-kpis"><div><span>Gross new loan repayment</span><strong>{money(quote.repaymentPesewas)}</strong></div><div><span>Interest</span><strong>{money(quote.interestPesewas)}</strong></div><div><span>Instalments</span><strong>{quote.instalments}</strong></div><div><span>Interest method</span><strong>{quote.method}</strong></div></div><h3 className="schedule-title">Dated amortization schedule</h3><div className="schedule-scroll"><table><thead><tr><th>#</th><th>Due date</th><th>Principal</th><th>Interest</th><th>Payment</th><th>Balance</th></tr></thead><tbody>{schedule?.instalments.map(r=><tr key={r.number}><td>{r.number}</td><td>{r.dueDate}</td><td>{money(r.principalPesewas)}</td><td>{money(r.interestPesewas)}</td><td>{money(r.paymentPesewas)}</td><td>{money(r.principalBalancePesewas)}</td></tr>)}</tbody></table></div><p className="schedule-note">Weekly schedules follow four instalments per contractual month, with due dates seven days apart. All figures reconcile to the Kotlin calculation engine.</p><p className="result-warning"><LockKeyhole size={16}/>{quote.warning}</p></>}</section></div>
  <footer>Blue Spark Synergy Group · Prototype only · Ghana (GMT)</footer></div></div>;
}
