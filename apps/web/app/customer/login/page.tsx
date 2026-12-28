import AccessScreen from "../../../components/access-screen";
import {identityReady} from "../../../lib/phone-auth";
import {COMPANY_ORIGIN} from "../../../lib/portal-origins";
import "../../settings/settings.css";
import {ArrowRight,LifeBuoy} from "lucide-react";
export const metadata={title:"Blue Spark | Customer Account"};
export const dynamic="force-dynamic";
export default async function Page({searchParams}:{searchParams:Promise<{error?:string}>}){
 const params=await searchParams;
 if(identityReady("customer"))return <AccessScreen audience="customer" error={params.error==="1"}/>;
 return <main className="bs-auth-page"><aside className="bs-auth-brand"><a href={COMPANY_ORIGIN}><img src="/logo-official.svg" alt="Blue Spark Synergy Group"/></a><div><h2>Customer portal</h2><p>Blue Spark Synergy Group</p></div></aside><section className="bs-auth-content"><div className="bs-auth-panel"><a className="bs-auth-back" href={COMPANY_ORIGIN}>← Company website</a><h1>Customer access</h1><p>Online sign-in is not active yet. Contact Blue Spark for account assistance.</p><a className="st-primary" href={COMPANY_ORIGIN+"/company/help"}><LifeBuoy size={18}/> Account help <ArrowRight size={17}/></a></div></section></main>;
}
