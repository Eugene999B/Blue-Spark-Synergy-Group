import {redirect} from "next/navigation";
import {getSession,type CustomerProfile} from "../../../lib/phone-auth";
import "../../staff/account.css";
export const dynamic="force-dynamic";
export default async function Page(){
 const session=await getSession("customer");if(!session)redirect("/customer/login");
 const p=session.profile as CustomerProfile;
 return <main className="account-page"><header><img src="/logo-official.svg" alt="Blue Spark Synergy Group"/><form method="post" action="/customer/auth/logout"><button>Sign out</button></form></header><section><h1>My account</h1><div className="account-list"><article><strong>Name</strong><span>{p.fullName}</span></article><article><strong>Customer reference</strong><span>{p.reference}</span></article><article><strong>Branch</strong><span>{p.branchName}</span></article></div><p>No released loan account is available in this portal yet.</p></section></main>;
}
