import Link from "next/link";
import {ArrowLeft,ArrowRight,CheckCircle2,KeyRound,LockKeyhole,ShieldAlert,ShieldCheck,UserRoundCheck,Users} from "lucide-react";
import "./setup.css";
export const metadata={title:"Blue Spark | First Administrator Setup"};
export default function Page(){return <main className="su-wrap"><div className="su-back"><Link href="/staff/login"><ArrowLeft size={17}/> Staff sign-in</Link><span>✦ BLUE SPARK SYNERGY GROUP</span></div>
 <div className="su-card"><div className="su-hero"><div className="su-hero-icon"><ShieldCheck size={31}/></div><p>ONE-TIME ORGANIZATION PROVISIONING</p><h1>Secure your first<br/><em>Super Administrator.</em></h1><span>Setting up a financial platform starts with a verified identity, not a shared password.</span></div>
 <div className="su-body"><div className="su-warning"><ShieldAlert size={21}/><div><b>First-administrator creation is not enabled in this public preview.</b><p>No administrator account has been provisioned. The password <code>12345</code> will not be accepted as a bootstrap password because it would expose sensitive business and customer records.</p></div></div>
 <h2>Secure activation workflow</h2><div className="su-steps">{[
 ["1","Verify ownership","The deployment administrator must verify company ownership and access to the approved identity provider."],
 ["2","Issue a one-time invitation","A cryptographically random, expiring setup link is delivered through an authorized secure channel."],
 ["3","Create a strong credential","The first administrator sets a unique strong password or passkey and registers MFA."],
 ["4","Confirm and activate","The bootstrap link becomes unusable, the identity is audited, and branch/Head Office permissions are assigned."]
 ].map(([n,title,desc])=><div key={n}><span>{n}</span><div><b>{title}</b><p>{desc}</p></div><CheckCircle2 size={20}/></div>)}</div>
 <div className="su-bottom"><div><LockKeyhole size={21}/><p>After live identity provisioning and MFA are configured, the one-time activation endpoint can be enabled for the verified company owner. No credentials should be hardcoded in GitHub or published in SMS messages.</p></div><Link href="/settings?tab=security">Review security settings <ArrowRight size={17}/></Link></div></div></div></main>;}
