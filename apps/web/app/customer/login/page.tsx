import AccessScreen from "../../../components/access-screen";
export const metadata={title:"Blue Spark | Customer Account Sign-in"};
export default async function Page({searchParams}:{searchParams:Promise<{error?:string}>}){const params=await searchParams;return <AccessScreen audience="customer" error={params.error==="1"}/>;}
