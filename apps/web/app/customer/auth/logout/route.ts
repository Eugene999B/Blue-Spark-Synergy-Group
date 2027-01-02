import {NextRequest} from "next/server";
import {logout} from "../../../../lib/phone-auth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:NextRequest){return logout("customer",request);}
