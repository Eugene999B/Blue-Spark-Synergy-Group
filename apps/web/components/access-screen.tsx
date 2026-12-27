import {STAFF_ORIGIN,CUSTOMER_ORIGIN,COMPANY_ORIGIN} from "../lib/portal-origins";
import {ArrowRight} from "lucide-react";
import "./access-screen.css";
export default function AccessScreen({audience,error}:{audience:"staff"|"customer";error?:boolean}){
 const staff=audience==="staff";
 return <main className="simple-auth"><div className="simple-auth-card">
  <a href={COMPANY_ORIGIN}><img src="/logo-official.svg" alt="Blue Spark Synergy Group" className="simple-auth-logo"/></a>
  <h1>{staff?"Staff sign in":"Customer sign in"}</h1>
  {error&&<div className="simple-auth-notice" role="alert">Sign-in could not be completed. Contact Blue Spark if the problem continues.</div>}
  <form action={"/"+audience+"/auth/start"} method="post" className="simple-auth-form">
   <label>Registered phone number<input required type="tel" name="phone" autoComplete="tel" inputMode="tel" placeholder="024 000 0000" maxLength={24} /></label>
   <button className="simple-auth-submit" type="submit">Continue to password <ArrowRight size={17}/></button>
  </form>
  <div className="simple-auth-recovery"><a href={"/"+audience+"/auth/activation"}>First-time sign in</a><a href={"/"+audience+"/auth/recovery"}>Forgot password?</a></div>
  <footer><a href={staff?CUSTOMER_ORIGIN:STAFF_ORIGIN}>{staff?"Customer sign in":"Staff sign in"}</a><span>·</span><a href={COMPANY_ORIGIN}>Home</a>{staff&&<><span>·</span><a href="/settings">Institution settings</a></>}</footer>
 </div></main>;
}
