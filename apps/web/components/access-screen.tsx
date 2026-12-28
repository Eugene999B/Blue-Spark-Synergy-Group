import {STAFF_ORIGIN,CUSTOMER_ORIGIN,COMPANY_ORIGIN} from "../lib/portal-origins";
import {ArrowRight,ArrowLeft,LockKeyhole,ShieldCheck,LifeBuoy} from "lucide-react";
import "./access-screen.css";
export default function AccessScreen({audience,error}:{audience:"staff"|"customer";error?:boolean}){
 const staff=audience==="staff";
 return <main className="simple-auth"><aside className="simple-auth-brand"><a href={COMPANY_ORIGIN} aria-label="Blue Spark homepage"><img src="/logo-official.svg" alt="Blue Spark Synergy Group"/></a><div><p className="auth-eyebrow">{staff?"STAFF WORKSPACE":"CUSTOMER PORTAL"}</p><h2>Your Blue Spark<br/>account.</h2><p>Secure access to your {staff?"institution workspace":"available account services"}.</p><span><ShieldCheck size={20}/> Official Blue Spark portal</span></div><a className="auth-home" href={COMPANY_ORIGIN}><ArrowLeft size={17}/> Company website</a></aside><section className="simple-auth-panel"><div className="simple-auth-card">
  <a className="auth-mobile-brand" href={COMPANY_ORIGIN}><img src="/logo-official.svg" alt="Blue Spark Synergy Group" className="simple-auth-logo"/></a>
  <div className="auth-symbol" aria-hidden="true"><LockKeyhole size={25}/></div><h1>{staff?"Staff sign in":"Customer sign in"}</h1><p className="auth-description">Enter your registered phone number to continue.</p>
  {error&&<div className="simple-auth-notice" role="alert">Sign-in could not be completed. Contact Blue Spark for assistance.</div>}
  <form action={"/"+audience+"/auth/start"} method="post" className="simple-auth-form">
   <label>Phone number<input required type="tel" name="phone" autoComplete="tel" inputMode="tel" placeholder="024 000 0000" maxLength={24}/></label>
   <button className="simple-auth-submit" type="submit">Continue <ArrowRight size={18}/></button>
  </form>
  <div className="simple-auth-recovery"><a href={"/"+audience+"/auth/activation"}>First-time sign in</a><a href={"/"+audience+"/auth/recovery"}>Forgot password?</a></div>
  <div className="auth-support"><LifeBuoy size={18}/><a href={COMPANY_ORIGIN+"/company/help"}>Need help signing in?</a></div>
  <footer><a href={staff?CUSTOMER_ORIGIN:STAFF_ORIGIN}>{staff?"Customer sign in":"Staff sign in"}</a><span>·</span><a href={COMPANY_ORIGIN}>Home</a></footer>
 </div></section></main>;
}
