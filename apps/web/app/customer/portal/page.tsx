"use client";
import Link from "next/link";
import {STAFF_ORIGIN} from "../../../lib/portal-origins";
import {Activity,ArrowLeft,ArrowRight,CalendarCheck,CheckCircle2,ChevronRight,
 CircleDollarSign,Clock3,Download,FileText,Landmark,LockKeyhole,MessageSquareText,ShieldCheck,Wallet} from "lucide-react";
import "./portal.css";
const money=(amount:number)=>"GH₵ "+amount.toLocaleString("en-GH",{minimumFractionDigits:2,maximumFractionDigits:2});
const instalments=Array.from({length:12},(_,i)=>({number:i+1,due:new Date(Date.UTC(2027,0,11+i*7)).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"}),amount:(i<4?88334:88333)/100,status:i<3?"Example paid":"Upcoming"}));
export default function Page(){return <div className="cp-shell">
 <header className="cp-top"><Link href="/customer/login" className="cp-logo"><img src="/logo-official.svg" width={64} height={44} alt="Blue Spark Synergy Group"/><b>BLUE SPARK</b><small>MY ACCOUNT</small></Link><span><ShieldCheck size={16}/> CUSTOMER PORTAL / DEMO</span></header>
 <main className="cp-wrap"><div className="cp-intro"><h1>My account</h1></div>
 <div className="cp-alert"><LockKeyhole size={21}/><p><strong>Sample account.</strong> No live balance or payments.</p></div>
 <div className="cp-stat-grid"><article><span><Wallet size={21}/></span><small>Total repayment</small><b>{money(10600)}</b></article><article><span><CheckCircle2 size={21}/></span><small>Paid</small><b>{money(2650.02)}</b></article><article><span><Activity size={21}/></span><small>Outstanding</small><b>{money(7949.98)}</b></article></div>
 <div className="cp-grid"><section className="cp-card"><div className="cp-card-head"><div><h2>Loan details</h2><p>BS-SAMPLE-0001</p></div><span>DEMO ACTIVE</span></div><div className="cp-details">
 {[["Loan amount",money(10000)],["Principal + interest",money(10600)],["Repayment frequency","Weekly"],["Contractual period","3 × 4 weeks"],["Interest method","Flat · illustrative"],["Account holder","Fictional Customer"]].map(([name,val])=><div key={name}><span>{name}</span><b>{val}</b></div>)}
 </div></section>
 <section className="cp-card"><div className="cp-card-head"><div><h2>Repayment schedule</h2></div><CalendarCheck size={22}/></div>
 <div className="cp-instalments">{instalments.map(x=><div key={x.number}><span className={x.status==="Example paid"?"cp-complete":"cp-upcoming"}>{x.status==="Example paid"?<CheckCircle2 size={18}/>:<Clock3 size={18}/>}</span><div><b>Week {String(x.number).padStart(2,"0")}</b><small>Due {x.due}</small></div><strong>{money(x.amount)}</strong></div>)}</div></section></div>
 
 <div className="cp-bottom-link"><Link href="/customer/login"><ArrowLeft size={16}/> Back to customer sign-in</Link><a href={STAFF_ORIGIN}>Staff workspace <ArrowRight size={16}/></a></div>
 </main><footer className="cp-footer">© Blue Spark Synergy Group</footer></div>;}
