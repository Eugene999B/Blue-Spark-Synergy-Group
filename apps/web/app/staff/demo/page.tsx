"use client";
import {useState} from "react";
import Link from "next/link";
import {Wallet,ClipboardCheck,Users,FileText,Search,Plus,ShieldCheck} from "lucide-react";
const demoLoans=[
{id:"BS-260184",name:"Abena Owusu",business:"Retail & provisions",amount:12000,branch:"Kumasi Central",status:"In review",className:"warning",date:"27 Dec 2026",initial:"AO"},
{id:"BS-260183",name:"Kwame Boateng",business:"Transportation",amount:8500,branch:"Adum",status:"Approved",className:"good",date:"26 Dec 2026",initial:"KB"},
{id:"BS-260182",name:"Akosua Mensah",business:"Fashion & textiles",amount:15000,branch:"Kumasi Central",status:"Pending",className:"muted",date:"26 Dec 2026",initial:"AM"},
{id:"BS-260181",name:"Yaw Asante",business:"Agriculture",amount:5000,branch:"Tafo",status:"Disbursed",className:"blue",date:"25 Dec 2026",initial:"YA"},
{id:"BS-260180",name:"Efua Amponsah",business:"Food services",amount:6500,branch:"Adum",status:"In review",className:"warning",date:"24 Dec 2026",initial:"EA"}];
const fmt=(value:number)=>"GH₵ "+value.toLocaleString("en-GH",{minimumFractionDigits:2,maximumFractionDigits:2});

export default function Dashboard(){
 const [search,setSearch]=useState(""),[branch,setBranch]=useState("All branches");
 const rows=demoLoans.filter(x=>(branch==="All branches"||x.branch===branch)&&[x.id,x.name,x.business,x.status].join(" ").toLowerCase().includes(search.toLowerCase()));
 const metrics=[["Applications",String(rows.length),FileText],["Requested",fmt(rows.reduce((sum,x)=>sum+x.amount,0)),Wallet],["Awaiting review",String(rows.filter(x=>["Pending","In review"].includes(x.status)).length),ClipboardCheck],["Approved / disbursed",String(rows.filter(x=>["Approved","Disbursed"].includes(x.status)).length),Users]] as const;
 return <main className="content"><div className="page-intro"><div><h1>Dashboard</h1></div><div className="actions"><Link className="secondary" href="/exports"><FileText size={17}/> Reports</Link><Link className="primary" href="/quote"><Plus size={18}/> New quote</Link></div></div>
 <div className="notice"><ShieldCheck size={17}/><span>Demo records only. No live transactions.</span></div>
 <section className="stats">{metrics.map(([label,value,Icon])=><article className="stat" key={label}><div className="stat-symbol cyan"><Icon size={20}/></div><p>{label}</p><strong>{value}</strong></article>)}</section>
 <section className="panel table-panel"><div className="panel-head table-title"><h2>Applications</h2><div className="table-tools"><label className="search"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search" aria-label="Search applications"/></label><select value={branch} onChange={e=>setBranch(e.target.value)} aria-label="Filter branch"><option>All branches</option>{["Kumasi Central","Adum","Tafo"].map(x=><option key={x}>{x}</option>)}</select></div></div>
 <div className="scroll"><table><thead><tr><th>Customer</th><th>Amount</th><th>Branch</th><th>Status</th><th>Date</th></tr></thead><tbody>{rows.map(x=><tr key={x.id}><td><div className="customer"><span className="customer-avatar">{x.initial}</span><div><strong>{x.name}</strong><small>{x.id}</small></div></div></td><td><strong>{fmt(x.amount)}</strong></td><td>{x.branch}</td><td><span className={"status "+x.className}>{x.status}</span></td><td>{x.date}</td></tr>)}</tbody></table>{!rows.length&&<p className="empty">No matches</p>}</div><div className="table-bottom"><span>{rows.length} records</span><Link href="/operations">View workflow</Link></div></section></main>;
}
