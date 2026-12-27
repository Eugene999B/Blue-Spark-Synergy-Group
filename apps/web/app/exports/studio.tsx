"use client";
import {useEffect,useMemo,useState} from "react";
import {Activity,Archive,ArrowLeft,ArrowRight,BarChart3,BookOpen,Building2,Check,CheckCircle2,ChevronRight,
 CalendarDays,ClipboardList,Database,Download,FileSpreadsheet,FileText,FileCode2,Filter,FolderOpen,Layers3,
 LockKeyhole,PackageCheck,Search,ShieldCheck,SlidersHorizontal,Users,Wallet,AlertTriangle,LoaderCircle} from "lucide-react";
import type {catalogResponse,ExportFormat} from "../../lib/exports/catalog";
import "./studio.css";
type Catalog=ReturnType<typeof catalogResponse>;
type Preview={synthetic:boolean;title:string;reportCount:number;recordCount:number;outstanding:number;collections:number;disbursed:number;loans:number;registers:{id:string;title:string;rows:number;fields:number}[]};
const formatData:{id:ExportFormat;name:string;desc:string;icon:typeof FileSpreadsheet;tag:string}[]=[
 {id:"zip",name:"Master Archive",desc:"Excel, Word, PDF, CSV registers and integrity manifest",icon:Archive,tag:"RECOMMENDED"},
 {id:"xlsx",name:"Microsoft Excel",desc:"Styled worksheets with searchable and filterable tables",icon:FileSpreadsheet,tag:"ANALYSE"},
 {id:"pdf",name:"Executive PDF",desc:"Print-ready, branded and paginated business dossier",icon:FileText,tag:"PRESENT"},
 {id:"docx",name:"Word Document",desc:"Editable management and compliance reporting",icon:BookOpen,tag:"EDIT"},
 {id:"csv",name:"CSV Data",desc:"Spreadsheet-friendly register data for analysis or imports",icon:FileCode2,tag:"DATA"}
];
const packIcons=[Layers3,BarChart3,Wallet,Activity,ShieldCheck];
const f=(n:number)=>"GH₵ "+Number(n||0).toLocaleString("en-GH",{minimumFractionDigits:2,maximumFractionDigits:2});
export default function ExportStudio({catalog}:{catalog:Catalog}){
 const [scope,setScope]=useState<string>("all"),[format,setFormat]=useState<ExportFormat>("zip"),[branch,setBranch]=useState("ALL");
 const [from,setFrom]=useState("2026-01-01"),[to,setTo]=useState("2026-12-31"),[group,setGroup]=useState("All groups"),[search,setSearch]=useState("");
 const [preview,setPreview]=useState<Preview|null>(null),[previewError,setPreviewError]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[last,setLast]=useState("");
 const [showLibrary,setShowLibrary]=useState(false);
 const visible=useMemo(()=>catalog.datasets.filter(d=>(group==="All groups"||d.group===group)&&(d.title+" "+d.description).toLowerCase().includes(search.toLowerCase())),[catalog.datasets,group,search]);
 const chosen=catalog.packs.find(p=>p.id===scope)||catalog.datasets.find(d=>d.id===scope);
 const selectedFormat=formatData.find(x=>x.id===format)!;
 useEffect(()=>{
  const ctrl=new AbortController();setPreview(null);setPreviewError("");
  const params=new URLSearchParams({scope,branch,from,to});
  fetch("/api/exports?"+params,{cache:"no-store",signal:ctrl.signal})
   .then(async r=>{const data=await r.json();if(!r.ok)throw Error(data?.error||"Preview unavailable");return data;})
   .then(v=>setPreview(v)).catch(e=>{if(e.name!=="AbortError")setPreviewError(e.message||"Unable to load report preview");});
  return ()=>ctrl.abort();
 },[scope,branch,from,to]);
 async function download(){
  if(busy)return;setBusy(true);setError("");setLast("");
  try{
   const r=await fetch("/api/exports",{method:"POST",headers:{"content-type":"application/json"},
     body:JSON.stringify({scope,branch,from,to,format}),cache:"no-store"});
   if(!r.ok){let message="Export failed";try{message=(await r.json()).error||message;}catch{}throw Error(message);}
   const blob=await r.blob();
   if(!blob.size)throw Error("Empty download response");
   const contentDisposition=r.headers.get("Content-Disposition")||"";
   const filename=contentDisposition.match(/filename="([^"]+)"/i)?.[1]||"Blue-Spark-Report."+format;
   const object=URL.createObjectURL(blob);const a=document.createElement("a");
   a.href=object;a.download=filename;document.body.appendChild(a);a.click();a.remove();
   window.setTimeout(()=>URL.revokeObjectURL(object),2000);
   setLast(filename);
  }catch(e){setError(e instanceof Error?e.message:"Unable to download report");}finally{setBusy(false);}
 }
 const choose=(id:string)=>{setScope(id);setLast("");setError("");setShowLibrary(false);};
 return <div className="es-shell">
  <div className="es-head">
   <a href="/" className="es-back"><ArrowLeft size={16}/> Command center</a>
   <div className="es-brand"><span>✦</span><div><b>BLUE SPARK</b><small>SYNERGY GROUP</small></div></div>
   <span className="es-head-status"><span/> DEVELOPMENT EDITION</span>
  </div>
  <main className="es-main">
   <section className="es-hero">
    <div className="es-orbit es-orbit-1"/><div className="es-orbit es-orbit-2"/>
    <div className="es-hero-content">
     <span className="es-kicker"><span/> BUSINESS INTELLIGENCE / EXPORT CENTER</span>
     <h1>Every detail.<br/><em>Beautifully documented.</em></h1>
     <p>Your financial operations, organized into management-ready intelligence packs, precise registers and meticulously prepared files.</p>
     <div className="es-hero-pills"><span><Layers3 size={15}/> {catalog.datasets.length} business registers</span>
       <span><Archive size={15}/> {catalog.packs.length} master packs</span><span><ShieldCheck size={15}/> Export integrity manifest</span></div>
    </div>
    <div className="es-hero-graphic" aria-hidden="true"><div className="es-floating-card">
      <div className="es-mini-top"><span><FileSpreadsheet size={20}/></span><i>BS / ANALYTICS</i></div><div className="es-mini-bar"/>
      <div className="es-mini-chart">{[30,46,41,61,52,72,63,84,69,91].map((v,i)=><span key={i} style={{height:v+"%"}}/>)}</div>
      <div className="es-mini-bottom"><span>Portfolio intelligence</span><b>01 — 19</b></div>
    </div></div>
   </section>
   <div className="es-alert"><ShieldCheck size={20}/><div><strong>Secure demonstration boundary</strong><p>Every record in this Export Center is fictional. Real customers, financial accounts, staff records and actual documents are not connected. Do not treat these files as a business backup.</p></div><span>DEMO ONLY</span></div>
   <div className="es-layout">
    <div className="es-config">
     <section className="es-panel">
      <div className="es-section-title"><div className="es-num">01</div><div><h2>Select a business intelligence pack</h2><p>Professional reporting collections designed around each management need</p></div></div>
      <div className="es-pack-grid">{catalog.packs.map((p,i)=>{
       const Icon=packIcons[i];return <button key={p.id} className={"es-pack "+(scope===p.id?"es-pack-selected":"")} onClick={()=>choose(p.id)}>
        <div className="es-pack-header"><span className="es-pack-icon"><Icon size={21}/></span><span className="es-pack-category">{p.category}</span>{scope===p.id&&<CheckCircle2 size={18} className="es-pack-check"/>}</div>
        <strong>{p.title}</strong><small>{p.short}</small><p>{p.description}</p>
       </button>;
      })}</div>
      <div className="es-library-toggle"><div><b>Individual report library</b><p>Choose exactly one register from the complete export catalog.</p></div>
       <button onClick={()=>setShowLibrary(v=>!v)} aria-expanded={showLibrary}><FolderOpen size={17}/>{showLibrary?"Hide library":"Explore 19 reports"}<ChevronRight size={15}/></button>
      </div>
      {showLibrary&&<div className="es-library"><div className="es-library-filter"><label><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search financial records..." aria-label="Search report library"/></label>
       <select value={group} onChange={e=>setGroup(e.target.value)} aria-label="Report group"><option>All groups</option>{catalog.groups.map(v=><option key={v}>{v}</option>)}</select></div>
       <div className="es-library-list">{visible.map(d=><button key={d.id} className={"es-lib-row "+(scope===d.id?"active":"")} onClick={()=>choose(d.id)}>
         <div className="es-lib-icon"><ClipboardList size={17}/></div><div><b>{d.title}</b><small>{d.description}</small></div><span>{d.records} rows</span><Check size={17}/></button>)}
        {!visible.length&&<p className="es-no-results">No report matches your search.</p>}</div></div>}
     </section>
     <section className="es-panel es-filter-panel">
      <div className="es-section-title"><div className="es-num">02</div><div><h2>Scope the report precisely</h2><p>Branch selection and calendar boundaries apply to generated records</p></div></div>
      <div className="es-filter-grid"><label><span><Building2 size={15}/> Business branch</span><select value={branch} onChange={e=>setBranch(e.target.value)}>
       <option value="ALL">All branches / Head Office</option>{catalog.branches.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
       <label><span><CalendarDays size={15}/> Start date</span><input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
       <label><span><CalendarDays size={15}/> End date</span><input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
      </div><div className="es-filter-note"><Filter size={15}/> Historical reports use individual business dates. Branch scorecards and product settings are dated snapshots.</div>
     </section>
     <section className="es-panel">
      <div className="es-section-title"><div className="es-num">03</div><div><h2>Choose your file experience</h2><p>One reporting model, intelligently presented for each file type</p></div></div>
      <div className="es-format-grid">{formatData.map(({id,name,desc,icon:Icon,tag})=><button key={id} className={"es-format "+(format===id?"es-format-selected":"")}
        onClick={()=>{setFormat(id);setError("");}}><div className="es-format-top"><span className="es-format-icon"><Icon size={24}/></span><span className="es-format-tag">{tag}</span></div>
       <b>{name}</b><small>{desc}</small><span className="es-format-radio">{format===id?<Check size={15}/>:null}</span></button>)}</div>
      <p className="es-format-advice">{format==="csv"&&scope!==catalog.datasets.find(d=>d.id===scope)?.id?
       "Multi-register CSV selections download as one ZIP containing an individually named CSV for every report.":
       format==="zip"?"The Master Archive contains a styled Excel workbook, printable PDF, editable Word report, separate CSV registers and a checksum manifest.":
       "Files preserve filtered report values, register names, classification markings and presentation metadata."}</p>
     </section>
    </div>
    <aside className="es-preview">
      <div className="es-preview-top"><div><span className="es-side-kicker">YOUR EXPORT</span><h2>Reporting brief</h2></div><span className="es-brief-mark"><BarChart3 size={21}/></span></div>
      <div className="es-selected-pack"><span>SELECTED CONTENT</span><b>{chosen?.title||"Business report"}</b><small>{chosen&&"description" in chosen?chosen.description:""}</small></div>
      <div className="es-preview-metrics">
        <div><span><Layers3 size={16}/> Registers</span><b>{preview?preview.reportCount:"—"}</b></div>
        <div><span><Database size={16}/> Rows included</span><b>{preview?preview.recordCount.toLocaleString("en-GH"):"—"}</b></div>
        <div><span><Wallet size={16}/> Demo outstanding</span><b>{preview?f(preview.outstanding):"—"}</b></div>
        <div><span><Activity size={16}/> Demo collections</span><b>{preview?f(preview.collections):"—"}</b></div>
      </div>
      {previewError&&<div className="es-error"><AlertTriangle size={16}/>{previewError}</div>}
      <div className="es-manifest-title"><span>CONTENTS PREVIEW</span><small>{preview?.reportCount||0} registers</small></div>
      <div className="es-manifest">{preview?.registers.map((r,i)=><div key={r.id}><span>{String(i+1).padStart(2,"0")}</span><div><b>{r.title}</b><small>{r.fields} fields</small></div><strong>{r.rows}</strong></div>)||<div className="es-manifest-loading"><LoaderCircle size={19}/> Preparing report index...</div>}</div>
      <div className="es-preview-bottom">
       <div className="es-choice"><span>FORMAT</span><strong>{selectedFormat.name}</strong></div>
       <button className="es-download" onClick={download} disabled={busy||!preview||!!previewError}>
        {busy?<LoaderCircle size={19} className="es-spin"/>:<Download size={19}/>} {busy?"Preparing download...":"Generate & download"} <ArrowRight size={18}/>
       </button>
       {error&&<div className="es-error" role="alert"><AlertTriangle size={16}/>{error}</div>}
       {last&&<div className="es-success" role="status"><CheckCircle2 size={17}/><div><b>File created successfully</b><small>{last}</small></div></div>}
       <p className="es-security"><LockKeyhole size={15}/> Demo records only. Real production downloads will require staff authentication, branch authorization and audited export approvals.</p>
      </div>
    </aside>
   </div>
   <section className="es-footer-features"><div><PackageCheck size={25}/><b>Consolidated archives</b><p>One structured ZIP with an index, multiple formats and SHA-256 file digests.</p></div>
    <div><SlidersHorizontal size={25}/><b>Defined reporting scopes</b><p>Branch and date filters are applied before any document is generated.</p></div>
    <div><FileSpreadsheet size={25}/><b>Beautiful by default</b><p>Typography, sheet styling, headers, page breaks, data types and consistent naming.</p></div>
   </section>
   <footer className="es-footer"><span>© Blue Spark Synergy Group</span><span>Export & Intelligence Studio / Development edition</span></footer>
  </main>
 </div>;
}
