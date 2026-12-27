import type {Metadata} from "next";
import "./globals.css";
export const metadata:Metadata={title:"Blue Spark Synergy Group",description:"Blue Spark Synergy Group",icons:{icon:"/logo-official.svg"}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>;}
