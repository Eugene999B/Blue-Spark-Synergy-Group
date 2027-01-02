"use client";
import {useState} from "react";
import {Download,FileText,History} from "lucide-react";
import {downloadControl} from "../../components/workspace-shell";
import type {Application} from "../../lib/control/engine";
type RecordRow={id:string;kind:string;issuedAt:string;issuedBy:string;sha256:string;termsVersion?:number};
const names:Record<string,string>={acknowledgement:"Application acknowledgement",schedule:"Repayment schedule",disclosure:"Credit disclosure",agreement:"Proposed loan agreement"};
export default function LoanDocumentActions({application:a}:{application:Application}){
 const [busy,setBusy]=useState(""),[error,setError]=useState(""),[records,setRecords]=useState<RecordRow[]|null>(null);
 async function refresh(){const r=await fetch("/api/control/documents/list",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id:a.id}),cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error||"Cannot load documents.");setRecords(d.documents);}
 async function run(key:string,fn:()=>Promise<void>){setBusy(key);setError("");try{await fn();}catch(e){setError(e instanceof Error?e.message:"Document unavailable.");}finally{setBusy("");}}
 const priced=!!a.price?.schedule?.length;
 if(a.legacyImported)return <div className="bs-inline-notice"><FileText size={20}/> Historical contract · Open the loan account for its dated repayment schedule and payment records.</div>;
 if(a.id.startsWith("bs-test-v1-"))return <div className="bs-inline-notice"><FileText size={20}/> Synthetic loan file · No legally verifiable documents issued. Contract figures and schedules remain available for inspection.</div>;
 return <div className="case-documents"><div className="bs-section-head"><div><h3>Loan documents</h3><p>Branded, printable PDFs with verifiable references.</p></div><FileText size={24}/></div><div className="case-doc-grid">{Object.entries(names).map(([kind,title])=><button type="button" key={kind} disabled={!!busy||(kind!=="acknowledgement"&&!priced)||(kind==="agreement"&&a.status!=="approved")} onClick={()=>run(kind,async()=>{await downloadControl("documents",{id:a.id,kind},"blue-spark-"+kind+".pdf");await refresh();})}><FileText size={20}/><span>{title}</span><Download size={17}/></button>)}</div><p className="bs-help">An agreement requires approval. These are not payment receipts.</p>{error&&<p role="alert" className="calc-error">{error}</p>}<button type="button" className="bs-secondary" disabled={!!busy} onClick={()=>run("history",refresh)}><History size={17}/>{records===null?"Issued documents":"Refresh history"}</button>{records!==null&&<div className="case-history">{records.length?records.map(d=><div className="case-file-row" key={d.id}><FileText size={19}/><div><strong>{names[d.kind]||d.kind}</strong><small>{d.id} · {new Date(d.issuedAt).toLocaleDateString("en-GH")}{d.termsVersion?" · Terms v"+d.termsVersion:""}</small></div><button type="button" aria-label={"Download "+d.id} disabled={!!busy} onClick={()=>run(d.id,()=>downloadControl("documents/download",{id:d.id},d.id+".pdf"))}><Download size={18}/></button></div>):<p>No documents issued yet.</p>}</div>}</div>;
}
