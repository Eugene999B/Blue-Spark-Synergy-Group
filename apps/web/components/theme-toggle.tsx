"use client";
import {useEffect,useState} from "react";
import {Moon,Sun} from "lucide-react";
type Theme="light"|"dark";
const key="blue-spark-theme";
// Only the non-sensitive display preference is shared by the three official portals.
const shared=()=>location.hostname==="bluesparksynergygroup.com"||location.hostname.endsWith(".bluesparksynergygroup.com");
function current():Theme {
 try {const cookie=document.cookie.match(/(?:^|; )blue-spark-theme=(light|dark)(?:;|$)/)?.[1]; if(shared()&&cookie)return cookie as Theme;return localStorage.getItem(key)==="dark"?"dark":"light";}catch{return "light";}
}
function apply(theme:Theme){document.documentElement.dataset.bsTheme=theme;document.documentElement.style.colorScheme=theme;}

export default function ThemeToggle({floating=false}:{floating?:boolean}){
 const [theme,setTheme]=useState<Theme>("light");
 useEffect(()=>{const update=()=>{const t=current();setTheme(t);apply(t);};update();window.addEventListener("storage",update);window.addEventListener("focus",update);window.addEventListener("blue-spark-theme-change",update);return()=>{window.removeEventListener("storage",update);window.removeEventListener("focus",update);window.removeEventListener("blue-spark-theme-change",update)}},[]);
 const next=theme==="light"?"dark":"light";
 return <button type="button" className={"bs-theme-toggle"+(floating?" bs-theme-floating":" bs-theme-inline")} aria-label={"Switch to "+next+" mode"} title={"Switch to "+next+" mode"} onClick={()=>{apply(next);setTheme(next);try{localStorage.setItem(key,next);if(shared())document.cookie=key+"="+next+"; Domain=bluesparksynergygroup.com; Path=/; Max-Age=31536000; SameSite=Lax; Secure";}catch{}window.dispatchEvent(new Event("blue-spark-theme-change"));}}>{theme==="light"?<Moon size={20}/>:<Sun size={20}/>}</button>
}
