import {STAFF_ORIGIN,CUSTOMER_ORIGIN} from "../lib/portal-origins";
import "./home.css";
export default function Home(){return <main className="company-home"><div className="company-card"><img src="/logo-official.svg" alt="Blue Spark Synergy Group" className="company-logo"/><h1>Choose a portal</h1><div className="company-choices"><a href={CUSTOMER_ORIGIN}><strong>Customer sign in</strong><span>Loans, statements, repayments and notices</span></a><a href={STAFF_ORIGIN}><strong>Staff sign in</strong><span>Branch operations, approvals and reporting</span></a></div></div></main>}
