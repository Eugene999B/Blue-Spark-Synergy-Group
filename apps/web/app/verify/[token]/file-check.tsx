"use client";
import {useState} from "react";
export default function FileCheck({expected}:{expected:string}){
 const [message,setMessage]=useState("");
 return <div style={{borderTop:"1px solid #d7dfe9",paddingTop:14}}><label style={{display:"grid",gap:8,fontWeight:600}}>Check original PDF (optional)<input type="file" accept="application/pdf" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;setMessage("Checking…");try{if(file.size>20*1024*1024)throw new Error();const bytes=await crypto.subtle.digest("SHA-256",await file.arrayBuffer());const actual=Array.from(new Uint8Array(bytes)).map(x=>x.toString(16).padStart(2,"0")).join("");setMessage(actual===expected?"Exact match — this PDF is unchanged from issuance.":"No match — this is not the exact original PDF.");}catch{setMessage("Unable to check this PDF.");}}}/></label><p style={{fontSize:12}}>Checked locally in your browser. No file is uploaded.</p>{message&&<p role="status" style={{fontWeight:700}}>{message}</p>}</div>;
}
