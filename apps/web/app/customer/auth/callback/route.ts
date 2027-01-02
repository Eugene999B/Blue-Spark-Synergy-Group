import {NextRequest} from "next/server";
import {callback} from "../../../../lib/phone-auth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:NextRequest){return callback("customer",request);}
