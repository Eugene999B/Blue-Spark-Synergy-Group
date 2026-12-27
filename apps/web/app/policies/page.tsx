"use client";
import {useState} from "react";
import Link from "next/link";
import {ArrowLeft,ArrowRight,Calculator,CalendarDays,CheckCircle2,ClipboardCheck,FileText,Info,
 LockKeyhole,Percent,ShieldAlert,ShieldCheck,SlidersHorizontal,Wallet} from "lucide-react";
import "./policies.css";
type Result={policyVersion:string;annualRatePercent:number;overduePesewas:number;graceDays:number;
 dueDate:string;assessmentDate:string;penaltyPesewas:number;illustrativeOnly:boolean;warning:string};
const amount=(n:number)=>"GH₵ "+(n/100).toLocaleString("en-GH",{minimumFractionDigits:2,maximumFractionDigits:2});
function minor(s:string):number{
 if(!/^(0|[1-9][0-9]{0,8})(\.[0-9]{1,2})?$/.test(s))throw Error("Enter a valid GHS amount with up to two decimal places.");
 const [a,b=""]=s.split(".");return Number(a)*100+Number(b.padEnd(2,"0"));
}
export default function PolicyPage(){
 const [annual,setAnnual]=useState("12"),[grace,setGrace]=useState("2"),[overdue,setOverdue]=useState("1000");
 const [due,setDue]=useState("2026-12-15"),[assessment,setAssessment]=useState("2026-12-27");
 const [result,setResult]=useState<Result|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function preview(){
   setBusy(true);setResult(null);setError("");
   try{
     if(!/^(0|[1-9][0-9]?)(\.[0-9]{1,6})?$/.test(annual)||Number(annual)>100)
       throw Error("Annual penalty percentage must be between 0 and 100.");
     if(!/^[0-9]{1,2}$/.test(grace)||Number(grace)>90)throw Error("Grace period must be 0–90 days.");
     if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(due)||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(assessment))
       throw Error("Choose valid dates for the example.");
     const data={policyVersion:"DEMO-PEN-2026",annualRatePercent:annual,graceDays:Number(grace),
       overduePesewas:minor(overdue),dueDate:due,assessmentDate:assessment};
     const r=await fetch("/api/penalty",{method:"POST",headers:{"content-type":"application/json"},
       body:JSON.stringify(data),cache:"no-store"});const json=await r.json();
     if(!r.ok)throw Error(json?.error||"Unable to calculate");
     if(!json.illustrativeOnly||typeof json.penaltyPesewas!=="number")throw Error("Unexpected calculation response");
     setResult(json);
   }catch(e){setError(e instanceof Error?e.message:"Calculation failed")}finally{setBusy(false);}
 }
 return <div className="pp-shell"><header className="pp-header"><Link href="/"><ArrowLeft size={17}/> Dashboard</Link>
  <span>✦ <strong>BLUE SPARK</strong></span><b>POLICY LAB / DEMO</b></header>
  <main className="pp-wrap"><section className="pp-hero"><p>FINANCIAL RULES / CONTROL CENTER</p><h1>Powerful policies.<br/><em>Precise calculations.</em></h1>
  <p>Explore editable annual penalty percentages, grace periods, and delayed-payment amounts through Blue Spark's Kotlin financial engine.</p></section>
  <div className="pp-warning"><ShieldAlert size={22}/><div><b>Not a saved company policy</b><p>This page only previews a financial calculation. Head Office configuration, approval history, existing-loan policy snapshots and Ghana legal review must be implemented before real penalties can be applied.</p></div></div>
  <div className="pp-grid"><section className="pp-card"><div className="pp-card-head"><span><SlidersHorizontal size={21}/></span><div><h2>Penalty rule simulator</h2><p>Adjust values without changing any live loan.</p></div></div>
   <div className="pp-fields"><label><span><Percent size={15}/> Annual penalty interest (%)</span><input value={annual} onChange={e=>setAnnual(e.target.value)} inputMode="decimal"/></label>
   <label><span><CalendarDays size={15}/> Grace period (days)</span><input value={grace} onChange={e=>setGrace(e.target.value)} inputMode="numeric"/></label>
   <label><span><Wallet size={15}/> Unpaid overdue amount (GHS)</span><input value={overdue} onChange={e=>setOverdue(e.target.value)} inputMode="decimal"/></label>
   <label><span><CalendarDays size={15}/> Instalment due date</span><input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label>
   <label><span><CalendarDays size={15}/> Date of assessment</span><input type="date" value={assessment} onChange={e=>setAssessment(e.target.value)}/></label></div>
   <button className="pp-calculate" onClick={preview} disabled={busy}><Calculator size={20}/>{busy?"Calculating...":"Calculate with Kotlin engine"}<ArrowRight size={16}/></button>
   {error&&<p role="alert" className="pp-error">{error}</p>}
   <div className="pp-explain"><Info size={19}/><div><b>How Blue Spark protects borrowers</b><p>Penalties use only the unpaid overdue instalment, on an annual basis, after the selected grace period. They are not calculated on the entire loan balance.</p></div></div>
  </section>
  <section className="pp-card pp-results"><div className="pp-card-head"><span><ShieldCheck size={21}/></span><div><h2>Policy calculation evidence</h2><p>Transparent arithmetic with exact integer pesewas.</p></div></div>
   {result?<><div className="pp-result-main"><span>Illustrative overdue penalty</span><strong>{amount(result.penaltyPesewas)}</strong><small>No money has been charged or collected.</small></div>
    <div className="pp-result-rows">{[["Applied annual rate",result.annualRatePercent+"%"],["Grace period",result.graceDays+" days"],["Unpaid overdue base",amount(result.overduePesewas)],["Contractual due date",result.dueDate],["Assessment date",result.assessmentDate],["Rule version",result.policyVersion]].map(([k,v])=><div key={k}><span>{k}</span><b>{v}</b></div>)}</div>
    <p className="pp-result-note"><CheckCircle2 size={17}/>{result.warning}</p></>:<div className="pp-empty"><Calculator size={47}/><h3>No policy calculation yet</h3><p>Enter an annual penalty percentage, overdue amount, due date and grace period to preview the exact assessed amount.</p></div>}
  </section></div>
  <section className="pp-next"><div><ClipboardCheck size={24}/><b>Head Office authorization</b><p>Policy changes will require approved administrative roles, independent review, effective dates and a permanent audit trail.</p></div>
   <div><LockKeyhole size={24}/><b>Immutable signed terms</b><p>Changes must not silently alter the policies in previously signed loan agreements.</p></div>
   <div><FileText size={24}/><b>Transparent documents</b><p>Loan disclosures, schedules and receipts will show the applicable signed interest and penalty rules.</p></div></section>
  <footer>© BLUE SPARK SYNERGY GROUP <span>Policy previews only · Financial posting disabled</span></footer>
  </main></div>;
}
