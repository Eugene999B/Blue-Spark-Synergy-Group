import ThemeToggle from "./theme-toggle";
import type {ReactNode} from "react";
import {ArrowUpRight,ShieldCheck} from "lucide-react";
import {COMPANY_ORIGIN,CUSTOMER_ORIGIN,STAFF_ORIGIN} from "../lib/portal-origins";
import "../app/settings/settings.css";
import "./auth-frame.css";

export default function AuthFrame({audience,title,description,children}:{audience:"staff"|"customer";title:string;description?:string;children:ReactNode}){
 const staff=audience==="staff";
 return <main className="bs-auth-page bs-auth-v4">
  <section className="auth-v4-main">
   <header className="auth-v4-header"><a href={COMPANY_ORIGIN+"/"} className="auth-v4-brand"><img src="/logo-official.svg" alt=""/><span>Blue Spark<small>SYNERGY GROUP</small></span></a><div className="bs-header-tools"><span className="auth-v4-audience">{staff?"Staff portal":"Customer portal"}</span><ThemeToggle/></div></header>
   <div className="auth-v4-body"><div className="auth-v4-card"><div className="auth-v4-heading"><h1>{title}</h1>{description&&<p>{description}</p>}</div>{children}</div></div>
   <footer className="auth-v4-footer"><span><ShieldCheck size={16}/> {staff?"Authorized staff only":"Secure account access"}</span><div><a href={COMPANY_ORIGIN+"/company/help"}>Help</a><a href={staff?CUSTOMER_ORIGIN+"/customer/login":STAFF_ORIGIN+"/staff/login"}>{staff?"Customer portal":"Staff portal"} <ArrowUpRight size={13}/></a></div></footer>
  </section>
  <aside className="auth-v4-visual"><img src="/images/ghana-tailoring.webp" alt="Tailoring and patterned textile work in Ghana"/><div className="auth-v4-photo-info"><span>Ghanaian tailoring · Local enterprise</span><small><a href="https://commons.wikimedia.org/wiki/File:Tailor_77.jpg" target="_blank" rel="noreferrer">Amuzujoe</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a> · resized &amp; cropped</small></div></aside>
 </main>;
}
