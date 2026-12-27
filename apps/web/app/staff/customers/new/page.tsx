import {redirect} from "next/navigation";
import {getSession,type StaffProfile} from "../../../../lib/phone-auth";
import RegistrationForm from "./registration-form";
import "../../account.css";
export const dynamic="force-dynamic";
export default async function Page(){const s=await getSession("staff");if(!s)redirect("/staff/login");const p=s.profile as StaffProfile;const branches=p.grants.filter(g=>g.role==="ORIGINATOR"&&g.branchId);if(!p.registrationEnabled||!branches.length)redirect("/staff/account");return <main className="account-page"><header><img src="/logo-official.svg" alt="Blue Spark Synergy Group"/><a href="/staff/account">Back</a></header><section><h1>Register customer</h1><RegistrationForm branches={branches.map(g=>({id:g.branchId!,name:g.branchName||"Branch"}))}/></section></main>;}
