import AccessScreen from "../../../components/access-screen";
export const metadata={title:"Blue Spark | Staff Secure Sign-in"};
export default async function Page({searchParams}:{searchParams:Promise<{error?:string}>}){const params=await searchParams;return <AccessScreen audience="staff" error={params.error==="1"}/>;}
