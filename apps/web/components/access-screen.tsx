"use client";
import {useState} from "react";
import Link from "next/link";
import {STAFF_ORIGIN,CUSTOMER_ORIGIN,COMPANY_ORIGIN} from "../lib/portal-origins";
import {ArrowRight,Building2,Check,ChevronRight,Eye,EyeOff,Fingerprint,
 Headphones,KeyRound,LockKeyhole,MessageSquareText,ShieldCheck,Smartphone,
 Sparkles,UserRoundCheck,Wallet,X} from "lucide-react";
import "./access-screen.css";
export default function AccessScreen({audience}:{audience:"staff"|"customer"}){
 const isStaff=audience==="staff";
 const [phone,setPhone]=useState(""),[otp,setOtp]=useState(""),[email,setEmail]=useState("");
 const [showPassword,setShowPassword]=useState(false),[warning,setWarning]=useState("");
 const signIn=(e:React.FormEvent)=>{e.preventDefault();setWarning(isStaff?
  "Staff authentication is not yet connected to an MFA identity provider. No login attempt was submitted. Do not enter real credentials in this preview.":
  "Customer OTP delivery is disabled until the SMS provider and phone verification service are secured. No verification code was sent.");};
 const name=isStaff?"Staff workspace":"Customer account";
 return <div className="auth-shell"><div className="auth-art">
  <div className="auth-glow"/><div className="auth-cross auth-cross-one"/><div className="auth-cross auth-cross-two"/>
  <a href={COMPANY_ORIGIN} className="auth-brand"><img className="auth-official-logo" src="/logo-official.svg" alt="Blue Spark Synergy Group"/></a>
  <div className="auth-graphic" aria-hidden="true"><div className="auth-ring a"/><div className="auth-ring b"/><div className="auth-glass">
    <div className="auth-glass-top"><span>✦</span><div><strong>BLUE SPARK</strong><small>SECURE FINANCE</small></div><ShieldCheck size={21}/></div>
    <div className="auth-glass-stat"><span>{isStaff?"OPERATIONS COMMAND":"YOUR FINANCIAL JOURNEY"}</span><b>{isStaff?"ONE CONNECTED SYSTEM":"CLARITY & CONFIDENCE"}</b></div>
    <div className="auth-graph">{[28,37,32,49,44,62,55,71,64,88,77,97].map((x,i)=><div key={i} style={{height:x+"%"}}/>)}</div>
    <div className="auth-glass-footer"><span><LockKeyhole size={14}/> Encrypted by design</span><span>GHS · GHANA</span></div>
   </div></div>
  <div className="auth-marketing"><p>THE FUTURE OF FINANCIAL OPERATIONS</p><h1>{isStaff?<>One team.<br/>One powerful <em>vision.</em></>:<>Your finances.<br/>Your <em>peace of mind.</em></>}</h1>
    <p>{isStaff?"An exceptional workspace built for the people moving every branch, customer and loan forward.":
    "A more transparent way to stay connected to your loan, repayments, and financial journey."}</p></div>
  <footer>© Blue Spark Synergy Group · Ghana</footer>
 </div>
 <div className="auth-side"><div className="auth-top-links"><a href={isStaff?CUSTOMER_ORIGIN:STAFF_ORIGIN}>{isStaff?"Customer portal":"Staff access"} <ArrowRight size={15}/></a><span><ShieldCheck size={17}/> DEVELOPMENT PREVIEW</span></div>
 <div className="auth-form-wrap"><div className="auth-icon"><span>{isStaff?<Fingerprint size={29}/>:<Smartphone size={29}/>}</span></div>
 <span className="auth-eyebrow">{isStaff?"ENTERPRISE / EMPLOYEE ACCESS":"CUSTOMER / SELF-SERVICE PORTAL"}</span>
 <h2>{isStaff?"Welcome to Blue Spark.":"Your account, one step away."}</h2>
 <p className="auth-lead">{isStaff?"Sign in to manage lending operations, approvals and company intelligence.":"Your registered mobile number will be your secure entry to statements, repayments and notices."}</p>
 <div className="auth-warning"><LockKeyhole size={19}/><div><b>Authentication is not active yet.</b><p>No real staff accounts, passwords, customer data or SMS OTPs are available in this demonstration. Never enter real credentials here.</p></div></div>
 <form onSubmit={signIn} className="auth-form">{isStaff?<><label><span>Staff email / organization ID</span><div className="auth-input"><UserRoundCheck size={18}/><input disabled value={email} onChange={e=>setEmail(e.target.value)} autoComplete="off" placeholder="employee@yourcompany.example" aria-label="Staff email"/></div></label>
  <label><span>Account password</span><div className="auth-input"><KeyRound size={18}/><input type={showPassword?"text":"password"} placeholder="Available after secure activation" disabled autoComplete="off"/><button type="button" onClick={()=>setShowPassword(x=>!x)} disabled aria-label="Show password"><Eye size={18}/></button></div></label>
  <div className="auth-form-utilities"><span><ShieldCheck size={16}/> MFA will be required</span><Link href="/staff/activate">Activate an invitation</Link></div>
 </>:<><label><span>Registered Ghana mobile number</span><div className="auth-input"><span className="auth-country">🇬🇭 +233</span><input disabled type="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="24 000 0000" inputMode="tel" autoComplete="off" aria-label="Registered customer phone"/></div></label>
 <label><span>SMS verification code</span><div className="auth-input"><LockKeyhole size={18}/><input value={otp} onChange={e=>setOtp(e.target.value)} placeholder="Code delivery not enabled" disabled inputMode="numeric" autoComplete="off"/></div></label>
 <div className="auth-form-utilities"><span><ShieldCheck size={16}/> One-time code, limited attempts</span><span>Secure mobile verification</span></div>
 </>}
 <button className="auth-submit" type="submit">{isStaff?"Check sign-in availability":"Check SMS verification availability"} <ArrowRight size={18}/></button>
 {warning&&<div className="auth-response" role="status"><ShieldCheck size={17}/>{warning}</div>}</form>
 <div className="auth-divider"><span>DEMONSTRATION PREVIEW</span></div>
 <Link href={isStaff?"/staff/demo":"/customer/portal"} className="auth-preview"><span>{isStaff?<Building2 size={20}/>:<Wallet size={20}/>}</span><div><b>{isStaff?"Open staff demo workspace":"Open customer demo account"}</b><small>{isStaff?"Fictional operations · no real login":"Read-only fictional loan and payment history"}</small></div><ChevronRight size={17}/></Link>
 <div className="auth-support"><Headphones size={18}/><span>Need access? Contact your authorized Blue Spark branch or administrator. No passwords should ever be shared by SMS.</span></div>
 </div><footer className="auth-bottom"><span>Privacy-first architecture · Africa/Accra</span><Link href={isStaff?"/setup":"/customer/portal"}>{isStaff?"First administrator setup":"View sample portal"}</Link></footer>
 </div></div>;
}
