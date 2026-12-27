import {NextResponse} from "next/server";
export function GET(){return NextResponse.json({error:"Reports are not available."},{status:404,headers:{"cache-control":"no-store"}});}
export function POST(){return GET();}
