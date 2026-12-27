import {redirect} from "next/navigation";
import {getSession} from "../../../lib/phone-auth";
import QuotePage from "../../quote/page";
export const dynamic="force-dynamic";
export default async function Page(){if(!await getSession("staff"))redirect("/staff/login");return <QuotePage/>;}
