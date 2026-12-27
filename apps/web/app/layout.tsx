import type {Metadata} from "next";
import "./globals.css";
export const metadata:Metadata={title:"Blue Spark | Financial Command Center",description:"Blue Spark Synergy Group — microcredit enterprise platform (development preview)"};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>;}
