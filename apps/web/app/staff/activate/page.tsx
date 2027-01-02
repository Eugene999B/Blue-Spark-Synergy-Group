import Link from "next/link";
import {ArrowLeft,ArrowRight,Clock3,KeyRound,LockKeyhole,ShieldCheck,Smartphone,UserRoundCheck} from "lucide-react";
import "../../setup/setup.css";
export const metadata={title:"Blue Spark | Activate Staff Access"};
export default function Page(){return <main className="su-wrap"><div className="su-card"><div className="su-hero"><img src="/logo-official.svg" width={160} alt="Blue Spark Synergy Group"/><h1>Activate invitation</h1></div><div className="su-body"><div className="su-warning" role="status">Invitations are not active. Contact your administrator.</div><div className="su-bottom"><Link href="/staff/login">Staff sign in</Link></div></div></div></main>;}
