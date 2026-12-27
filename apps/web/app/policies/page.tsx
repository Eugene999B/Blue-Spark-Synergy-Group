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
 return <div className="pp-shell">
  <main className="pp-wrap"><section className="pp-hero"><h1>Penalty calculator</h1></section>
  <div className="pp-warning"><ShieldAlert size={22}/><div><b>Preview only. No charges applied.</b></div></div>
  <div className="pp-grid"><section className="pp-card"><div className="pp-card-head"><span><SlidersHorizontal size={21}/></span><div><h2>Penalty rule simulator</h2></div></div>
   <div className="pp-fields"><label><span><Percent size={15}/> Annual penalty interest (%)</span><input value={annual} onChange={e=>setAnnual(e.target.value)} inputMode="decimal"/></label>
   <label><span><CalendarDays size={15}/> Grace period (days)</span><input value={grace} onChange={e=>setGrace(e.target.value)} inputMode="numeric"/></label>
   <label><span><Wallet size={15}/> Unpaid overdue amount (GHS)</span><input value={overdue} onChange={e=>setOverdue(e.target.value)} inputMode="decimal"/></label>
   <label><span><CalendarDays size={15}/> Instalment due date</span><input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label>
   <label><span><CalendarDays size={15}/> Date of assessment</span><input type="date" value={assessment} onChange={e=>setAssessment(e.target.value)}/></label></div>
   <button className="pp-calculate" onClick={preview} disabled={busy}><Calculator size={20}/>{busy?"Calculating...":"Calculate"}<ArrowRight size={16}/></button>
   {error&&<p role="alert" className="pp-error">{error}</p>}
   <div className="pp-explain"><Info size={19}/><div><b>Calculation basis</b><p>Annual rate on unpaid instalments after grace period.</p></div></div>
  </section>
  <section className="pp-card pp-results"><div className="pp-card-head"><span><ShieldCheck size={21}/></span><div><h2>Result</h2></div></div>
   {result?<><div className="pp-result-main"><span>Illustrative overdue penalty</span><strong>{amount(result.penaltyPesewas)}</strong><small>No money has been charged or collected.</small></div>
    <div className="pp-result-rows">{[["Applied annual rate",result.annualRatePercent+"%"],["Grace period",result.graceDays+" days"],["Unpaid overdue base",amount(result.overduePesewas)],["Contractual due date",result.dueDate],["Assessment date",result.assessmentDate],["Rule version",result.policyVersion]].map(([k,v])=><div key={k}><span>{k}</span><b>{v}</b></div>)}</div>
    <p className="pp-result-note"><CheckCircle2 size={17}/>{result.warning}</p></>:<div className="pp-empty"><Calculator size={47}/><h3>No policy calculation yet</h3><p>Enter details and calculate.</p></div>}
  </section></div>


  </main></div>;
}
