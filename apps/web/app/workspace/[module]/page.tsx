import {notFound,redirect} from "next/navigation";
import Desk from "../../desk/desk";
const LEGACY:Record<string,string>={loans:"/settings?tab=loan-accounts",disbursements:"/settings?tab=loan-accounts",collections:"/settings?tab=loan-accounts",arrears:"/settings?tab=loan-accounts",collateral:"/settings?tab=loan-accounts",reconciliation:"/settings?tab=loan-accounts",analytics:"/settings?tab=finance",documents:"/settings?tab=documents",audit:"/settings?tab=audit",guarantors:"/operations"};
const AVAILABLE = new Set(["customers","applications","approvals"]);
export async function generateMetadata({params}:{params:Promise<{module:string}>}){
 const {module}=await params;return {title:"Blue Spark | "+(AVAILABLE.has(module)?module:"Workspace")};
}
export default async function Page({params,searchParams}:{params:Promise<{module:string}>;searchParams:Promise<{customer?:string;file?:string}>}){
 const {module}=await params;if(LEGACY[module])redirect(LEGACY[module]);if(!AVAILABLE.has(module))notFound();
 const {customer,file}=await searchParams;return <Desk module={module} customerId={customer||""} fileId={file||""}/>;
}
