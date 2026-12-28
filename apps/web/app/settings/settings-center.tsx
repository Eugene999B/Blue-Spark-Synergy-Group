"use client";
import {useEffect,useMemo,useState,type ChangeEvent,type FormEvent} from "react";
import {Building2,Check,ChevronRight,ClipboardCheck,LockKeyhole,Plus,Settings2,ShieldCheck,SlidersHorizontal,Users,Wallet} from "lucide-react";
import "./settings.css";
import {PERMISSIONS,blankProduct,priceProduct,type Permission,type PriceResult,type Product} from "../../lib/control/engine";

type Role={id:string;name:string;system:boolean;description:string;permissions:Permission[]};
type Branch={id:string;code:string;name:string;active:boolean};
type StaffRow={id:string;name:string;phone:string;roleId:string;branchId:string|null;status:string;mustChangePassword:boolean};
type Viewer={id:string;name:string;roleId:string;permissions:Permission[];mustChangePassword:boolean};
type State={
  ready:boolean; setupAvailable?:boolean; viewer:Viewer|null; postingEnabled:boolean; smsEnabled:boolean;
  organization:{legalName:string;city:string;address:string;phone:string;registrationNumber:string};
  security:{sessionMinutes:number;passwordMinLength:number;lockoutAttempts:number;lockoutMinutes:number;mfaRequiredForStaff:boolean;quietHourStart:number;quietHourEnd:number};
  branches:Branch[]; roles:Role[]; products:Product[]; staff:StaffRow[];
  audit:{at:string;actorId:string;action:string;detail:string}[];
};
type Tab="overview"|"organization"|"products"|"roles"|"staff"|"branches"|"security"|"audit";
const tabs:{key:Tab;title:string;icon:typeof ShieldCheck;need?:Permission}[]=[
  {key:"overview",title:"Overview",icon:Settings2},
  {key:"organization",title:"Company",icon:Building2,need:"organization.write"},
  {key:"branches",title:"Branches",icon:Building2,need:"branches.write"},
  {key:"products",title:"Loan products",icon:Wallet,need:"products.propose"},
  {key:"roles",title:"Roles",icon:ShieldCheck,need:"roles.write"},
  {key:"staff",title:"Staff & admins",icon:Users,need:"staff.grant_admin"},
  {key:"security",title:"Security",icon:LockKeyhole,need:"security.write"},
  {key:"audit",title:"Activity",icon:ClipboardCheck,need:"audit.read"}
];
const money=(n:number)=>"GH₵ "+(n/100).toLocaleString("en-GH",{minimumFractionDigits:2,maximumFractionDigits:2});
async function call(path:string,body?:unknown){
  const response=await fetch("/api/control/"+path,{method:body?"POST":"GET",headers:body?{"content-type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined,cache:"no-store"});
  const data=await response.json();
  if(!response.ok)throw new Error(data?.error||"Request failed");
  return data;
}
export default function SettingsCenter({initialTab}:{initialTab:string}){
  const [state,setState]=useState<State|null>(null);
  const [tab,setTab]=useState<Tab>(tabs.some(item=>item.key===initialTab)?initialTab as Tab:"overview");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  async function reload(){const next=await call("state");setState(next);return next as State;}
  useEffect(()=>{reload().catch(e=>setError(e.message));},[]);
  const can=(permission:Permission)=>!!state?.viewer?.permissions.includes(permission);
  const visible=tabs.filter(item=>!item.need||can(item.need)||(item.key==="products"&&can("products.approve"))||(item.key==="audit"&&can("audit.read")));
  if(!state)return <main className="st-wrap"><p role={error?"alert":"status"}>{error||"Loading settings…"}</p></main>;
  if(!state.viewer)return <Gate ready={state.ready} setupAvailable={!!state.setupAvailable} onDone={reload}/>;
  if(state.viewer.mustChangePassword)return <PasswordGate onDone={reload}/>;
  return <main className="st-wrap">
    <header className="st-intro"><div><h1>Institution settings</h1><p>{state.viewer.name}</p></div><div><a href="/operations">Operations</a> <button type="button" onClick={async()=>{await call("logout",{});await reload();}}>Sign out</button></div></header>
    <div className="st-safe"><ShieldCheck size={20}/><p>These rules govern fees, interest, penalties and who may act. Loan posting and SMS stay off until Blue Spark switches those services on.</p></div>
    {error&&<p className="calc-error" role="alert">{error}</p>}
    {notice&&<div className="st-feedback" role="status"><Check size={16}/>{notice}</div>}
    <div className="st-grid">
      <nav className="st-menu" aria-label="Settings sections">{visible.map(({key,title,icon:Icon})=><button key={key} className={tab===key?"st-menu-current":""} onClick={()=>{setTab(key);setError("");setNotice("");}}><Icon size={18}/><span>{title}</span><ChevronRight size={15}/></button>)}</nav>
      <section className="st-work">
        {tab==="overview"&&<Overview state={state}/>}
        {tab==="organization"&&can("organization.write")&&<OrganizationForm state={state} onSaved={async message=>{await reload();setNotice(message);}} onError={setError}/>}
        {tab==="branches"&&can("branches.write")&&<BranchForm state={state} onSaved={async message=>{await reload();setNotice(message);}} onError={setError}/>}
        {tab==="products"&&(can("products.propose")||can("products.approve"))&&<ProductForm state={state} canPropose={can("products.propose")} canApprove={can("products.approve")} onSaved={async message=>{await reload();setNotice(message);}} onError={setError}/>}
        {tab==="roles"&&can("roles.write")&&<RoleForm state={state} onSaved={async message=>{await reload();setNotice(message);}} onError={setError}/>}
        {tab==="staff"&&can("staff.grant_admin")&&<StaffForm state={state} canGrantAdmin={can("staff.grant_admin")} onSaved={async message=>{await reload();setNotice(message);}} onError={setError}/>}
        {tab==="security"&&can("security.write")&&<SecurityForm state={state} onSaved={async message=>{await reload();setNotice(message);}} onError={setError}/>}
        {tab==="audit"&&<AuditList state={state}/>}
      </section>
    </div>
  </main>;
}
function Gate({ready,setupAvailable,onDone}:{ready:boolean;setupAvailable:boolean;onDone:()=>Promise<unknown>}){
  const [form,setForm]=useState({name:"",phone:"",password:"",setupToken:""});
  const [error,setError]=useState("");
  async function submit(event:FormEvent){
    event.preventDefault();setError("");
    try{await call(ready?"login":"setup",form);await onDone();}catch(e){setError(e instanceof Error?e.message:"Request failed");}
  }
  const set=(key:keyof typeof form)=>(event:ChangeEvent<HTMLInputElement>)=>setForm({...form,[key]:event.target.value});
  if(!ready&&!setupAvailable)return <main className="st-wrap"><section className="st-work"><h1>Administrator setup</h1><p>Contact Blue Spark management to authorize setup.</p></section></main>;
  return <main className="st-wrap"><form className="st-work" onSubmit={submit}><h1>{ready?"Staff sign in":"Create the first administrator"}</h1>
    <p className="st-sub">{ready?"Use the phone number and password for your staff role.":"This account can appoint other administrators, managers, officers and custom roles. No default password is built in."}</p>
    {!ready&&<><label className="field"><span>Full name</span><input required value={form.name} onChange={set("name")} autoComplete="name"/></label><label className="field"><span>One-time setup key</span><input required type="password" value={form.setupToken} onChange={set("setupToken")} autoComplete="off"/></label></>}
    <label className="field"><span>Ghana mobile number</span><input value={form.phone} onChange={set("phone")} inputMode="tel" autoComplete="username" placeholder="024 000 0000"/></label>
    <label className="field"><span>Password</span><input type="password" value={form.password} onChange={set("password")} autoComplete={ready?"current-password":"new-password"}/></label>
    {error&&<p className="calc-error" role="alert">{error}</p>}
    <button className="st-primary" type="submit">{ready?"Sign in":"Create administrator"}</button>
  </form></main>;
}
function PasswordGate({onDone}:{onDone:()=>Promise<unknown>}){
  const [password,setPassword]=useState("");const [error,setError]=useState("");
  return <main className="st-wrap"><form className="st-work" onSubmit={async event=>{event.preventDefault();try{await call("password",{password});await onDone();}catch(e){setError(e instanceof Error?e.message:"Request failed");}}}><h1>Replace the temporary password</h1>
    <label className="field"><span>New password</span><input type="password" value={password} onChange={event=>setPassword(event.target.value)}/></label>
    {error&&<p className="calc-error" role="alert">{error}</p>}<button className="st-primary" type="submit">Save password</button></form></main>;
}
function Overview({state}:{state:State}){
  const approved=state.products.filter(item=>item.status==="approved").length;
  const admins=state.staff.filter(item=>item.roleId==="super"&&item.status==="active").length;
  return <><h2>Control status</h2><div className="st-readiness"><div><strong>Administrators</strong><span>{admins} active</span></div><div><strong>Approved products</strong><span>{approved}</span></div><div><strong>Financial posting</strong><span>Off</span></div><div><strong>SMS</strong><span>{state.smsEnabled?"Connected":"Off until Arkesel is connected"}</span></div></div>
    <p className="st-sub">Branch managers approve up to each product’s branch limit. Amounts above that also need Head Office. The person who drafts a product cannot approve it. <a href="/operations">Open the live register</a></p></>;
}
function OrganizationForm({state,onSaved,onError}:{state:State;onSaved:(m:string)=>Promise<void>;onError:(m:string)=>void}){
  const [form,setForm]=useState(state.organization);
  return <form onSubmit={async event=>{event.preventDefault();try{await call("organization",form);await onSaved("Company profile saved.");}catch(e){onError(e instanceof Error?e.message:"Save failed");}}}><h2>Company profile</h2><div className="st-fields">
    <label><span>Registered name</span><input value={form.legalName} onChange={e=>setForm({...form,legalName:e.target.value})}/></label>
    <label><span>Registration number</span><input value={form.registrationNumber} onChange={e=>setForm({...form,registrationNumber:e.target.value})}/></label>
    <label><span>City</span><input value={form.city} onChange={e=>setForm({...form,city:e.target.value})}/></label>
    <label><span>Phone</span><input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></label>
    <label><span>Address</span><input value={form.address} onChange={e=>setForm({...form,address:e.target.value})}/></label>
  </div><button className="st-primary" type="submit">Save company profile</button></form>;
}
function BranchForm({state,onSaved,onError}:{state:State;onSaved:(m:string)=>Promise<void>;onError:(m:string)=>void}){
  const [code,setCode]=useState("");const [name,setName]=useState("");
  return <div><h2>Branches</h2><div className="st-branches">{state.branches.map(branch=><div key={branch.id}><span><Building2 size={20}/></span><div><b>{branch.name}</b><small>{branch.code}</small></div><button className="st-primary" type="button" onClick={async()=>{try{await call("branches/active",{id:branch.id,active:!branch.active});await onSaved(branch.active?"Branch closed.":"Branch reopened.");}catch(e){onError(e instanceof Error?e.message:"Update failed");}}}>{branch.active?"Close":"Reopen"}</button></div>)}</div>
    <form className="st-fields" onSubmit={async event=>{event.preventDefault();try{await call("branches",{code,name});setCode("");setName("");await onSaved("Branch added.");}catch(e){onError(e instanceof Error?e.message:"Could not add branch");}}}>
      <label><span>Code</span><input value={code} onChange={e=>setCode(e.target.value)} placeholder="KSI-HO"/></label>
      <label><span>Name</span><input value={name} onChange={e=>setName(e.target.value)}/></label>
      <button className="st-primary" type="submit"><Plus size={16}/> Add branch</button>
    </form></div>;
}
function ProductForm({state,canPropose,canApprove,onSaved,onError}:{state:State;canPropose:boolean;canApprove:boolean;onSaved:(m:string)=>Promise<void>;onError:(m:string)=>void}){
  const [product,setProduct]=useState<Product>(blankProduct());
  const [sample,setSample]=useState({principal:"1000",term:"3",income:"2500"});
  const preview=useMemo<PriceResult|null>(()=>{try{return priceProduct(product,Math.round(Number(sample.principal)*100),Number(sample.term),Math.round(Number(sample.income)*100));}catch{return null;}},[product,sample]);
  const set=<K extends keyof Product>(key:K,value:Product[K])=>setProduct(current=>({...current,[key]:value}));
  return <div><h2>Loan product rules</h2><p className="st-sub">Processing fee can be a fixed amount plus a percentage of principal, with an optional cap. Late charge is annual, only on the unpaid instalment, and only after the grace period. A second officer must approve before a version is used.</p>
    {canPropose&&<form onSubmit={async event=>{event.preventDefault();try{await call("products",{product});await onSaved("Draft saved. Submit it for a second officer to approve.");}catch(e){onError(e instanceof Error?e.message:"Could not save product");}}}>
      <div className="st-fields">
        <label><span>Code</span><input value={product.code} onChange={e=>set("code",e.target.value.toUpperCase())}/></label>
        <label><span>Name</span><input value={product.name} onChange={e=>set("name",e.target.value)}/></label>
        <label><span>Interest method</span><select value={product.method} onChange={e=>set("method",e.target.value as Product["method"])}><option value="FLAT">Flat</option><option value="REDUCING">Reducing balance</option></select></label>
        <label><span>Frequency</span><select value={product.frequency} onChange={e=>set("frequency",e.target.value as Product["frequency"])}><option value="WEEKLY">Weekly</option><option value="MONTHLY">Monthly</option></select></label>
        <label><span>Annual interest %</span><input value={product.annualRatePercent} onChange={e=>set("annualRatePercent",e.target.value)} inputMode="decimal"/></label>
        <label><span>Late annual %</span><input value={product.lateAnnualRatePercent} onChange={e=>set("lateAnnualRatePercent",e.target.value)} inputMode="decimal"/></label>
        <label><span>Grace days</span><input value={product.graceDays} onChange={e=>set("graceDays",Number(e.target.value))} inputMode="numeric"/></label>
        <label><span>Processing fee GHS</span><input value={(product.processingFeePesewas/100).toString()} onChange={e=>set("processingFeePesewas",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Processing fee %</span><input value={(product.processingFeeBps/100).toString()} onChange={e=>set("processingFeeBps",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Fee cap GHS, blank for none</span><input value={product.processingFeeCapPesewas==null?"":(product.processingFeeCapPesewas/100).toString()} onChange={e=>set("processingFeeCapPesewas",e.target.value.trim()?Math.round(Number(e.target.value)*100):null)} inputMode="decimal"/></label>
        <label><span>Collateral fixed GHS</span><input value={(product.collateralFixedPesewas/100).toString()} onChange={e=>set("collateralFixedPesewas",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Collateral %</span><input value={(product.collateralBps/100).toString()} onChange={e=>set("collateralBps",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Risk premium %</span><input value={(product.riskPremiumBps/100).toString()} onChange={e=>set("riskPremiumBps",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Minimum months</span><input value={product.minTermMonths} onChange={e=>set("minTermMonths",Number(e.target.value))} inputMode="numeric"/></label>
        <label><span>Maximum months</span><input value={product.maxTermMonths} onChange={e=>set("maxTermMonths",Number(e.target.value))} inputMode="numeric"/></label>
        <label><span>Minimum principal GHS</span><input value={(product.minPrincipalPesewas/100).toString()} onChange={e=>set("minPrincipalPesewas",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Maximum principal GHS</span><input value={(product.maxPrincipalPesewas/100).toString()} onChange={e=>set("maxPrincipalPesewas",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Branch can approve up to GHS</span><input value={(product.branchApprovalLimitPesewas/100).toString()} onChange={e=>set("branchApprovalLimitPesewas",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Max instalment of income %</span><input value={(product.maxInstallmentToIncomeBps/100).toString()} onChange={e=>set("maxInstallmentToIncomeBps",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Minimum guarantors</span><input value={product.minGuarantors} onChange={e=>set("minGuarantors",Number(e.target.value))} inputMode="numeric"/></label>
        <label><span>Early settlement</span><select value={product.earlySettlement} onChange={e=>{const early=e.target.value as Product["earlySettlement"];setProduct(current=>({...current,earlySettlement:early,unearnedRebateBps:early==="CONTRACTUAL_REMAINING"?0:early==="REDUCING_ACCRUED"?10000:current.unearnedRebateBps}));}}><option value="REBATE_UNEARNED_INTEREST">Rebate unearned interest</option><option value="REDUCING_ACCRUED">Charge accrued reducing interest</option><option value="CONTRACTUAL_REMAINING">Charge the full remaining contract</option></select></label>
        <label><span>Unearned interest rebate %</span><input value={(product.unearnedRebateBps/100).toString()} onChange={e=>set("unearnedRebateBps",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Overpayment</span><select value={product.surplus} onChange={e=>set("surplus",e.target.value as Product["surplus"])}><option value="REJECT">Reject</option><option value="HOLD_SUSPENSE">Hold as suspense</option></select></label>
      </div>
      <div className="st-fields">
        <label><span>Sample principal GHS</span><input value={sample.principal} onChange={e=>setSample({...sample,principal:e.target.value})}/></label>
        <label><span>Sample months</span><input value={sample.term} onChange={e=>setSample({...sample,term:e.target.value})}/></label>
        <label><span>Sample monthly income GHS</span><input value={sample.income} onChange={e=>setSample({...sample,income:e.target.value})}/></label>
      </div>
      {preview&&<div className="st-readiness"><div><strong>Fee</strong><span>{money(preview.processingFeePesewas)}</span></div><div><strong>Interest</strong><span>{product.method==="FLAT"?money(preview.interestPesewas):"Priced on the reducing schedule"}</span></div><div><strong>Example late charge</strong><span>{money(preview.penaltyExamplePesewas)} on GH₵ 1,000 after 10 days</span></div><div><strong>Approval</strong><span>{preview.approvalChain.join(" → ")}</span></div></div>}
      {preview&&!preview.eligible&&<p className="calc-error">{preview.reasons.join(" ")}</p>}
      <button className="st-primary" type="submit"><SlidersHorizontal size={16}/> Save draft</button>
    </form>}
    <div className="st-table-wrap"><table><thead><tr><th>Product</th><th>Version</th><th>Status</th><th></th></tr></thead><tbody>{state.products.map(item=><tr key={item.id}><td><strong>{item.name}</strong><small>{item.code} · {item.annualRatePercent}% · fee {(item.processingFeeBps/100).toFixed(2)}%</small></td><td>{item.version}</td><td>{item.status}</td><td>{item.status==="draft"&&canPropose&&<button className="st-primary" type="button" onClick={async()=>{try{await call("products/submit",{id:item.id});await onSaved("Submitted for approval.");}catch(e){onError(e instanceof Error?e.message:"Submit failed");}}}>Submit</button>}{item.status==="pending"&&canApprove&&<button className="st-primary" type="button" onClick={async()=>{try{await call("products/decide",{id:item.id,approve:true});await onSaved("Product approved.");}catch(e){onError(e instanceof Error?e.message:"Approval failed");}}}>Approve</button>}</td></tr>)}</tbody></table></div>
  </div>;
}
function RoleForm({state,onSaved,onError}:{state:State;onSaved:(m:string)=>Promise<void>;onError:(m:string)=>void}){
  const [name,setName]=useState("");const [description,setDescription]=useState("");
  const [permissions,setPermissions]=useState<Permission[]>(["lending.quote","customers.read"]);
  function toggle(permission:Permission){setPermissions(current=>current.includes(permission)?current.filter(item=>item!==permission):[...current,permission]);}
  return <div><h2>Roles</h2><p className="st-sub">Built-in positions stay fixed. Add a role when the nine standard positions are not enough. You can only grant permissions you already hold, and a custom role cannot appoint administrators.</p>
    <div className="st-table-wrap"><table><thead><tr><th>Role</th><th>Permissions</th></tr></thead><tbody>{state.roles.map(role=><tr key={role.id}><td><strong>{role.name}</strong><small>{role.system?"Built-in":"Custom"} · {role.description}</small></td><td>{role.permissions.length}</td></tr>)}</tbody></table></div>
    <form onSubmit={async event=>{event.preventDefault();try{await call("roles",{name,description,permissions});setName("");setDescription("");await onSaved("Role created.");}catch(e){onError(e instanceof Error?e.message:"Could not create role");}}}>
      <div className="st-fields"><label><span>New role name</span><input value={name} onChange={e=>setName(e.target.value)}/></label><label><span>Description</span><input value={description} onChange={e=>setDescription(e.target.value)}/></label></div>
      <div className="st-toggle-list">{PERMISSIONS.filter(item=>item!=="staff.grant_admin").map(permission=><label key={permission} className="st-toggle"><span><b>{permission}</b></span><input type="checkbox" checked={permissions.includes(permission)} onChange={()=>toggle(permission)}/></label>)}</div>
      <button className="st-primary" type="submit"><Plus size={16}/> Create role</button>
    </form></div>;
}
function StaffForm({state,canGrantAdmin,onSaved,onError}:{state:State;canGrantAdmin:boolean;onSaved:(m:string)=>Promise<void>;onError:(m:string)=>void}){
  const [form,setForm]=useState({name:"",phone:"",roleId:state.roles.find(role=>role.id==="credit")?.id||state.roles[0].id,branchId:state.branches[0]?.id||"",password:""});
  
  return <div><h2>Staff and administrators</h2><p className="st-sub">{canGrantAdmin?"You can appoint another Super Administrator as well as every other position.":"You can appoint positions inside your authority. Appointing an administrator requires a Super Administrator."} The temporary password must be changed at first sign-in. Share it privately with the staff member.</p>
    <div className="st-table-wrap"><table><thead><tr><th>Name</th><th>Phone</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>{state.staff.map(person=><tr key={person.id}><td><strong>{person.name}</strong></td><td>{person.phone}</td><td>{state.roles.find(role=>role.id===person.roleId)?.name}</td><td>{person.status}</td><td><button className="st-primary" type="button" onClick={async()=>{try{await call("staff/status",{id:person.id,status:person.status==="active"?"suspended":"active"});await onSaved("Staff status updated.");}catch(e){onError(e instanceof Error?e.message:"Update failed");}}}>{person.status==="active"?"Suspend":"Restore"}</button></td></tr>)}</tbody></table></div>
    <form className="st-fields" onSubmit={async event=>{event.preventDefault();try{await call("staff",{...form,branchId:form.branchId||null});setForm({...form,name:"",phone:"",password:""});await onSaved("Staff account created.");}catch(e){onError(e instanceof Error?e.message:"Could not create staff");}}}>
      <label><span>Name</span><input value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
      <label><span>Phone</span><input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="024 000 0000"/></label>
      <label><span>Role</span><select value={form.roleId} onChange={e=>setForm({...form,roleId:e.target.value})}>{state.roles.filter(role=>canGrantAdmin||role.id!=="super").map(role=><option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
      <label><span>Branch, if the role is branch-based</span><select value={form.branchId} onChange={e=>setForm({...form,branchId:e.target.value})}><option value="">All branches</option>{state.branches.filter(branch=>branch.active).map(branch=><option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
      <label><span>Temporary password</span><input type="password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/></label>
      <button className="st-primary" type="submit"><Plus size={16}/> Create staff account</button>
    </form>
    
  </div>;
}
function SecurityForm({state,onSaved,onError}:{state:State;onSaved:(m:string)=>Promise<void>;onError:(m:string)=>void}){
  const [form,setForm]=useState(state.security);
  return <form onSubmit={async event=>{event.preventDefault();try{await call("security",form);await onSaved("Security policy saved. Staff MFA remains required.");}catch(e){onError(e instanceof Error?e.message:"Save failed");}}}><h2>Security policy</h2><div className="st-fields">
    <label><span>Session minutes</span><input value={form.sessionMinutes} onChange={e=>setForm({...form,sessionMinutes:Number(e.target.value)})} inputMode="numeric"/></label>
    <label><span>Minimum password length</span><input value={form.passwordMinLength} onChange={e=>setForm({...form,passwordMinLength:Number(e.target.value)})} inputMode="numeric"/></label>
    <label><span>Attempts before lockout</span><input value={form.lockoutAttempts} onChange={e=>setForm({...form,lockoutAttempts:Number(e.target.value)})} inputMode="numeric"/></label>
    <label><span>Lockout minutes</span><input value={form.lockoutMinutes} onChange={e=>setForm({...form,lockoutMinutes:Number(e.target.value)})} inputMode="numeric"/></label>
    <label><span>Quiet hour starts</span><input value={form.quietHourStart} onChange={e=>setForm({...form,quietHourStart:Number(e.target.value)})} inputMode="numeric"/></label>
    <label><span>Quiet hour ends</span><input value={form.quietHourEnd} onChange={e=>setForm({...form,quietHourEnd:Number(e.target.value)})} inputMode="numeric"/></label>
  </div><p className="st-sub">Staff multi-factor authentication stays on. It takes effect with the company identity provider. SMS is not sent from this screen.</p><button className="st-primary" type="submit">Save security policy</button></form>;
}
function AuditList({state}:{state:State}){
  return <div><h2>Activity</h2><div className="st-table-wrap"><table><thead><tr><th>When</th><th>Action</th><th>Detail</th></tr></thead><tbody>{state.audit.map((event,index)=><tr key={index}><td>{event.at.slice(0,16).replace("T"," ")}</td><td>{event.action}</td><td>{event.detail}</td></tr>)}</tbody></table></div></div>;
}
