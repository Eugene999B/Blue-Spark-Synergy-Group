import {notFound} from "next/navigation";
import WorkspaceModule,{MODULES} from "./workspace";
export async function generateMetadata({params}:{params:Promise<{module:string}>}){
 const {module}=await params;return {title:"Blue Spark | "+(MODULES[module]?.title||"Workspace")};
}
export default async function Page({params}:{params:Promise<{module:string}>}){
 const {module}=await params;if(!MODULES[module])notFound();
 return <WorkspaceModule module={module}/>;
}
