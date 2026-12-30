import ThemeToggle from "../components/theme-toggle";
import Image from "next/image";
import { STAFF_ORIGIN,CUSTOMER_ORIGIN,COMPANY_ORIGIN } from "../lib/portal-origins";
import { companyProfile } from "../lib/company-profile";
import { ArrowRight,ArrowUpRight,Phone,Mail,MapPin,FileText,LifeBuoy,UserRound,ShieldCheck,Wallet,ClipboardCheck,MessageCircle,Clock,Smartphone,ChevronDown } from "lucide-react";
import "./landing.css";
import {publicMetadata} from "../lib/search-metadata";

const customerLogin=CUSTOMER_ORIGIN+"/customer/login";
const loanHelp="/company/help?topic=loan";
const structuredData={"@context":"https://schema.org","@graph":[{"@type":"Organization","@id":COMPANY_ORIGIN+"/#organization",name:"Blue Spark Synergy Group",url:COMPANY_ORIGIN+"/",logo:{"@type":"ImageObject",url:COMPANY_ORIGIN+"/images/brand-logo.png",contentUrl:COMPANY_ORIGIN+"/images/brand-logo.png",width:512,height:512}},{"@type":"WebSite","@id":COMPANY_ORIGIN+"/#website",name:"Blue Spark Synergy Group",url:COMPANY_ORIGIN+"/",publisher:{"@id":COMPANY_ORIGIN+"/#organization"},inLanguage:"en-GH"}]};
export function generateMetadata(){return publicMetadata("Blue Spark Synergy Group | Microcredit & Customer Support in Ghana","Explore microcredit, find out how to apply, understand your repayment terms and access your official Blue Spark customer account in Ghana.",COMPANY_ORIGIN+"/",true);}
export const dynamic="force-dynamic";

const pathways=[
 {title:"Explore a loan",text:"Discover what you need to apply and how our team reviews loan requests.",href:loanHelp,action:"Loan enquiries",Icon:Wallet,tone:"loan"},
 {title:"Manage my account",text:"See your loan information, repayment schedule, documents and messages.",href:customerLogin,action:"Customer portal",Icon:Smartphone,tone:"account"},
 {title:"Get account help",text:"Activate your account, reset your PIN or speak with our team.",href:"/company/help?topic=access",action:"Account support",Icon:LifeBuoy,tone:"support"}
] as const;

const steps=[
 {title:"Tell us what you need",text:"New customers can register and submit a request. Existing customers can speak to their assigned officer.",Icon:FileText},
 {title:"Review your loan offer",text:"Staff assess your details and explain the amount, charges, repayment dates and conditions before approval.",Icon:ClipboardCheck},
 {title:"Stay in control",text:"Sign in to follow your loan, instalments, documents and communications.",Icon:ShieldCheck}
] as const;
const frequentlyAsked=[
 {question:"How do I apply for a loan?",answer:"If you are new to Blue Spark, register with your mobile number and submit your request for staff review. If you already have a customer record, speak to your assigned officer to prepare your loan request.",href:loanHelp,link:"Loan enquiries"},
 {question:"I am already registered. How do I activate my account?",answer:"Use the mobile number registered by staff, verify the SMS code, and choose your four-digit PIN. If your number does not match, contact support.",href:customerLogin+"?journey=activate",link:"Activate my account"},
 {question:"Where can I see my repayment schedule?",answer:"Sign in to your customer portal to view available loan information, instalments and documents. Contact us if you have a question about a repayment.",href:"/company/help?topic=repayment",link:"Repayments & statements"},
 {question:"What if I forget my PIN or change my number?",answer:"Use Forgot PIN on the customer sign-in page to verify your registered mobile number. If your number has changed, speak to support. Never share your PIN or verification code.",href:"/company/help?topic=access",link:"Account support"}
] as const;

function Brand(){return <a href="/" className="bl-brand" aria-label="Blue Spark Synergy Group home"><img src="/logo-official.svg" alt="" width={65} height={50}/><span><strong>Blue Spark<span className="bl-brand-dot">.</span></strong><small>SYNERGY GROUP</small></span></a>}
function Credit({href,author,description}:{href:string;author:string;description:string}){return <figcaption className="bl-credit">{description} · <a href={href} target="_blank" rel="noreferrer">Photo: {author} / Pexels</a> · Illustrative photography; not Blue Spark customers.</figcaption>}

