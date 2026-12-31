"use client";
import {useEffect,useState} from "react";
import {ShieldCheck,CheckCircle2,AlertTriangle,Clock3,ChevronRight,RefreshCw,Building2,ListChecks} from "lucide-react";
import type {launchReadiness} from "../../lib/control/launch-readiness";
type View=ReturnType<typeof launchReadiness>;
const label={ready:"Configured",attention:"Verify",blocked:"Action required"};
export default function LaunchReadiness(){
 const [data,setData]=useState<View|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[filter,setFilter]=useState<"all"|"blocked"|"attention"|"ready">("all");
 const load=async()=>{setBusy(true);setError("");try{const r=await fetch("/api/control/launch-readiness",{cache:"no-store"}),d=await r.json();if(!r.ok)throw Error(d.error||"Could not check readiness.");setData(d);}catch(e){setError((e as Error).message);}finally{setBusy(false)}};
 useEffect(()=>{void load()},[]);
 const filtered=data?.checks.filter(c=>filter==="all"||c.status===filter)||[],groups=[...new Set(filtered.map(c=>c.group))];
 return <div className="alerts-centre launch-centre"><header className="alerts-hero"><span className="alerts-hero-icon"><ShieldCheck size={29}/></span><div><h2>Launch readiness</h2><p>Review the actual institution configuration before accepting live borrowers or confirming external repayments.</p><div className="alerts-hero-tags"><span><ListChecks size={15}/> Real records only</span><span><ShieldCheck size={15}/> Read-only assessment</span></div></div><button className="alerts-refresh" disabled={busy} onClick={()=>void load()}><RefreshCw size={17}/> Refresh</button></header>
 {error&&<p className="calc-error" role="alert">{error}</p>}
 {!data?<div className="alerts-loading">Checking institution configuration…</div>:<>
 <div className="alerts-metrics launch-metrics"><div><span className="alerts-metric-icon teal"><CheckCircle2 size={20}/></span><small>Configured</small><strong>{data.summary.ready}</strong></div><div><span className="alerts-metric-icon amber"><Clock3 size={20}/></span><small>Needs verification</small><strong>{data.summary.attention}</strong></div><div><span className="alerts-metric-icon rose"><AlertTriangle size={20}/></span><small>Launch blockers</small><strong>{data.summary.blocked}</strong></div></div>
 <div className="alerts-strip"><span className={"alerts-dot "+(data.summary.blocked?"warn":"ready")}/><strong>{data.summary.blocked?"Not yet ready for unrestricted live lending":"Configuration checks passed — operational sign-off still required"}</strong><span className="alerts-muted">Checked {new Date(data.checkedAt).toLocaleString("en-GH",{timeZone:"Africa/Accra",dateStyle:"medium",timeStyle:"short"})}</span></div>
 <div className="alerts-tabs" role="tablist" aria-label="Readiness filter">{(["all","blocked","attention","ready"] as const).map(f=><button key={f} role="tab" aria-selected={filter===f} className={filter===f?"active":""} onClick={()=>setFilter(f)}>{f==="all"?"All checks":f==="blocked"?"Blockers":label[f]}</button>)}</div>
 <div className="alerts-groups">{groups.map(g=><section key={g} className="alerts-group"><header><span className="alerts-metric-icon blue"><ShieldCheck size={19}/></span><div><h3>{g}</h3></div></header>{filtered.filter(c=>c.group===g).map(c=><article className="launch-check" key={c.id}><div><strong>{c.title}</strong><span className={"alerts-onoff "+(c.status==="ready"?"on":c.status==="blocked"?"attention":"")}>{label[c.status]}</span></div><p>{c.detail}</p>{c.href?<a href={c.href}>{c.action||"Open settings"}<ChevronRight size={15}/></a>:c.action?<small>{c.action}</small>:null}</article>)}</section>)}</div>
 {filtered.length===0&&<div className="alerts-loading">No checks in this category.</div>}
 <section className="alerts-history launch-branches"><h3><Building2 size={19}/> Branch separation of duties</h3><p className="alerts-muted">Only active, real staff with valid assignments are counted. Regular staff require a separate reviewer; Super Administrators may authorize directly and are audited.</p>{data.branchRows.length?data.branchRows.map(b=><article key={b.id}><div><strong>{b.name}</strong><small>{b.originators} originator(s) · {b.reviewers} reviewer(s) · {b.cashiers} cashier(s) · {b.finance} finance checker(s)</small></div><span className={"alerts-onoff "+(b.lending&&b.transaction?"on":"attention")}>{b.lending&&b.transaction?"Configured":"Missing independent roles"}</span></article>):<p>No active real branches yet.</p>}</section>
 <section className="alerts-history launch-branches"><h3>Manual acceptance required</h3><ul>{data.manual.map(m=><li key={m}>{m}</li>)}</ul><p className="alerts-muted">This checklist does not change financial gates or certify regulatory compliance.</p></section>
 </>}
 </div>;
}
