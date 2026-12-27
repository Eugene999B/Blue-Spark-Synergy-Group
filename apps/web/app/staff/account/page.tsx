import {redirect} from "next/navigation";
import {getSession,type StaffProfile} from "../../../lib/phone-auth";
import "../account.css";
export const dynamic="force-dynamic";
export default async function Page(){
 const session=await getSession("staff");if(!session)redirect("/staff/login");
 const p=session.profile as StaffProfile;
 return <main className="account-page"><header><img src="/logo-official.svg" alt="Blue Spark Synergy Group"/><form method="post" action="/staff/auth/logout"><button>Sign out</button></form></header><section><h1>{p.displayName}</h1><a className="account-action" href="/staff/quote">Loan calculator</a> <a className="account-action" href="/staff/servicing">Servicing calculator</a> <a className="account-action" href="/settings">Institution settings</a><h2>My assignments</h2><div className="account-list">{p.grants.map((g,i)=><article key={i}><strong>{g.branchName||"Head Office"}</strong><span>{g.role.replaceAll("_"," ")}</span></article>)}</div>{p.registrationEnabled&&p.grants.some(g=>g.role==="ORIGINATOR"&&g.branchId)&&<a className="account-action" href="/staff/customers/new">Register customer</a>}</section></main>;
}
