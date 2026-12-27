import {redirect} from "next/navigation";
import {getSession} from "../../../lib/phone-auth";
import ServicingStudio from "./studio";
export const dynamic="force-dynamic";
export default async function Page(){
  if(!await getSession("staff"))redirect("/staff/login");
  return <ServicingStudio/>;
}
