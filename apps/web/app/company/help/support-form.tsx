"use client";
import {useState} from "react";
import {ArrowRight,CheckCircle2,MessageCircle} from "lucide-react";
import {supportTopics,type SupportTopic} from "../../../lib/support-topics";
import {STAFF_ORIGIN} from "../../../lib/portal-origins";
export default function SupportForm({initialTopic}:{initialTopic:SupportTopic}){
 const [topic,setTopic]=useState(initialTopic),[name,setName]=useState(""),[phone,setPhone]=useState(""),[email,setEmail]=useState(""),[message,setMessage]=useState(""),[consent,setConsent]=useState(false),[website,setWebsite]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[reference,setReference]=useState("");
 return <section className="help-form" id="message"><h2><MessageCircle size={22}/> Message our team</h2>{reference?<div className="help-success" role="status"><CheckCircle2 size={30}/><h3>Enquiry received</h3><p>Our team can follow up via the contact details you provided. Keep your reference:</p><strong>{reference}</strong><button className="public-outline" onClick={()=>{setReference("");setMessage("");setConsent(false);}}>Send another enquiry</button></div>:<form onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);setError("");try{
 const url=["localhost","127.0.0.1"].includes(location.hostname)?"/api/public-support":STAFF_ORIGIN+"/api/public-support";
 const response=await fetch(url,{method:"POST",headers:{"content-type":"application/json"},credentials:"omit",body:JSON.stringify({name,phone,email,topic,message,consent,website}),signal:AbortSignal.timeout(15000)});
 const data=await response.json();if(!response.ok||!data.reference)throw new Error(data.error||"Could not send your enquiry.");setReference(data.reference);
 }catch(e){setError(e instanceof Error?e.message:"Unable to send. Try again.");}finally{setBusy(false);}}}>
 <label>What can we help with?<select value={topic} onChange={e=>setTopic(e.target.value as SupportTopic)}>{Object.entries(supportTopics).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <label>Full name<input required minLength={3} maxLength={80} autoComplete="name" value={name} onChange={e=>setName(e.target.value)}/></label>
 <div className="help-form-row"><label>Mobile number<input required type="tel" autoComplete="tel" placeholder="024 XXX XXXX" value={phone} onChange={e=>setPhone(e.target.value)}/></label><label>Email (optional)<input type="email" maxLength={120} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label></div>
 <label>Your message<textarea required minLength={5} maxLength={1500} rows={5} value={message} onChange={e=>setMessage(e.target.value)} placeholder="Tell us what you need help with."/><small>{message.length}/1500</small></label>
 <div hidden aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={e=>setWebsite(e.target.value)}/></label></div>
 <label className="help-consent"><input required type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> <span>I agree that Blue Spark may use these details to respond to my enquiry. Do not share PINs, codes or identity documents.</span></label>
 {error&&<p role="alert" className="help-error">{error}</p>}<button type="submit" className="public-button" disabled={busy}>{busy?"Sending…":"Send message"} <ArrowRight size={18}/></button></form>}</section>;
}
