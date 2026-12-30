import ThemeToggle from "../components/theme-toggle";
import Image from "next/image";
import { STAFF_ORIGIN,CUSTOMER_ORIGIN,COMPANY_ORIGIN } from "../lib/portal-origins";
import { companyProfile } from "../lib/company-profile";
import { ArrowRight,ArrowUpRight,Phone,Mail,MapPin,FileText,LifeBuoy,UserRound,ShieldCheck,Wallet,ClipboardCheck } from "lucide-react";
import "./home.css";
import {publicMetadata} from "../lib/search-metadata";
export function generateMetadata(){return publicMetadata("Blue Spark Synergy Group | Microcredit & Customer Support in Ghana","Enquire about loans, learn about application requirements and repayment terms, and access the official Blue Spark Synergy Group customer portal in Ghana.",COMPANY_ORIGIN+"/",true);}
const structuredData={"@context":"https://schema.org","@graph":[{"@type":"Organization","@id":COMPANY_ORIGIN+"/#organization",name:"Blue Spark Synergy Group",url:COMPANY_ORIGIN+"/",logo:{"@type":"ImageObject",url:COMPANY_ORIGIN+"/images/brand-logo.png",contentUrl:COMPANY_ORIGIN+"/images/brand-logo.png",width:512,height:512}},{"@type":"WebSite","@id":COMPANY_ORIGIN+"/#website",name:"Blue Spark Synergy Group",url:COMPANY_ORIGIN+"/",publisher:{"@id":COMPANY_ORIGIN+"/#organization"},inLanguage:"en-GH"}]};
export const dynamic="force-dynamic";
export default async function Home(){
 const profile=await companyProfile();const contact=profile.contact;
 return <main className="public-home">
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structuredData).replace(/</g,"\\u003c")}}/>
  <header className="public-header"><div className="public-container public-header-inner">
   <a href="/" className="public-brand"><img src="/logo-official.svg" alt="Blue Spark Synergy Group official logo"/><span><strong>Blue Spark</strong><small>SYNERGY GROUP</small></span></a>
   <nav aria-label="Main navigation"><a href="#services">Loan services</a><a href="#how-it-works">How it works</a><a href="/company/help">Support</a></nav>
   <div className="public-header-actions"><ThemeToggle/><a className="public-staff-link" href={STAFF_ORIGIN}>Staff sign in</a><a className="public-button small" href={CUSTOMER_ORIGIN+"/customer/login"}><UserRound size={17}/> <span>Customer sign in</span><ArrowUpRight size={15}/></a></div>
  </div></header>
  <section className="public-hero"><div className="public-container public-hero-grid">
   <div className="public-hero-copy"><p className="public-eyebrow">Microcredit in Ghana</p><h1>Finance for<br className="desktop-break"/> the business<br className="desktop-break"/> <em>you’re building.</em></h1><p>Explore loan options, understand your repayment terms and manage your Blue Spark account — wherever business takes you.</p>
    <div className="public-cta"><a className="public-button" href="/company/help">Talk to our team <ArrowRight size={19}/></a><a className="public-outline" href={CUSTOMER_ORIGIN+"/customer/login"}>My account <ArrowUpRight size={18}/></a></div>
   </div>
   <figure className="public-hero-figure"><div className="public-hero-visual"><Image src="/images/ghana-tailoring.webp" alt="Close-up of a tailor sewing patterned fabric in Ghana" fill priority sizes="(max-width: 800px) 100vw, (max-width: 1300px) 50vw, 650px" className="public-hero-image"/></div><figcaption><span>Tailoring in Ghana</span><small>Photo: <a href="https://commons.wikimedia.org/wiki/File:Tailor_77.jpg" target="_blank" rel="noreferrer">Amuzujoe</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a> · resized &amp; cropped</small></figcaption></figure>
  </div></section>
  <section className="public-services-section" id="services"><div className="public-container">
   <div className="public-section-head"><h2>How can we help?</h2><a className="public-text-link" href="/company/help">Get help <ArrowUpRight size={17}/></a></div>
   <div className="public-services">
    <a className="public-service" href="/company/help?topic=loan"><span className="public-service-icon"><Wallet size={25}/></span><div><h3>Loan enquiries</h3><p>Explore loan requirements and repayment options.</p></div><ArrowUpRight className="public-service-arrow" size={20}/></a>
    <a className="public-service" href="/company/help?topic=account"><span className="public-service-icon"><UserRound size={25}/></span><div><h3>My account</h3><p>Access your applications, loan information and messages.</p></div><ArrowUpRight className="public-service-arrow" size={20}/></a>
    <a className="public-service" href="/company/help?topic=access"><span className="public-service-icon"><LifeBuoy size={25}/></span><div><h3>Account support</h3><p>Get help with activation, enquiries and account access.</p></div><ArrowUpRight className="public-service-arrow" size={20}/></a>
   </div>
  </div></section>
  <section className="public-process-section" id="how-it-works"><div className="public-container public-process-grid">
   <div><h2>Know your loan before you borrow.</h2><p>Loan amounts, charges and repayment terms depend on approved company policy and individual assessment.</p><a className="public-text-link" href="/company/help?topic=loan">Ask about loan requirements <ArrowRight size={17}/></a></div>
   <ol className="public-steps"><li><span><FileText size={22}/></span><div><h3>Enquire &amp; apply</h3><p>Discuss your needs and required documents.</p></div></li><li><span><ClipboardCheck size={22}/></span><div><h3>Review your offer</h3><p>Understand the cost, dates and conditions before accepting.</p></div></li><li><span><ShieldCheck size={22}/></span><div><h3>Manage your account</h3><p>Keep track of your loan and payment information.</p></div></li></ol>
  </div></section>
  <section className="public-contact-section" id="contact"><div className="public-container public-contact-grid">
   <div><h2>Let’s talk about your next step.</h2><p>Speak with Blue Spark for help with loan enquiries and your account.</p><a href="/company/help" className="public-button">Contact &amp; support <ArrowRight size={18}/></a></div>
   <div className="public-contact"><h3>Contact details</h3>{contact&&(contact.phone||contact.email||contact.address||contact.city||contact.supportPhone||contact.supportEmail||contact.whatsapp)?<div className="public-contact-list">{contact.phone&&<a href={"tel:"+contact.phone}><Phone size={18}/>{contact.phone}</a>}{contact.email&&<a href={"mailto:"+contact.email}><Mail size={18}/>{contact.email}</a>}{contact.supportPhone&&contact.supportPhone!==contact.phone&&<a href={"tel:"+contact.supportPhone}><Phone size={18}/>Support: {contact.supportPhone}</a>}{contact.supportEmail&&contact.supportEmail!==contact.email&&<a href={"mailto:"+contact.supportEmail}><Mail size={18}/>{contact.supportEmail}</a>}{contact.whatsapp&&<a href={"https://wa.me/"+contact.whatsapp.replace(/\D/g,"")} target="_blank" rel="noreferrer"><LifeBuoy size={18}/>WhatsApp {contact.whatsapp}</a>}{(contact.address||contact.city)&&<p><MapPin size={18}/>{[contact.address,contact.city].filter(Boolean).join(", ")}</p>}</div>:<p>Contact your assigned Blue Spark representative or office.</p>}</div>
  </div></section>
  <footer className="public-footer"><div className="public-container"><div className="public-footer-main"><a href="/" className="public-brand"><img src="/logo-official.svg" alt=""/><span><strong>Blue Spark</strong><small>SYNERGY GROUP</small></span></a><div className="public-footer-links"><a href="#services">Loan services</a><a href="/company/help">Support</a><a href="/company/security">Security &amp; privacy</a><a href={STAFF_ORIGIN}>Staff sign in</a></div></div><p>© {new Date().getFullYear()} {profile.name}</p></div></footer>
 </main>;
}
