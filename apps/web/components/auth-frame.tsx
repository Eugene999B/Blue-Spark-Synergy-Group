import ThemeToggle from "./theme-toggle";
import type {ReactNode} from "react";
import {ArrowUpRight,ShieldCheck,Smartphone,BriefcaseBusiness} from "lucide-react";
import {COMPANY_ORIGIN,CUSTOMER_ORIGIN} from "../lib/portal-origins";
import "../app/settings/settings.css";
import "./auth-frame.css";

export default function AuthFrame({audience,title,description,children}:{audience:"staff"|"customer";title:string;description?:string;children:ReactNode}){
 const staff=audience==="staff";
 return <main className="bs-auth-page bs-auth-v4" data-audience={audience}>
  <section className="auth-v4-main">
   <header className="auth-v4-header"><a href={COMPANY_ORIGIN+"/"} className="auth-v4-brand"><img src="/logo-official.svg" alt=""/><span>Blue Spark<small>SYNERGY GROUP</small></span></a><div className="bs-header-tools"><span className="auth-v4-audience">{staff?"Private portal":"Customer portal"}</span><ThemeToggle/></div></header>
   <div className="auth-v4-body"><div className="auth-v4-card"><div className="auth-v4-heading"><span className="auth-v4-mark">{staff?<BriefcaseBusiness size={23}/>:<Smartphone size={23}/>}</span><h1>{title}</h1>{description&&<p>{description}</p>}</div>{children}</div></div>
   <footer className="auth-v4-footer"><span><ShieldCheck size={16}/> {staff?"Authorized users only":"Secure account access"}</span><div><a href={COMPANY_ORIGIN+"/company/help"}>Help</a>{staff?<a href={CUSTOMER_ORIGIN+"/customer/login"}>Customer portal <ArrowUpRight size={13}/></a>:<a href={COMPANY_ORIGIN+"/company/security"}>Security &amp; privacy</a>}</div></footer>
  </section>
  <aside className={"auth-v4-visual "+(staff?"auth-v4-staff-visual":"auth-v4-customer-visual")}><div className="auth-v4-visual-head"><span className="auth-v4-visual-symbol">{staff?<BriefcaseBusiness size={25}/>:<Smartphone size={25}/>}</span><div><h2>{staff?"Work with confidence.":"Your account. Your way."}</h2><p>{staff?"Manage your responsibilities or monitor your ownership in one secure workspace.":"Track your loans, repayment information and messages in one place."}</p></div></div><div className="auth-v4-picture"><img src={staff?"/images/enterprise-work.webp":"/images/mobile-account.webp"} alt={staff?"Entrepreneur working on a laptop beside packaged products":"A woman looking at her mobile phone"}/></div><div className="auth-v4-photo-info"><small>Illustrative photography · <a href={staff?"https://www.pexels.com/photo/a-woman-typing-while-looking-at-boxes-7552726/":"https://www.pexels.com/photo/portrait-of-a-happy-woman-in-lagos-using-smartphone-30689110/"} target="_blank" rel="noreferrer">{staff?"Hanna Pad":"Ninthgrid"} / Pexels</a> · Not Blue Spark staff or customers.</small></div></aside>
 </main>;
}
