"use client";
import {useEffect,useMemo,useState} from "react";
import Link from "next/link";
import {Activity,Archive,ArrowRight,BarChart3,BookOpen,Building2,CalendarDays,Check,
 CheckCircle2,ChevronDown,ChevronRight,ClipboardList,Download,FileCode2,FileSpreadsheet,
 FileText,Filter,FolderOpen,Landmark,Layers3,LockKeyhole,Search,ShieldCheck,Users,Wallet,AlertTriangle,LoaderCircle} from "lucide-react";
import type {catalogResponse,ExportFormat} from "../../lib/exports/catalog";
import "./simple.css";
type Catalog=ReturnType<typeof catalogResponse>;
type Preview={synthetic:boolean;title:string;reportCount:number;recordCount:number;outstanding:number;collections:number;disbursed:number;loans:number;registers:{id:string;title:string;rows:number;fields:number}[]};
const packages=[
 {id:"board",title:"Management & board",subtitle:"Portfolio, branch performance and risks",icon:BarChart3,tag:"LEADERSHIP"},
 {id:"credit",title:"Loans & customers",subtitle:"Applications, loan records and guarantors",icon:Wallet,tag:"CREDIT"},
 {id:"treasury",title:"Money & reconciliation",subtitle:"Disbursements, receipts, cash and collateral",icon:Landmark,tag:"FINANCE"},
 {id:"compliance",title:"Audit & compliance",subtitle:"Approvals, events and exception history",icon:ShieldCheck,tag:"CONTROLS"},
 {id:"all",title:"Entire business archive",subtitle:"All 19 registers plus summary and manifest",icon:Archive,tag:"HEAD OFFICE"}
];
const formats:{id:ExportFormat;title:string;help:string;icon:typeof FileSpreadsheet}[]=[
 {id:"xlsx",title:"Excel",help:"Analyze data",icon:FileSpreadsheet},
 {id:"pdf",title:"PDF",help:"Print or share",icon:FileText},
 {id:"docx",title:"Word",help:"Edit a report",icon:BookOpen},
 {id:"csv",title:"CSV",help:"Raw registers",icon:FileCode2},
 {id:"zip",title:"Full package",help:"All formats",icon:Archive}
];
const groupOrders=["Portfolio","Customers","Treasury","Risk & compliance","Operations"];
export default function ExportStudio({catalog,initialScope}:{catalog:Catalog,initialScope:string}){
 const [scope,setScope]=useState(catalog.datasets.some(d=>d.id===initialScope)||packages.some(p=>p.id===initialScope)?initialScope:"board");
 const [format,setFormat]=useState<ExportFormat>("xlsx"),[branch,setBranch]=useState("ALL");
 const [from,setFrom]=useState("2026-01-01"),[to,setTo]=useState("2026-12-31");
 const [advanced,setAdvanced]=useState(catalog.datasets.some(d=>d.id===initialScope)),[group,setGroup]=useState("Portfolio"),[search,setSearch]=useState("");
 const [preview,setPreview]=useState<Preview|null>(null),[previewError,setPreviewError]=useState(""),[loading,setLoading]=useState(false),[error,setError]=useState(""),[last,setLast]=useState("");
 const [details,setDetails]=useState(false);
 const selected=packages.find(p=>p.id===scope)||catalog.datasets.find(d=>d.id===scope);
 const list=catalog.datasets.filter(d=>d.group===group&&(d.title+" "+d.description).toLowerCase().includes(search.toLowerCase()));
 useEffect(()=>{
  const controller=new AbortController();setPreview(null);setPreviewError("");setLast("");
  fetch("/api/exports?"+new URLSearchParams({scope,branch,from,to}),{cache:"no-store",signal:controller.signal})
   .then(async r=>{const value=await r.json();if(!r.ok)throw Error(value?.error||"Report preview is unavailable");return value;})
   .then(data=>setPreview(data)).catch(e=>{if(e?.name!=="AbortError")setPreviewError(e instanceof Error?e.message:"Preview failed");});
  return ()=>controller.abort();
 },[scope,branch,from,to]);
 function choose(next:string){setScope(next);setError("");setLast("");setDetails(false);}
 async function download(){
  if(loading||!preview)return;setError("");setLast("");setLoading(true);
  try{
   const response=await fetch("/api/exports",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({scope,branch,from,to,format}),cache:"no-store"});
   if(!response.ok){let msg="Download failed";try{msg=(await response.json())?.error||msg;}catch{}throw Error(msg);}
   const file=await response.blob();if(!file.size)throw Error("Empty report file");
   const name=response.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1]||"Blue-Spark-Report."+format;
   const url=URL.createObjectURL(file);const a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);setLast(name);
  }catch(e){setError(e instanceof Error?e.message:"Unable to generate report");}finally{setLoading(false);}
 }
 const selectedFormat=formats.find(x=>x.id===format)!;
 return <main className="ex-wrap"><div className="ex-hero"><span>FINANCIAL REPORTING / BLUE SPARK</span><h1>Reports & downloads</h1><p>Choose the information you need, select a format and download a beautifully organized report.</p>
  <div className="ex-hero-chips"><span><FolderOpen size={15}/> {packages.length} report collections</span><span><FileSpreadsheet size={15}/> {catalog.datasets.length} registers</span><span><ShieldCheck size={15}/> Excel · PDF · Word · CSV</span></div></div>
 <div className="ex-safety"><ShieldCheck size={20}/><p><strong>Development demonstration.</strong> All reports are generated from fictional information. No actual Blue Spark customers, business data or real financial documents are available yet.</p></div>
 <div className="ex-layout"><section className="ex-left">
 <div className="ex-section"><header><div className="ex-section-number">1</div><div><h2>What would you like to download?</h2><p>Select a report category. You can choose an individual report below.</p></div></header>
 <div className="ex-categories">{packages.map(({id,title,subtitle,tag,icon:Icon})=><button key={id} onClick={()=>{choose(id);setAdvanced(false);}} className={"ex-category "+(scope===id?"active":"")}><span className="ex-cat-icon"><Icon size={22}/></span><div><b>{title}</b><small>{subtitle}</small></div><span className="ex-cat-tag">{tag}</span>{scope===id?<CheckCircle2 size={19}/>:<ChevronRight size={18}/>}</button>)}</div>
 <button className="ex-expander" onClick={()=>setAdvanced(v=>!v)} aria-expanded={advanced}><ClipboardList size={18}/><div><b>Need a specific register?</b><span>View all {catalog.datasets.length} individual reports grouped by business area.</span></div>{advanced?<ChevronDown size={17}/>:<ChevronRight size={17}/>}</button>
 {advanced&&<div className="ex-advanced"><div className="ex-group-tabs">{groupOrders.map(g=><button className={group===g?"active":""} key={g} onClick={()=>setGroup(g)}>{g}</button>)}</div><label className="ex-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a register..." aria-label="Search individual reports"/></label>
  <div className="ex-individuals">{list.map(d=><button key={d.id} onClick={()=>choose(d.id)} className={scope===d.id?"active":""}><div><b>{d.title}</b><small>{d.description}</small></div><span>{d.records} demo rows</span>{scope===d.id?<CheckCircle2 size={18}/>:<ChevronRight size={16}/>}</button>)}{!list.length&&<p>No matching reports.</p>}</div></div>}
 </div>
 <div className="ex-section"><header><div className="ex-section-number">2</div><div><h2>Which branch and period?</h2><p>Limit the report to exactly what you need.</p></div></header><div className="ex-filters">
  <label><span><Building2 size={15}/> Branch</span><select value={branch} onChange={e=>setBranch(e.target.value)}><option value="ALL">All branches</option>{catalog.branches.map(b=><option key={b}>{b}</option>)}</select></label>
  <label><span><CalendarDays size={15}/> From</span><input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
  <label><span><CalendarDays size={15}/> To</span><input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
 </div></div>
 <div className="ex-section"><header><div className="ex-section-number">3</div><div><h2>How would you like the file?</h2><p>Each format is professionally prepared for its purpose.</p></div></header><div className="ex-formats">{formats.map(({id,title,help,icon:Icon})=><button key={id} className={format===id?"active":""} onClick={()=>setFormat(id)}><Icon size={25}/><b>{title}</b><small>{help}</small>{format===id&&<Check size={16}/>}</button>)}</div>
 <div className="ex-hint"><ShieldCheck size={17}/><p>{format==="zip"?"The full package includes Excel, Word, PDF, individual CSV files and a checksum manifest.":format==="csv"?"For multiple reports, CSV downloads arrive as a ZIP of separate clearly named files.":"The selected report will be formatted with Blue Spark branding and readable financial columns."}</p></div>
 </div></section>
 <aside className="ex-summary"><div className="ex-summary-head"><span>READY TO PREPARE</span><h2>Your download</h2><p>A quick review before creating your file.</p></div>
 <div className="ex-selected"><span>SELECTED REPORT</span><b>{selected?.title||"Business report"}</b><small>{selected?"subtitle" in selected?selected.subtitle:selected.description:""}</small></div>
 <div className="ex-scope"><div><span>Branch</span><b>{branch==="ALL"?"All branches":branch}</b></div><div><span>Reporting period</span><b>{from} — {to}</b></div><div><span>File type</span><b>{selectedFormat.title}</b></div></div>
 <div className="ex-preview"><div><span>Report registers</span><b>{preview?preview.reportCount:"—"}</b></div><div><span>Demo records</span><b>{preview?preview.recordCount.toLocaleString("en-GH"):"—"}</b></div></div>
 <button className="ex-preview-toggle" onClick={()=>setDetails(v=>!v)}><FileText size={17}/> {details?"Hide included reports":"See which reports are included"} <ChevronDown size={15}/></button>
 {details&&<div className="ex-includes">{preview?.registers.map((r,i)=><div key={r.id}><span>{String(i+1).padStart(2,"0")}</span><b>{r.title}</b><small>{r.rows} rows</small></div>)||<p>Loading preview...</p>}</div>}
 {previewError&&<div className="ex-error" role="alert"><AlertTriangle size={17}/>{previewError}</div>}
 <div className="ex-download-box"><button onClick={download} disabled={loading||!preview||!!previewError}>{loading?<LoaderCircle size={20}/>:<Download size={20}/>} {loading?"Preparing your report...":"Download "+selectedFormat.title} <ArrowRight size={17}/></button>
 {error&&<div className="ex-error" role="alert">{error}</div>}
 {last&&<div className="ex-success" role="status"><CheckCircle2 size={18}/><span><b>Download created</b><small>{last}</small></span></div>}
 <p><LockKeyhole size={15}/> Real business exports will require authorized staff access and logged approval for sensitive information.</p></div></aside></div>
 <footer className="ex-footer"><span>© Blue Spark Synergy Group · Financial Reporting</span><Link href="/settings?tab=exports">Export privacy settings <ArrowRight size={15}/></Link></footer></main>;
}
