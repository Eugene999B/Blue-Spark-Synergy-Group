import {catalogResponse} from "../../lib/exports/catalog";
import ExportStudio from "./studio";
export const dynamic="force-dynamic";
export const metadata={title:"Blue Spark | Reports & Downloads"};
export default async function Page({searchParams}:{searchParams:Promise<{report?:string}>}){const {report}=await searchParams;return <ExportStudio catalog={catalogResponse()} initialScope={report||"board"}/>;}
