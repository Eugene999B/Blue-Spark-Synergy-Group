import CustomerApp from "./customer-app";
import {CUSTOMER_ORIGIN} from "../../../lib/portal-origins";
import {publicMetadata} from "../../../lib/search-metadata";
export function generateMetadata(){return publicMetadata("Customer sign in | Blue Spark Synergy Group","Official Blue Spark customer account access, activation and account support. Sign in securely with your registered mobile number.",CUSTOMER_ORIGIN+"/customer/login",true);}
export const dynamic="force-dynamic";
export default async function Page({searchParams}:{searchParams:Promise<{journey?:string}>}){return <CustomerApp initialJourney={(await searchParams).journey||""}/>;}
