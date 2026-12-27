import {notFound} from "next/navigation";
import Desk from "../../desk/desk";
const AVAILABLE = new Set(["customers","guarantors","applications","loans","approvals","disbursements","collections","arrears","collateral","reconciliation","analytics","documents","audit"]);
export async function generateMetadata({params}:{params:Promise<{module:string}>}){
 const {module}=await params;return {title:"Blue Spark | "+(AVAILABLE.has(module)?module:"Workspace")};
}
export default async function Page({params}:{params:Promise<{module:string}>}){
 const {module}=await params;if(!AVAILABLE.has(module))notFound();
 return <Desk module={module}/>;
}
