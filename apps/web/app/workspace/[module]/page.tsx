import {notFound} from "next/navigation";
import Desk from "../../desk/desk";
const AVAILABLE = new Set(["customers","applications","approvals"]);
export async function generateMetadata({params}:{params:Promise<{module:string}>}){
 const {module}=await params;return {title:"Blue Spark | "+(AVAILABLE.has(module)?module:"Workspace")};
}
export default async function Page({params,searchParams}:{params:Promise<{module:string}>;searchParams:Promise<{customer?:string;file?:string}>}){
 const {module}=await params;if(!AVAILABLE.has(module))notFound();
 const {customer,file}=await searchParams;return <Desk module={module} customerId={customer||""} fileId={file||""}/>;
}
