"use client";
import {useEffect,useState,type FormEvent} from "react";
import {ArrowRight,ShieldCheck,CheckCircle2,UserRound,LockKeyhole,Smartphone} from "lucide-react";
import AuthFrame from "./auth-frame";
export default function StaffLinkForm({mode}:{mode:"invite"|"recovery"|"start"}){
 const [linkStatus,setLinkStatus]=useState<"loading"|"ready"|"invalid">(mode==="start"?"ready":"loading"),[lookupError,setLookupError]=useState(""),[lookupAttempt,setLookupAttempt]=useState(0);
 const [token,setToken]=useState(""),[phone,setPhone]=useState(""),[password,setPassword]=useState(""),[confirmPassword,setConfirm]=useState(""),[name,setName]=useState(""),[dateOfBirth,setBirth]=useState(""),[email,setEmail]=useState(""),[challengeId,setChallenge]=useState(""),[code,setCode]=useState(""),[busy,setBusy]=useState(false),[done,setDone]=useState(false),[error,setError]=useState("");
 const [retryAt,setRetryAt]=useState(0),[expiresAt,setExpiresAt]=useState(0),[clock,setClock]=useState(Date.now()),[sendsRemaining,setSendsRemaining]=useState<number|null>(null),[delivery,setDelivery]=useState("accepted");
 useEffect(()=>{if(!retryAt&&!expiresAt)return;const timer=setInterval(()=>setClock(Date.now()),1000);return ()=>clearInterval(timer);},[retryAt,expiresAt]);
 useEffect(()=>{
  if(mode==="start")return;
  const changed=()=>setLookupAttempt(x=>x+1);
  window.addEventListener("hashchange",changed);
  return ()=>window.removeEventListener("hashchange",changed);
 },[mode]);
 useEffect(()=>{
  if(mode==="start")return;
  const fragment=window.location.hash.slice(1);
  const controller=new AbortController();
  setToken("");setPhone("");setPassword("");setConfirm("");setName("");setBirth("");setEmail("");setChallenge("");setCode("");setError("");setLookupError("");setDone(false);setRetryAt(0);setExpiresAt(0);setSendsRemaining(null);setDelivery("accepted");
  if(!/^[a-f0-9]{64}$/.test(fragment)){setLinkStatus("invalid");setLookupError(mode==="invite"?"Open the link from your SMS. If it expired, request a new invitation.":"Open the password reset link from your SMS. If it expired, request a new one.");return;}
  setToken(fragment);
  if(mode!=="invite"){setLinkStatus("ready");return;}
  setLinkStatus("loading");
  void (async()=>{
   try{
    const response=await fetch("/api/control/staff/invite/context",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({token:fragment}),cache:"no-store",signal:controller.signal});
    const data=await response.json();
    if(controller.signal.aborted)return;
    if(!response.ok||typeof data.phone!=="string"||!/^\+233[235]\d{8}$/.test(data.phone)){setLinkStatus("invalid");setLookupError(data.error||"This invitation could not be verified. Ask your administrator for a new link.");return;}
    setPhone(data.phone);setLinkStatus("ready");
   }catch{if(!controller.signal.aborted){setLinkStatus("invalid");setLookupError("Unable to load your invitation. Check your connection and try again.");}}
  })();
  return ()=>controller.abort();
 },[mode,lookupAttempt]);
 const invite=mode==="invite",verify=invite&&!!challengeId;
 const retrySeconds=Math.max(0,Math.ceil((retryAt-clock)/1000)),expired=!!expiresAt&&clock>=expiresAt,canRequest=retrySeconds===0&&sendsRemaining!==0;
 function applyTiming(data:any){const now=Date.now(),serverNow=typeof data.serverNow==="number"?data.serverNow:now;setClock(now);if(typeof data.retryAt==="number")setRetryAt(data.retryAt>0?now+Math.max(0,data.retryAt-serverNow):0);if(typeof data.expiresAt==="number")setExpiresAt(now+Math.max(0,data.expiresAt-serverNow));if(typeof data.sendsRemaining==="number")setSendsRemaining(data.sendsRemaining);}
 async function send(path:string,resend=false){const response=await fetch("/api/control/"+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...(invite?{}:{phone}),token,password,confirmPassword,name,dateOfBirth,email,challengeId,code,resend}),cache:"no-store"}),data=await response.json();if(path==="staff/invite/otp"){applyTiming(data);if(data.challengeInvalidated){setChallenge("");setCode("");}}if(!response.ok)throw Error(data.error||"Request failed");return data;}
 function receiveChallenge(data:any){setChallenge(data.challengeId);setDelivery(data.delivery==="unknown"?"unknown":"accepted");setCode("");}
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{
 if(invite&&!challengeId){receiveChallenge(await send("staff/invite/otp"));return;}
 await send(mode==="start"?"staff/recovery/start":invite?"staff/invite/accept":"staff/recovery/accept");
 if(mode!=="start")window.history.replaceState(null,"",window.location.pathname);setDone(true);setPassword("");setConfirm("");setToken("");setCode("");
 }catch(e){setError(e instanceof Error?e.message:"Request failed");}finally{setBusy(false);}}
 async function resend(){if(!canRequest)return;setBusy(true);setError("");try{receiveChallenge(await send("staff/invite/otp",true));}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 const title=invite?"Activate your Blue Spark account":mode==="start"?"Reset your password":"Choose a new password";
 return <AuthFrame audience="staff" title={title} description={mode==="start"?"Enter the mobile number registered to your staff account.":invite?"Your invited mobile number is already assigned. Complete your profile and verify it by SMS.":undefined}><a className="auth-v4-back" href="/settings">← Sign in</a>
 {done?<div className="bs-auth-success"><CheckCircle2 size={32}/><h2>{mode==="start"?"Check your messages":invite?"Account activated":"Password saved"}</h2><p>{mode==="start"?"If the number is registered, a reset link will be sent.":"You can now sign in with your phone and password."}</p><a className="st-primary" href="/settings">Back to sign in</a></div>:mode!=="start"&&linkStatus!=="ready"?<div className="bs-auth-success" aria-live="polite">{linkStatus==="loading"?<p role="status">Checking your secure invitation…</p>:<><p role="alert" className="calc-error">{lookupError}</p>{token&&<button type="button" className="st-primary" onClick={()=>setLookupAttempt(x=>x+1)}>Try again <ArrowRight size={17}/></button>}</>}</div>:<form onSubmit={submit} className="bs-auth-form">
 {invite&&<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:4}}>{[{label:"Account details",Icon:UserRound,active:!verify},{label:"Verify number",Icon:Smartphone,active:verify}].map(({label,Icon,active})=><div key={label} style={{padding:"10px 7px",borderRadius:9,border:active?"1px solid #3982e4":"1px solid var(--line)",background:active?"#2378e515":"transparent",display:"flex",alignItems:"center",gap:5,fontSize:12,fontWeight:700}}><Icon size={17}/>{label}</div>)}</div>}
 {!verify&&<><label>Ghana mobile number{invite?<><div className="auth-v4-assigned-phone"><input type="tel" readOnly aria-readonly="true" autoComplete="off" value={phone}/><LockKeyhole size={18} aria-hidden="true"/></div><small className="bs-help">Assigned to this invitation. Your verification code will be sent here.</small></>:<input required type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="05X XXX XXXX"/>}</label>
 {invite&&<><label>Full name<input required autoComplete="name" minLength={3} maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="Your full legal name"/></label><label>Date of birth<input required type="date" autoComplete="bday" min="1900-01-01" max={new Date().toISOString().slice(0,10)} value={dateOfBirth} onChange={e=>setBirth(e.target.value)}/></label><label>Email address (optional)<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label></>}
 {mode!=="start"&&<><label>New password<input required type="password" autoComplete="new-password" minLength={12} maxLength={200} value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm password<input required type="password" autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirm(e.target.value)}/></label><p className="bs-help">At least 12 characters, with upper case, lower case and a digit.</p></>}</>}
 {verify&&<><div className="bs-auth-success"><ShieldCheck size={29}/><h2>Verify your number</h2><p>{delivery==="unknown"?"The SMS delivery could not be confirmed. If your code arrives, you can still enter it below.":"The SMS provider accepted your six-digit code. Check your SMS inbox; delivery may take a moment."}</p><div style={{display:"grid",gap:4,textAlign:"left",fontSize:13}}><strong>{name}</strong><span>{phone}</span><span>Date of birth: {dateOfBirth}</span>{email&&<span>{email}</span>}</div></div><label>Verification code<input required type="text" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,""))} placeholder="000000"/></label><p className="bs-help">{expired?"This code has expired. Request a new one.":"The code is valid for up to five minutes. Never share it."}</p><button type="button" className="auth-v4-back" disabled={busy||!canRequest} onClick={resend}>{sendsRemaining===0?"No resend requests remaining":retrySeconds>0?"Resend available in "+retrySeconds+"s":"Resend verification code"}</button>{sendsRemaining!==null&&<p className="bs-help">{sendsRemaining===0?"If you do not receive the code, contact your administrator for a new invitation.":sendsRemaining+" code request"+(sendsRemaining===1?"":"s")+" remaining. Check blocked or spam messages before retrying."}</p>}<button type="button" className="auth-v4-back" disabled={busy} onClick={()=>{setChallenge("");setCode("");}}>Edit details</button></>}
 {error&&<p role="alert" className="calc-error">{error}</p>}{invite&&!verify&&retrySeconds>0&&<p className="bs-help">You can request a new code in {retrySeconds}s.</p>}{invite&&!verify&&sendsRemaining===0&&<p className="bs-help">If you do not receive a valid code, ask your administrator for a new invitation.</p>}
 <button type="submit" className="st-primary" disabled={busy||(mode!=="start"&&!token)||(invite&&(!phone||linkStatus!=="ready"||(verify&&expired)))}>{busy?"Please wait…":mode==="start"?"Send reset link":invite?verify?"Verify & activate":"Confirm details & send code":"Save password"}<ArrowRight size={17}/></button>
 </form>}</AuthFrame>;
}
