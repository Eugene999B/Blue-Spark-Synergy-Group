import AccessScreen from "../../../components/access-screen";
import {identityReady} from "../../../lib/phone-auth";
import {COMPANY_ORIGIN} from "../../../lib/portal-origins";
import "../../../components/access-screen.css";
export const metadata={title:"Blue Spark | Customer Account"};
export const dynamic="force-dynamic";
export default async function Page({searchParams}:{searchParams:Promise<{error?:string}>}){
 const params=await searchParams;
 if(identityReady("customer"))return <AccessScreen audience="customer" error={params.error==="1"}/>;
 return <main className="simple-auth"><aside className="simple-auth-brand"><a href={COMPANY_ORIGIN}><img src="/logo-official.svg" alt="Blue Spark Synergy Group"/></a><div><h2>Your Blue Spark account.</h2></div><a className="auth-home" href={COMPANY_ORIGIN}>Company website</a></aside><section className="simple-auth-panel"><div className="simple-auth-card"><a className="auth-mobile-brand" href={COMPANY_ORIGIN}><img className="simple-auth-logo" src="/logo-official.svg" alt="Blue Spark Synergy Group"/></a><h1>Customer account access</h1><p className="auth-description">Online account access is not available yet. No money can be moved through this portal.</p><a className="simple-auth-secondary" href={COMPANY_ORIGIN+"/company/help"}>Account help</a><footer><a href={COMPANY_ORIGIN}>Company website</a></footer></div></section></main>;
}
