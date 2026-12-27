import Link from "next/link";
import {STAFF_ORIGIN,CUSTOMER_ORIGIN,COMPANY_ORIGIN} from "../lib/portal-origins";
import {ArrowRight,LockKeyhole} from "lucide-react";
import "./access-screen.css";
export default function AccessScreen({audience}:{audience:"staff"|"customer"}){
 const staff=audience==="staff";
 return <main className="simple-auth"><div className="simple-auth-card">
  <a href={COMPANY_ORIGIN}><img src="/logo-official.svg" alt="Blue Spark Synergy Group" className="simple-auth-logo"/></a>
  <h1>{staff?"Staff sign in":"Customer sign in"}</h1>
  <div className="simple-auth-notice" role="status"><LockKeyhole size={18}/> Sign-in is not active. Do not enter real credentials.</div>
  <form className="simple-auth-form">
   {staff?<><label>Staff email<input type="email" disabled placeholder="Email address"/></label><label>Password<input type="password" disabled placeholder="Password"/></label></>:<><label>Registered mobile number<input type="tel" disabled placeholder="+233"/></label><label>Verification code<input disabled inputMode="numeric" placeholder="SMS code"/></label></>}
   <button disabled type="button">Sign in <ArrowRight size={17}/></button>
  </form>
  {staff&&<Link className="simple-auth-secondary" href="/staff/activate">Activate invitation</Link>}
  <Link className="simple-auth-demo" href={staff?"/staff/demo":"/customer/portal"}>Open demo <ArrowRight size={17}/></Link>
  <footer><a href={staff?CUSTOMER_ORIGIN:STAFF_ORIGIN}>{staff?"Customer sign in":"Staff sign in"}</a><span>·</span><a href={COMPANY_ORIGIN}>Home</a></footer>
 </div></main>;
}
