"use client";
import {useEffect,useState,type FormEvent} from "react";
import {ArrowRight,ShieldCheck,CheckCircle2} from "lucide-react";
import "../app/settings/settings.css";
export default function StaffLinkForm({mode}:{mode:"invite"|"recovery"|"start"}){
 const [token,setToken]=useState("");const [phone,setPhone]=useState("");const [password,setPassword]=useState("");const [confirmPassword,setConfirm]=useState("");const [busy,setBusy]=useState(false);const [done,setDone]=useState(false);const [error,setError]=useState("");
 useEffect(()=>{if(mode!=="start"){let fragment=window.location.hash.slice(1);if(/^[a-f0-9]{64}$/.test(fragment))setToken(fragment);}},[mode]);
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{
  const endpoint=mode==="start"?"staff/recovery/start":mode==="invite"?"staff/invite/accept":"staff/recovery/accept";
  const response=await fetch("/api/control/"+endpoint,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({phone,token,password,confirmPassword}),cache:"no-store"});
  const data=await response.json();if(!response.ok)throw Error(data.error||"Request failed");if(mode!=="start")window.history.replaceState(null,"",window.location.pathname);setDone(true);setPassword("");setConfirm("");setToken("");
 }catch(e){setError(e instanceof Error?e.message:"Request failed");}finally{setBusy(false);}}
 const title=mode==="invite"?"Activate your staff account":mode==="start"?"Reset your password":"Choose a new password";
 return <main className="bs-auth-page"><aside className="bs-auth-brand"><img src="/logo-official.svg" alt="Blue Spark Synergy Group"/><div><ShieldCheck size={32}/><h2>Secure staff access</h2><p>Blue Spark Synergy Group</p></div></aside><section className="bs-auth-content"><div className="bs-auth-panel"><a className="bs-auth-back" href="/settings">← Staff sign in</a><h1>{title}</h1>
 {done?<div className="bs-auth-success"><CheckCircle2 size={32}/><h2>{mode==="start"?"Check your messages":"Password saved"}</h2><p>{mode==="start"?"If the number is registered, a reset link will be sent.":"You can now sign in with your phone and password."}</p><a className="st-primary" href="/settings">Back to sign in</a></div>:<form onSubmit={submit} className="bs-auth-form">
 {mode!=="start"&&!token&&<p role="alert" className="calc-error">Open the link from your SMS. If it expired, request a new one.</p>}
 <label>Ghana mobile number<input required type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="05X XXX XXXX"/></label>
 {mode!=="start"&&<><label>New password<input required type="password" autoComplete="new-password" minLength={12} maxLength={200} value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm password<input required type="password" autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirm(e.target.value)}/></label><p className="bs-help">At least 12 characters, with upper case, lower case and a digit.</p></>}
 {error&&<p role="alert" className="calc-error">{error}</p>}
 <button type="submit" className="st-primary" disabled={busy||(mode!=="start"&&!token)}>{busy?"Please wait…":mode==="start"?"Send reset link":"Save password"}<ArrowRight size={17}/></button>
 </form>}</div></section></main>;
}
