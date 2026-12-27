import Link from "next/link";
import {ArrowLeft,ArrowRight,CheckCircle2,KeyRound,LockKeyhole,ShieldAlert,ShieldCheck,UserRoundCheck,Users} from "lucide-react";
import "./setup.css";
export const metadata={title:"Blue Spark | First Administrator Setup"};
export default function Page(){return <main className="su-wrap"><div className="su-card"><div className="su-hero"><img src="/logo-official.svg" width={160} alt="Blue Spark Synergy Group"/><h1>Administrator setup</h1></div><div className="su-body"><div className="su-warning" role="status">Setup is not active. Contact the company deployment administrator.</div><div className="su-bottom"><Link href="/settings?tab=security">Security settings</Link></div></div></div></main>;}
