import {NextRequest} from "next/server";
import {start} from "../../../../lib/phone-auth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:NextRequest){return start("customer",request);}
