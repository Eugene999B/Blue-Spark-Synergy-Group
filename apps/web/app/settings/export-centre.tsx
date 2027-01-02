"use client";
import {useEffect,useRef,useState} from "react";
import {BarChart3,CalendarRange,Check,ChevronDown,Download,FileSpreadsheet,FileText,FileType,Filter,FolderOpen,RefreshCw,Search,ShieldCheck,Table2} from "lucide-react";
import {canBuildReport,dayNow,displayCell,formatNames,maxRows,reportDefinitions,reportKinds,type ChartData,type ReportFilter,type ReportFormat,type ReportKind,type ReportPacket} from "../../lib/control/export-model";
import {downloadControl} from "../../components/workspace-shell";
import "./export-centre.css";

const categories=["Lending","Finance","Operations","Administration"] as const;
const formats=[{id:"pdf",icon:FileText,label:"PDF",desc:"Branded printable report"},{id:"xlsx",icon:FileSpreadsheet,label:"Excel",desc:"Editable workbook & charts"},{id:"docx",icon:FileType,label:"Word",desc:"Editable document & tables"},{id:"csv",icon:Table2,label:"CSV",desc:"Clean spreadsheet data"}] as const;
const palette=["#3170cf","#158c80","#cc9228","#8065ce","#d5655e","#379cc2","#77944e","#a36d97"];
function defaultFilters(kind:ReportKind):ReportFilter {return {kind,from:kind==="financial-statements"?dayNow().slice(0,4)+"-01-01":"",to:kind==="financial-statements"?dayNow():"",branchId:"all",status:"all",source:"all",query:""}}
function Chart({chart}:{chart:ChartData}){
 const max=Math.max(1,...chart.points.map(p=>Math.abs(p.value)));
 return <article className="ex-chart"><h3>{chart.title}</h3>{!chart.points.length?<p>No matching records.</p>:<div className="ex-bars" role="img" aria-label={chart.title+": "+chart.points.map(p=>p.label+" "+displayCell(p.value,chart.unit)).join(", ")}>{chart.points.map((p,i)=><div key={p.label} className="ex-bar-row"><div><span>{p.label}</span><strong>{displayCell(p.value,chart.unit)}</strong></div><div className="ex-track"><i style={{width:Math.abs(p.value)/max*100+"%",background:palette[i%palette.length]}}/></div></div>)}</div>}{chart.points.some(p=>p.value<0)&&<small>Bar length shows magnitude; values retain their signs.</small>}</article>;
}
export default function ExportCentre({viewer,branches}:{viewer:{roleId:string;permissions:readonly string[]};branches:{id:string;name:string;active:boolean}[]}){
 const allowed=reportKinds.filter(k=>canBuildReport(k,viewer.permissions,viewer.roleId));
 const [filters,setFilters]=useState<ReportFilter>(()=>defaultFilters(allowed[0]||"portfolio"));
 const [packet,setPacket]=useState<ReportPacket|null>(null),[previewKey,setPreviewKey]=useState(""),[busy,setBusy]=useState(false),[downloading,setDownloading]=useState<ReportFormat|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const sequence=useRef(0),definition=reportDefinitions[filters.kind],key=JSON.stringify(filters),fresh=!!packet&&previewKey===key;
 const preview=async(next:ReportFilter)=>{
  const id=++sequence.current;setBusy(true);setError("");setNotice("");
  try{const r=await fetch("/api/control/exports/preview",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(next),cache:"no-store"});const data=await r.json();if(!r.ok)throw Error(data.error||"Report could not be prepared.");if(id===sequence.current){setPacket(data as ReportPacket);setPreviewKey(JSON.stringify(next));}}
  catch(e){if(id===sequence.current)setError(e instanceof Error?e.message:"Report could not be prepared.");}finally{if(id===sequence.current)setBusy(false);}
 };
 useEffect(()=>{const params=new URLSearchParams(location.search),requested=params.get("report");const initial=allowed.includes(requested as ReportKind)?defaultFilters(requested as ReportKind):filters;if(reportDefinitions[initial.kind].dateBasis){if(params.has("from"))initial.from=params.get("from")||"";if(params.has("to"))initial.to=params.get("to")||"";}setFilters(initial);void preview(initial);return()=>{sequence.current++};},[]);
 function update(part:Partial<ReportFilter>){setFilters(old=>({...old,...part}));setNotice("");}
 function selectKind(kind:ReportKind){const next=defaultFilters(kind);setFilters(next);setPacket(null);void preview(next);}
 function period(preset:string){const today=dayNow();let from="",to="";if(preset!=="all"){to=today;from=preset==="today"?today:preset==="month"?today.slice(0,7)+"-01":preset==="year"?today.slice(0,4)+"-01-01":new Date(Date.parse(today)-6*86400000).toISOString().slice(0,10);}update({from,to});}
 async function download(format:ReportFormat){if(!fresh||!packet||busy||downloading)return;setDownloading(format);setError("");setNotice("");try{await downloadControl("exports/download",{...filters,format},"blue-spark-"+filters.kind+"-"+dayNow()+"."+format);setNotice(formatNames[format]+" download started.");}catch(e){setError(e instanceof Error?e.message:"Download failed.");}finally{setDownloading(null);}}
 const fields=packet?.kind===filters.kind?packet.availableColumns:[],selected=filters.columns||fields.map(c=>c.id);
 const canDownload=fresh&&!busy&&!downloading;
 return <div className="ex-centre">
 <header className="ex-hero"><div><div className="ex-hero-kicker"><FolderOpen size={16}/> BLUE SPARK · REPORTING</div><h2>Export Centre</h2><p>Create a tailored report, review its figures and charts, and download it in your preferred format.</p></div><div className="ex-hero-art" aria-hidden="true"><BarChart3 size={56} strokeWidth={1.6}/><span><FileSpreadsheet size={23}/><FileText size={23}/></span></div></header>
 <div className="ex-builder">
 <form className="ex-filter" onSubmit={e=>{e.preventDefault();void preview(filters).then(()=>{if(window.matchMedia("(max-width: 1000px)").matches)document.getElementById("ex-results")?.scrollIntoView({behavior:"smooth",block:"start"});});}}>
 <div className="ex-section-heading"><Filter size={20}/><h3>Report builder</h3></div>
 <label className="ex-label">Report category<select value={filters.kind} onChange={e=>selectKind(e.target.value as ReportKind)}>{categories.map(cat=>{const items=allowed.filter(k=>reportDefinitions[k].category===cat);return items.length?<optgroup key={cat} label={cat}>{items.map(k=><option key={k} value={k}>{reportDefinitions[k].title}</option>)}</optgroup>:null;})}</select></label>
 <p className="ex-description">{definition.description}</p>
 {definition.dateBasis?<><div className="ex-section-heading ex-divider"><CalendarRange size={18}/><h3>Date range</h3></div><small>{definition.dateBasis}</small><div className="ex-presets">{[["all","All dates"],["today","Today"],["week","Last 7 days"],["month","This month"],["year","This year"]].map(([id,label])=><button type="button" key={id} onClick={()=>period(id)}>{label}</button>)}</div><div className="ex-dates"><label className="ex-label">From<input aria-label="From date" type="date" value={filters.from||""} max={filters.to||dayNow()} onChange={e=>update({from:e.target.value})}/></label><label className="ex-label">Through<input aria-label="Through date" type="date" value={filters.to||""} min={filters.from||undefined} max={dayNow()} onChange={e=>update({to:e.target.value})}/></label></div></>:<div className="ex-info"><CalendarRange size={17}/> Current register — dates are not recorded.</div>}
 {definition.branch&&<label className="ex-label">Branch<select value={filters.branchId} onChange={e=>update({branchId:e.target.value})}><option value="all">All permitted branches</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}{!b.active?" (inactive)":""}</option>)}{filters.kind==="staff"&&viewer.permissions.includes("scope.all")&&<option value="head-office">Head Office</option>}</select></label>}
 {!!definition.statuses.length&&<label className="ex-label">{definition.statusLabel||"Status"}<select value={filters.status} onChange={e=>update({status:e.target.value})}><option value="all">All {definition.statusLabel?.toLowerCase()||"statuses"}</option>{definition.statuses.map(s=><option key={s}>{s}</option>)}</select></label>}
 {filters.kind!=="financial-statements"&&<label className="ex-label">Search<div className="ex-search"><Search size={16}/><input placeholder="Reference, branch or other value" value={filters.query||""} maxLength={100} onChange={e=>update({query:e.target.value})}/></div></label>}
 <label className="ex-label">Record source<select value={filters.source} onChange={e=>update({source:e.target.value as ReportFilter["source"]})}><option value="all">All records (including test)</option><option value="real">Recorded business only</option><option value="test">Synthetic test only</option></select></label>
 {fields.length>0&&<details className="ex-fields"><summary><span><Table2 size={17}/> Choose columns <small>{selected.length}/{fields.length}</small></span><ChevronDown size={16}/></summary><button type="button" className="ex-text-button" onClick={()=>update({columns:undefined})}>Select all columns</button><div>{fields.map(c=><label key={c.id}><input type="checkbox" checked={selected.includes(c.id)} disabled={selected.length===1&&selected.includes(c.id)} onChange={e=>update({columns:e.target.checked?[...selected,c.id]:selected.filter(x=>x!==c.id)})}/>{c.label}</label>)}</div><small>Record source is always included.</small></details>}
 <button className="ex-run" type="submit" disabled={busy||!!downloading}><RefreshCw size={17} className={busy?"ex-spin":""}/>{busy?"Preparing report…":"Run report"}</button>
 </form>
 <section className="ex-content" id="ex-results">
 {error&&<div className="ex-error" role="alert">{error}</div>}{notice&&<div className="ex-success" role="status"><Check size={17}/>{notice}</div>}
 {(!fresh&&!busy)&&<div className="ex-info" role="status"><RefreshCw size={18}/> Filters changed. Run report to update the preview and enable downloads.</div>}
 {busy&&<div className="ex-info" role="status"><RefreshCw className="ex-spin" size={18}/> Preparing your filtered report…</div>}
 {packet&&fresh&&<><div className="ex-preview-head"><div><span className="ex-label-tag">REPORT PREVIEW</span><h2>{packet.title}</h2><p>{packet.scope} · {packet.period}</p></div><span className="ex-count">{packet.rowCount.toLocaleString()} rows</span></div>
 {packet.includesTest&&<div className="ex-warning"><ShieldCheck size={19}/><div><strong>Pre-launch test data included</strong><small>Fictional records are identified in the report. Do not treat these figures as genuine business activity.</small></div></div>}
 <div className="ex-metrics">{packet.metrics.map((m,i)=><article key={m.label} style={{borderTopColor:palette[i%palette.length]}}><small>{m.label}</small><strong>{displayCell(m.value,m.type)}</strong></article>)}</div>

 <div className="ex-download-panel"><div className="ex-section-heading"><Download size={20}/><h3>Download report</h3></div><div className="ex-formats">{formats.map(f=><button className={"ex-format ex-format-"+f.id} key={f.id} disabled={!canDownload||packet.rowCount>maxRows[f.id]} onClick={()=>void download(f.id)}><span className="ex-format-icon"><f.icon size={24}/></span><span><strong>{f.label}</strong><small>{packet.rowCount>maxRows[f.id]?"Narrow to "+maxRows[f.id].toLocaleString()+" rows":downloading===f.id?"Preparing…":f.desc}</small></span><Download size={16}/></button>)}</div><small>Downloads use the latest matching records and include the chosen columns, with report notes and charts in the document formats.</small></div>
 <div className="ex-charts">{packet.charts.map(c=><Chart key={c.title} chart={c}/>)}</div>
 <article className="ex-table-panel"><div className="ex-section-heading"><Table2 size={20}/><h3>Detailed records</h3></div><small>Showing {Math.min(25,packet.rowCount).toLocaleString()} of {packet.rowCount.toLocaleString()} rows · {packet.columns.length} columns</small>{packet.rows.length?<div className="ex-table-scroll" tabIndex={0} role="region" aria-label="Filtered report table"><table><thead><tr>{packet.columns.map(c=><th key={c.id}>{c.label}</th>)}</tr></thead><tbody>{packet.rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j} className={packet.columns[j].type==="money"?"ex-money":""}>{displayCell(v,packet.columns[j].type)}</td>)}</tr>)}</tbody></table></div>:<p className="ex-info">No records match the selected filters.</p>}</article>
 <details className="ex-notes"><summary>Report notes and calculation basis</summary><ul>{packet.notes.map((n,i)=><li key={i}>{n}</li>)}</ul></details>
 </>}
 </section></div></div>;
}
