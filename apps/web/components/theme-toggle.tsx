"use client";
import {useEffect,useState} from "react";
import {Moon,Sun} from "lucide-react";
import {browserThemeController,type Theme} from "../lib/theme-bootstrap";

export default function ThemeToggle({floating=false}:{floating?:boolean}){
 const [theme,setTheme]=useState<Theme>("light");
 useEffect(()=>{
  const update=()=>setTheme(browserThemeController().sync());update();
  window.addEventListener("storage",update);window.addEventListener("focus",update);window.addEventListener("pageshow",update);window.addEventListener("blue-spark-theme-change",update);document.addEventListener("visibilitychange",update);
  return()=>{window.removeEventListener("storage",update);window.removeEventListener("focus",update);window.removeEventListener("pageshow",update);window.removeEventListener("blue-spark-theme-change",update);document.removeEventListener("visibilitychange",update)};
 },[]);
 const next=theme==="light"?"dark":"light";
 return <button type="button" className={"bs-theme-toggle"+(floating?" bs-theme-floating":" bs-theme-inline")} aria-label={"Switch to "+next+" mode"} title={"Switch to "+next+" mode"} onClick={()=>setTheme(browserThemeController().select(next))}>{theme==="light"?<Moon size={20}/>:<Sun size={20}/>}</button>
}
