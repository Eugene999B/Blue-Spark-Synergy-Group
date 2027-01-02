"use client";
import {Handshake,Plus,Trash2,UserRound,ShieldCheck,CheckCircle2} from "lucide-react";
import {guarantorRelationships,normalizePhone,type GuarantorEvidence,type GuarantorInput} from "../../lib/control/engine";
import {exactPesewas} from "../../lib/control/loan-metrics";
export type GuarantorForm={name:string;phone:string;relationship:string;residentialArea:string;occupation:string;identityRef:string;consentRef:string;liability:string;consentConfirmed:boolean;maskedPhone?:string;retainPhoneAt?:number};
export const blankGuarantor=():GuarantorForm=>({name:"",phone:"",relationship:"",residentialArea:"",occupation:"",identityRef:"",consentRef:"",liability:"",consentConfirmed:false});
export function editGuarantor(g:GuarantorEvidence,index:number):GuarantorForm{return {...blankGuarantor(),name:g.name,maskedPhone:g.phone,retainPhoneAt:index,relationship:g.relationship||"",residentialArea:g.residentialArea||"",occupation:g.occupation||"",identityRef:g.identityRef||"",consentRef:g.consentRef,liability:String(g.liabilityPesewas/100),consentConfirmed:g.consentConfirmed===true};}
export function guarantorPayload(g:GuarantorForm):GuarantorInput{return {name:g.name,phone:g.phone.trim()||g.maskedPhone||"",retainPhoneAt:g.phone.trim()?undefined:g.retainPhoneAt,relationship:g.relationship,residentialArea:g.residentialArea,occupation:g.occupation,identityRef:g.identityRef,consentRef:g.consentRef,liabilityPesewas:exactPesewas(g.liability),consentConfirmed:g.consentConfirmed};}
export function guarantorComplete(g:GuarantorForm,principal:number){try{if(g.phone.trim())normalizePhone(g.phone);else if(g.retainPhoneAt===undefined||!g.maskedPhone)return false;}catch{return false;}const liability=exactPesewas(g.liability);return g.name.trim().length>=3&&guarantorRelationships.some(r=>r===g.relationship)&&g.residentialArea.trim().length>=3&&g.consentRef.trim().length>=4&&liability>0&&liability<=principal&&g.consentConfirmed;}
const amount=(p:number)=>"GH₵ "+(p/100).toLocaleString("en-GH",{minimumFractionDigits:2,maximumFractionDigits:2});
export default function GuarantorSection({rows,onChange,minimum,maximum,principal}:{rows:GuarantorForm[];onChange:(rows:GuarantorForm[])=>void;minimum:number;maximum:number;principal:number}){
 const complete=rows.filter(g=>guarantorComplete(g,principal)).length;
 const set=(i:number,patch:Partial<GuarantorForm>)=>onChange(rows.map((g,j)=>j===i?{...g,...patch}:g));
 const ready=rows.length>=minimum&&rows.length<=maximum&&complete===rows.length;
 return <section className="case-panel loan-guarantor-section">
  <div className="loan-form-heading"><span className="loan-form-icon"><Handshake size={23}/></span><div><h3>4. Guarantors</h3><p>{minimum===0?"Optional for this loan product":minimum+" required by this loan product"} · Maximum {maximum}</p></div><span className={"loan-guarantor-progress "+(ready?"is-ready":"")}>{complete}/{rows.length} complete</span></div>
  {!rows.length&&<div className="loan-guarantor-empty"><Handshake size={25}/><span>{minimum?"Add the required guarantor details.":"No guarantors added."}</span></div>}
  {rows.map((g,i)=><article className="loan-guarantor" aria-label={"Guarantor "+(i+1)} key={i}>
   <header className="loan-guarantor-head"><div><span className="loan-guarantor-avatar"><UserRound size={20}/></span><div><h4>{g.name.trim()||"Guarantor "+(i+1)}</h4><small>Guarantor {i+1}{guarantorComplete(g,principal)?" · Complete":""}</small></div></div><button className="loan-guarantor-remove" type="button" aria-label={"Remove guarantor "+(i+1)} onClick={()=>onChange(rows.filter((_,j)=>i!==j))}><Trash2 size={17}/><span>Remove</span></button></header>
   <div className="st-fields loan-guarantor-fields">
    <label>Full legal name<input required minLength={3} maxLength={80} value={g.name} onChange={e=>set(i,{name:e.target.value,consentConfirmed:false})} placeholder="As shown on their ID"/></label>
    <label>Mobile number<input required={!g.maskedPhone} type="tel" inputMode="tel" maxLength={18} autoComplete="off" value={g.phone} onChange={e=>set(i,{phone:e.target.value,consentConfirmed:false})} placeholder={g.maskedPhone||"024 XXX XXXX"}/>{g.maskedPhone&&<small>Current: {g.maskedPhone}. Leave blank to keep it.</small>}</label>
    <label>Relationship to borrower<select required value={g.relationship} onChange={e=>set(i,{relationship:e.target.value})}><option value="">Select relationship</option>{guarantorRelationships.map(r=><option key={r}>{r}</option>)}</select></label>
    <label>Town / residential area<input required minLength={3} maxLength={100} value={g.residentialArea} placeholder="e.g. Madina, Accra" onChange={e=>set(i,{residentialArea:e.target.value})}/></label>
    <label>Occupation / business <small>(optional)</small><input maxLength={100} value={g.occupation} placeholder="e.g. Trader" onChange={e=>set(i,{occupation:e.target.value})}/></label>
    <label>Identity evidence reference <small>(optional)</small><input maxLength={100} value={g.identityRef} placeholder="Internal document reference" onChange={e=>set(i,{identityRef:e.target.value})}/><small>Use a file reference, not an ID number.</small></label>
   </div>
   <div className="loan-guarantor-consent"><div className="loan-guarantor-consent-title"><ShieldCheck size={18}/><strong>Guarantee & consent</strong></div><div className="st-fields loan-guarantor-fields">
    <label>Agreed liability (GH₵)<input required inputMode="decimal" value={g.liability} placeholder="0.00" onChange={e=>set(i,{liability:e.target.value,consentConfirmed:false})}/>{principal>0&&<small>Maximum {amount(principal)}</small>}</label>
    <label>Consent evidence reference<input required minLength={4} maxLength={100} value={g.consentRef} placeholder="e.g. CONSENT-001" onChange={e=>set(i,{consentRef:e.target.value,consentConfirmed:false})}/><small>Reference the signed or recorded consent.</small></label>
   </div><label className="loan-guarantor-check"><input type="checkbox" required checked={g.consentConfirmed} onChange={e=>set(i,{consentConfirmed:e.target.checked})}/> <span>The guarantor has agreed to the stated liability and their consent evidence is on file.</span></label></div>
  </article>)}
  <div className="loan-guarantor-footer"><button type="button" className="bs-secondary" disabled={rows.length>=maximum} onClick={()=>onChange([...rows,blankGuarantor()])}><Plus size={17}/> Add guarantor</button>{rows.length>0&&<span><small>Total declared liability</small><strong>{amount(rows.reduce((n,g)=>n+exactPesewas(g.liability),0))}</strong></span>}</div>
 </section>;
}
export function GuarantorReview({records,count}:{records:GuarantorEvidence[]|undefined;count:number}){
 return <section className="case-panel loan-guarantor-section"><div className="loan-form-heading"><span className="loan-form-icon"><Handshake size={22}/></span><div><h3>Guarantor details</h3><p>{count} recorded on loan file</p></div></div>
 {records?.length?records.map((g,i)=><article className="loan-guarantor loan-guarantor-review" key={i}><header className="loan-guarantor-head"><div><span className="loan-guarantor-avatar"><UserRound size={19}/></span><div><h4>{g.name}</h4><small>{g.relationship||"Relationship not recorded"} · {g.phone}</small></div></div><span className="loan-guarantor-progress">{amount(g.liabilityPesewas)}</span></header><dl><div><dt>Residential area</dt><dd>{g.residentialArea||"Not recorded"}</dd></div>{g.occupation&&<div><dt>Occupation / business</dt><dd>{g.occupation}</dd></div>}{g.identityRef&&<div><dt>Identity evidence</dt><dd>{g.identityRef}</dd></div>}<div><dt>Consent evidence</dt><dd>{g.consentRef}</dd></div></dl><p className="loan-guarantor-review-status">{g.consentConfirmed?<><CheckCircle2 size={16}/> Consent recorded by officer</>:"Legacy record — consent confirmation not recorded"}</p></article>):<p className="bs-help">No individual guarantor details recorded.</p>}
 </section>;
}
