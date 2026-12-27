import {notFound} from "next/navigation";
import WorkspaceModule from "./workspace";
const AVAILABLE = new Set(["customers","guarantors","applications","loans","approvals","disbursements","collections","arrears","collateral","reconciliation","analytics","documents","audit"]);
const TITLES:Record<string,string> = {customers:"Customer directory",guarantors:"Guarantor relationships",applications:"Loan applications",loans:"Loan accounts",approvals:"Approval command center",disbursements:"Disbursement control",collections:"Collections & receipts",arrears:"Arrears & recovery",collateral:"Collateral",reconciliation:"Reconciliation",analytics:"Portfolio intelligence",documents:"Document registry",audit:"Audit controls"};
export async function generateMetadata({params}:{params:Promise<{module:string}>}){
 const {module}=await params;return {title:"Blue Spark | "+(TITLES[module]||"Workspace")};
}
export default async function Page({params}:{params:Promise<{module:string}>}){
 const {module}=await params;if(!AVAILABLE.has(module))notFound();
 return <WorkspaceModule module={module}/>;
}
