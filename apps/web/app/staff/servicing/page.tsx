import {redirect} from "next/navigation";
import {sessionStaff} from "../../../lib/control/session";
import {locked} from "../../../lib/control/store";
import {permissionsOf} from "../../../lib/control/engine";
import ServicingStudio from "./studio";
export const dynamic="force-dynamic";
export default async function Page(){const allowed=await locked(async state=>{const staff=await sessionStaff(state);return !!staff&&!staff.mustChangePassword&&permissionsOf(state,staff).some(p=>p==="lending.quote"||p==="lending.originate"||p==="scope.all");});if(!allowed)redirect("/settings");return <ServicingStudio/>;}
