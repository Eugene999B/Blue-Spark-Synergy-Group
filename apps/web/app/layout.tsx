import type {Metadata} from "next";
import StaffShell from "../components/staff-shell";
import "./globals.css";
export const metadata:Metadata={title:"Blue Spark | Financial Command Center",description:"Blue Spark Synergy Group — financial operations development preview",icons:{icon:"/logo-official.svg"}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><StaffShell>{children}</StaffShell></body></html>;}
