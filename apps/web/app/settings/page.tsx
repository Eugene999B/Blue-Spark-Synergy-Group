import SettingsCenter from "./settings-center";
export const metadata={title:"Blue Spark | Administration & Configuration"};
export default async function SettingsPage({searchParams}:{searchParams:Promise<{tab?:string;loan?:string}>}){
 const params=await searchParams;return <SettingsCenter initialTab={params.tab||"overview"} initialLoan={params.loan||""}/>;
}