export default async function Home(){
 const profile=await companyProfile();const contact=profile.contact;
 return <main className="bs-landing">
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structuredData).replace(/</g,"\\u003c")}}/>
  <a className="bl-skip" href="#main-content">Skip to content</a>
  <header className="bl-header"><div className="bl-wrap bl-nav">
   <Brand/>
   <nav aria-label="Main navigation"><a href="#services">Loan services</a><a href="#how-it-works">How it works</a><a href="/company/help">Support</a></nav>
   <div className="bl-header-actions"><ThemeToggle/><a className="bl-staff-link" href={STAFF_ORIGIN}>Staff sign in</a><a className="bl-btn bl-btn-blue bl-btn-small" href={customerLogin}><UserRound size={16}/><span>Sign in</span><ArrowUpRight size={16}/></a></div>
  </div></header>
  <section id="main-content" className="bl-hero-band"><div className="bl-wrap">
   <div className="bl-hero">
    <div className="bl-hero-copy">
     <p className="bl-kicker"><span/> Microcredit for Ghanaian enterprise</p>
     <h1>Big ambitions.<br/> <em>Bold next steps.</em></h1>
     <p className="bl-lead">Your business has a future worth building. Explore microcredit with Blue Spark and take charge of your loan journey.</p>
     <div className="bl-hero-actions"><a className="bl-btn bl-btn-gold" href={customerLogin+"?journey=new"}>Get started <ArrowRight size={20}/></a><a className="bl-btn bl-btn-ghost" href={loanHelp}>Explore loan options <ArrowUpRight size={18}/></a></div>
     <div className="bl-hero-return"><span className="bl-hero-return-icon"><Smartphone size={21}/></span><div><strong>Already a Blue Spark customer?</strong><a href={customerLogin}>Access your account <ArrowRight size={14}/></a></div></div>
    </div>
    <figure className="bl-hero-figure">
     <div className="bl-hero-image"><Image src="/images/enterprise-team.webp" alt="Two professional businesswomen holding laptops" fill priority sizes="(max-width: 800px) 100vw, 48vw" className="bl-photo"/><a className="bl-photo-label" href={loanHelp}><span className="bl-photo-signal"/><span>Business &amp; enterprise<br/><strong>Explore loan services</strong></span><ArrowUpRight size={22}/></a></div>
     <Credit href="https://www.pexels.com/photo/confident-african-businesswomen-collaborating-in-lagos-office-30690402/" author="Ninthgrid" description="Enterprise photography, Lagos"/>
    </figure>
   </div>
   <div className="bl-quick">
    <a href={customerLogin+"?journey=new"}><span className="bl-quick-icon bl-quick-gold"><UserRound size={22}/></span><span><strong>New to Blue Spark?</strong><small>Register and submit a request</small></span><ArrowUpRight size={20}/></a>
    <a href={customerLogin+"?journey=activate"}><span className="bl-quick-icon bl-quick-teal"><Smartphone size={22}/></span><span><strong>Registered by our staff?</strong><small>Verify your number &amp; set a PIN</small></span><ArrowUpRight size={20}/></a>
    <a href="/company/help"><span className="bl-quick-icon bl-quick-blue"><MessageCircle size={22}/></span><span><strong>Need a hand?</strong><small>Speak directly to Blue Spark</small></span><ArrowUpRight size={20}/></a>
   </div>
  </div></section>
  <section className="bl-services bl-section" id="services"><div className="bl-wrap">
   <div className="bl-section-head"><h2>Here for every step<br className="bl-desktop-br"/> of your journey<span>.</span></h2><p>From your first loan enquiry to managing your account, find the right place to get started.</p></div>
   <div className="bl-service-grid">{pathways.map(({title,text,href,action,Icon,tone})=><a className={"bl-service bl-service-"+tone} href={href} key={title}><div className="bl-service-top"><span className="bl-service-icon"><Icon size={30} strokeWidth={1.8}/></span><ArrowUpRight size={25}/></div><h3>{title}</h3><p>{text}</p><span className="bl-service-link">{action} <ArrowRight size={17}/></span></a>)}</div>
  </div></section>
  <section className="bl-process bl-section" id="how-it-works"><div className="bl-wrap bl-process-grid">
   <figure className="bl-work-figure"><div className="bl-work-image"><Image src="/images/enterprise-work.webp" alt="Entrepreneur working on a laptop beside her packaged products" fill sizes="(max-width: 800px) 100vw, 46vw" className="bl-photo"/><div className="bl-work-note"><ShieldCheck size={27}/><p><strong>Know before you borrow.</strong><span>Understand your loan terms first.</span></p></div></div><Credit href="https://www.pexels.com/photo/a-woman-typing-while-looking-at-boxes-7552726/" author="Hanna Pad" description="Small-business photography"/></figure>
   <div className="bl-process-copy"><h2>Finance made<br className="bl-desktop-br"/> understandable<span>.</span></h2><p>Every loan is subject to staff review and approved policy. Know the cost and repayment terms before you commit.</p>
    <ol className="bl-steps">{steps.map(({title,text,Icon})=><li key={title}><span className="bl-step-icon"><Icon size={23}/></span><div><h3>{title}</h3><p>{text}</p></div></li>)}</ol>
    <a className="bl-link" href={loanHelp}>Learn about the application process <ArrowRight size={18}/></a>
   </div>
  </div></section>
  <section className="bl-access bl-section"><div className="bl-wrap"><div className="bl-access-panel">
   <div className="bl-access-intro"><span className="bl-access-device"><Smartphone size={33} strokeWidth={1.7}/></span><h2>Your account.<br/>Right at your fingertips.</h2><p>Access your Blue Spark account on your phone, wherever you are.</p><a href={customerLogin} className="bl-btn bl-btn-gold">Open customer portal <ArrowUpRight size={18}/></a></div>
   <figure className="bl-access-photo"><div><Image src="/images/mobile-account.webp" alt="A woman smiling while checking her mobile phone" fill sizes="(max-width: 760px) 100vw, 28vw" className="bl-photo"/></div><Credit href="https://www.pexels.com/photo/portrait-of-a-happy-woman-in-lagos-using-smartphone-30689110/" author="Ninthgrid" description="Mobile account photography, Lagos"/></figure><div className="bl-access-options">
    <a href={customerLogin+"?journey=activate"}><span><strong>First time signing in?</strong><small>Verify your registered number and create your PIN.</small></span><ArrowUpRight size={20}/></a>
    <a href={customerLogin}><span><strong>Returning customer</strong><small>Sign in with your mobile number and PIN.</small></span><ArrowUpRight size={20}/></a>
    <a href="/company/help?topic=access"><span><strong>Need help accessing your account?</strong><small>Get support for verification and forgotten PINs.</small></span><ArrowUpRight size={20}/></a>
   </div>
  </div></div></section>
  <section className="bl-faq bl-section"><div className="bl-wrap bl-faq-grid"><div><h2>Good to know<span>.</span></h2><p>Answers to common questions about Blue Spark loans and account access.</p><a href="/company/help" className="bl-link">Visit support <ArrowRight size={18}/></a></div><div className="bl-faq-list">{frequentlyAsked.map(({question,answer,href,link})=><details key={question}><summary>{question}<ChevronDown size={21}/></summary><div><p>{answer}</p><a className="bl-link" href={href}>{link} <ArrowRight size={15}/></a></div></details>)}</div></div></section>
  <section id="contact" className="bl-contact"><div className="bl-wrap bl-contact-grid"><div><span className="bl-contact-icon"><MessageCircle size={30}/></span><h2>Let’s move<br/>forward together.</h2><p>Questions about loans or your account? Send our team a message.</p><a href="/company/help#message" className="bl-btn bl-btn-gold">Contact &amp; support <ArrowRight size={19}/></a></div>
   <div className="bl-contact-details"><h3>Contact Blue Spark</h3>{contact&&(contact.phone||contact.email||contact.address||contact.city||contact.supportPhone||contact.supportEmail||contact.whatsapp||contact.supportHours)?<div className="bl-contact-list">{contact.phone&&<a href={"tel:"+contact.phone}><Phone size={20}/>{contact.phone}</a>}{contact.email&&<a href={"mailto:"+contact.email}><Mail size={20}/>{contact.email}</a>}{contact.supportPhone&&contact.supportPhone!==contact.phone&&<a href={"tel:"+contact.supportPhone}><Phone size={20}/>Support: {contact.supportPhone}</a>}{contact.supportEmail&&contact.supportEmail!==contact.email&&<a href={"mailto:"+contact.supportEmail}><Mail size={20}/>{contact.supportEmail}</a>}{contact.whatsapp&&<a href={"https://wa.me/"+contact.whatsapp.replace(/\D/g,"")} target="_blank" rel="noreferrer"><MessageCircle size={20}/>WhatsApp {contact.whatsapp}</a>}{(contact.address||contact.city)&&<p><MapPin size={20}/>{[contact.address,contact.city].filter(Boolean).join(", ")}</p>}{contact.supportHours&&<p><Clock size={20}/>{contact.supportHours}</p>}</div>:<p>Contact your assigned representative or send us a message through our support page.</p>}<a className="bl-contact-message" href="/company/help#message">Send a message <ArrowRight size={17}/></a></div>
  </div></section>
  <footer className="bl-footer"><div className="bl-wrap"><div className="bl-footer-grid"><div><Brand/><p>Microcredit, customer accounts<br/> and support in Ghana.</p></div><div><h3>Loan services</h3><a href={loanHelp}>Loan enquiries</a><a href={customerLogin+"?journey=new"}>New customer</a><a href="/company/help?topic=repayment">Repayments &amp; statements</a></div><div><h3>Customer care</h3><a href={customerLogin}>Customer portal</a><a href="/company/help?topic=access">Account support</a><a href="/company/help">Contact our team</a></div><div><h3>Blue Spark</h3><a href="/company/security">Security &amp; privacy</a><a href={STAFF_ORIGIN}>Staff sign in</a></div></div><div className="bl-footer-bottom"><span>© {new Date().getFullYear()} {profile.name}</span><a href="/company/security"><ShieldCheck size={16}/> Protect your PIN and verification codes.</a></div></div></footer>
 </main>;
}
