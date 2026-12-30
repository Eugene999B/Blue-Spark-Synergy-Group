import Desk from "../desk/desk";
export const metadata={title:"Blue Spark | Operations"};
export default async function Page({searchParams}:{searchParams:Promise<{request?:string;file?:string;customer?:string;new?:string}>}){const params=await searchParams;return <Desk module="applications" requestId={params.request} fileId={params.file} customerId={params.customer} startNew={params.new==="1"}/>;}

