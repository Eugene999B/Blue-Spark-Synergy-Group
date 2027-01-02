import type {Metadata} from "next";
import "./globals.css";
import "./theme.css";
import "./system-brand.css";
import "./experience.css";
import ThemeToggle from "../components/theme-toggle";
import {themeBootstrap} from "../lib/theme-bootstrap";
import { COMPANY_ORIGIN } from "../lib/portal-origins";
export const metadata:Metadata={metadataBase:new URL(COMPANY_ORIGIN),title:"Blue Spark Synergy Group",description:"Blue Spark Synergy Group — loan enquiries, customer account access and support in Ghana.",icons:{icon:[{url:"/images/brand-icon.png",type:"image/png",sizes:"192x192"}],shortcut:"/favicon.ico",apple:[{url:"/images/brand-icon.png",type:"image/png",sizes:"192x192"}]}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en" data-bs-theme="light" suppressHydrationWarning><head><meta name="color-scheme" content="only light" suppressHydrationWarning/><script dangerouslySetInnerHTML={{__html:themeBootstrap}}/></head><body>{children}<ThemeToggle floating/></body></html>;}
