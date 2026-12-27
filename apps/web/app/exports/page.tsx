import {catalogResponse} from "../../lib/exports/catalog";
import ExportStudio from "./studio";
export const dynamic="force-dynamic";
export const metadata={title:"Blue Spark | Export & Intelligence Center"};
export default function Page(){return <ExportStudio catalog={catalogResponse()}/>;}
