import Link from "next/link";
import {ArrowLeft,ArrowRight,Clock3,KeyRound,LockKeyhole,ShieldCheck,Smartphone,UserRoundCheck} from "lucide-react";
import "../../setup/setup.css";
export const metadata={title:"Blue Spark | Activate Staff Access"};
export default function Page(){return <main className="su-wrap"><div className="su-back"><Link href="/staff/login"><ArrowLeft size={17}/> Staff sign-in</Link><span>✦ BLUE SPARK SYNERGY GROUP</span></div>
 <div className="su-card"><div className="su-hero"><div className="su-hero-icon"><KeyRound size={31}/></div><p>STAFF IDENTITY & ACTIVATION</p><h1>Your invitation.<br/><em>Your secure start.</em></h1><span>Each user receives a unique invitation tied to their authorized branch and staff role.</span></div>
 <div className="su-body"><div className="su-warning"><LockKeyhole size={20}/><div><b>No activation token was issued.</b><p>The staff invitation service is not yet connected to company identity, Arkesel or transactional email. Entering a new password here would not create an account, so password collection is disabled.</p></div></div>
 <h2>How activation will work</h2><div className="su-steps">{[
 ["1","Administrator invites you","An authorized Super Administrator assigns your branch and role."],
 ["2","Open the time-limited link","The invitation contains a one-time token, not a shared password."],
 ["3","Verify your contact","Confirm SMS/email ownership and set a strong account credential."],
 ["4","Enable MFA","Secure your staff account before accessing customers and financial information."]
 ].map(([n,title,desc])=><div key={n}><span>{n}</span><div><b>{title}</b><p>{desc}</p></div><ShieldCheck size={19}/></div>)}</div><div className="su-bottom"><div><Clock3 size={21}/><p>Staff activation will be enabled after verified organization domain, identity provider, SMS sender, signed invitation tokens and server-side role enforcement are ready.</p></div><Link href="/staff/login">Back to secure sign-in <ArrowRight size={17}/></Link></div></div></div></main>;}
