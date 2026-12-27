import {accountSetup} from "../../../../lib/phone-auth";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(){return accountSetup("customer","activation");}
