"use client";
import SupportInbox from "./support-inbox";
import CustomerWorkspace from "./customer-workspace";
import AuthFrame from "../../components/auth-frame";
import { COMPANY_ORIGIN, CUSTOMER_ORIGIN, STAFF_ORIGIN } from "../../lib/portal-origins";
import SmsCentre from "./sms-centre";
import {staffInvitationIntro,staffInvitationMessage,invitationSmsSegments} from "../../lib/control/staff-invite-message";
import SmsAlerts from "./sms-alerts";
import LaunchReadiness from "./launch-readiness";
import Shareholders from "./shareholders";
import LoanAccounts from "./loan-accounts";
import TermsSettings from "./terms-settings";
import {Eye,EyeOff} from "lucide-react";
import {useEffect,useMemo,useState,type ChangeEvent,type FormEvent} from "react";
import {Building2,Check,ChevronRight,ClipboardCheck,LockKeyhole,Plus,Settings2,ShieldCheck,SlidersHorizontal,Users,Wallet,ArrowRight,LogOut,Send,MailCheck,LayoutDashboard,FileText,Calculator,Search} from "lucide-react";
import "./settings.css";
import {WorkspaceShell,SettingsLinks} from "../../components/workspace-shell";
import {Portfolio,Accounting,FinancialStatements,ExportCentre,Documents,JournalRegister,type Report,type SmsRow} from "./management";
import {reportKinds,canBuildReport} from "../../lib/control/export-model";
import type {JournalDraft} from "../../lib/control/journal";
import type {LedgerAccount} from "../../lib/control/reporting";
import type {Application} from "../../lib/control/engine";
import {PERMISSIONS,blankProduct,productMatchesPolicy,canOriginate,servicingPolicyReady,type Permission,type PriceResult,type Product,type BusinessPolicy,type BusinessLimits} from "../../lib/control/engine";

type Role={id:string;name:string;system:boolean;description:string;permissions:Permission[]};
type Branch={id:string;code:string;name:string;active:boolean};
type StaffRow={id:string;name:string;phone:string;roleId:string;branchId:string|null;status:string;mustChangePassword:boolean;dateOfBirth?:string;email?:string;phoneVerifiedAt?:string;shareholder?:boolean};
type Viewer={id:string;name:string;roleId:string;permissions:Permission[];mustChangePassword:boolean;shareholder?:boolean;profile?:{dateOfBirth?:string;email?:string;phoneVerifiedAt?:string}};
type InviteRow={id:string;name:string;phone:string;roleId:string;branchId:string|null;issuedAt:number;expiresAt:number;status:string};
type State={
  journalDrafts?:(JournalDraft&{createdByName?:string;decidedByName?:string})[];report?:Report|null;ledgerAccounts?:LedgerAccount[];smsConfigured?:boolean;smsSenderApproved?:boolean;smsLog?:SmsRow[];applications?:Application[];
  customerOnboardingEnabled?:boolean;customers?:{id:string;active:boolean}[];portalSummary?:{enabled:boolean;requests:number;verification:number;unread:number;publicEnquiries?:number};
  ready:boolean; setupAvailable?:boolean; adminRecoveryAvailable?:boolean; viewer:Viewer|null; postingEnabled:boolean; loanRecordingEnabled?:boolean; smsEnabled:boolean;
  organization:{legalName:string;city:string;address:string;phone:string;registrationNumber:string;publicEmail?:string;supportPhone?:string;supportEmail?:string;whatsapp?:string;supportHours?:string;publishContact?:boolean};
  security:{sessionMinutes:number;passwordMinLength:number;lockoutAttempts:number;lockoutMinutes:number;mfaRequiredForStaff:boolean;quietHourStart:number;quietHourEnd:number};
  branches:Branch[]; roles:Role[]; products:Product[]; businessPolicies:BusinessPolicy[]; staff:StaffRow[]; invites:InviteRow[];
  audit:{at:string;actorId:string;action:string;detail:string}[];
};
type Tab="shares"|"payments"|"support"|"loan-accounts"|"terms"|"customer-services"|"customer-access"|"account"|"journals"|"settings"|"finance"|"accounting"|"sms"|"sms-alerts"|"launch-readiness"|"exports"|"documents"|"overview"|"organization"|"business-policy"|"products"|"roles"|"staff"|"branches"|"security"|"audit";
const tabs:{key:Tab;title:string;icon:typeof ShieldCheck;need?:Permission}[]=[
 {key:"shares",title:"Shares & ownership",icon:Wallet},
 {key:"support",title:"Website enquiries",icon:MailCheck},{key:"customer-services",title:"Customer services",icon:Users},{key:"customer-access",title:"Customer access",icon:LockKeyhole},
  {key:"account",title:"My account",icon:LockKeyhole},
  {key:"journals",title:"Manual journals",icon:FileText},
  {key:"settings",title:"Settings",icon:Settings2},
  {key:"loan-accounts",title:"Loan accounts",icon:Wallet},{key:"payments",title:"Record payments",icon:Wallet},
  {key:"terms",title:"Terms & agreements",icon:FileText,need:"staff.grant_admin"},
  {key:"finance",title:"Portfolio reports",icon:LayoutDashboard},
  {key:"accounting",title:"Accounting",icon:Wallet},
  {key:"sms",title:"SMS centre",icon:Send},{key:"sms-alerts",title:"SMS notifications",icon:Send,need:"staff.grant_admin"},{key:"launch-readiness",title:"Launch readiness",icon:ShieldCheck,need:"staff.grant_admin"},
  {key:"exports",title:"Exports",icon:FileText},
  {key:"documents",title:"Loan documents",icon:FileText},
  {key:"overview",title:"Overview",icon:Settings2},
  {key:"organization",title:"Company",icon:Building2,need:"organization.write"},
  {key:"branches",title:"Branches",icon:Building2,need:"branches.write"},
  {key:"business-policy",title:"Business policy",icon:SlidersHorizontal,need:"organization.write"},
  {key:"products",title:"Loan products & rates",icon:Wallet,need:"products.propose"},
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
export default function SettingsCenter({initialLoan="",initialTab}:{initialTab:string;initialLoan?:string}){
  const [state,setState]=useState<State|null>(null);
  const [requestedTab]=useState<Tab>(tabs.some(item=>item.key===initialTab)?initialTab as Tab:"overview");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  async function reload(){const next=await call(requestedTab==="sms"?"state?smsHistory=1":"state");setState(next);return next as State;}
  useEffect(()=>{reload().catch(e=>setError(e.message));},[]);
  const can=(permission:Permission)=>!!state?.viewer?.permissions.includes(permission);
  const visible=tabs.filter(item=>!item.need||can(item.need)||(item.key==="products"&&can("products.approve"))||(item.key==="business-policy"&&can("products.approve")&&can("scope.all"))||(item.key==="audit"&&can("audit.read")));
  if(!state)return <main className="st-wrap"><p role={error?"alert":"status"}>{error||"Loading settings…"}</p></main>;
  if(!state.viewer)return !state.ready&&state.setupAvailable?<SetupGate onDone={reload}/>:<Gate onDone={reload} adminRecoveryAvailable={state.adminRecoveryAvailable===true}/>;
  if(state.viewer.mustChangePassword)return <PasswordGate onDone={reload}/>;
  const tab:Tab=state.viewer.roleId==="shareholder"&&requestedTab!=="account"?"shares":requestedTab;
  const title=tabs.find(t=>t.key===tab)?.title||"Overview";
  const finance=can("finance.read")||can("reports.all")||can("reports.branch");
  const loan=can("lending.originate")||can("lending.branch_review")||can("lending.head_office");
  const customerServices=can("customers.write")||can("customers.support")||loan;
  const allowed=tab==="shares"?state.viewer.roleId==="super"||state.viewer.shareholder===true:tab==="support"?can("customers.support")||can("customers.write"):tab==="payments"?can("lending.collect")||can("finance.read")||can("finance.review"):tab==="loan-accounts"?loan||finance||can("lending.disburse")||can("lending.collect"):tab==="terms"?state.viewer.roleId==="super":tab==="customer-services"?customerServices:tab==="customer-access"?state.viewer.roleId==="super":tab==="finance"?finance:(tab==="accounting"||tab==="journals")?can("finance.read"):(tab==="sms"||tab==="sms-alerts"||tab==="launch-readiness")?state.viewer.roleId==="super":tab==="documents"?loan:tab==="exports"?reportKinds.some(k=>canBuildReport(k,state.viewer!.permissions,state.viewer!.roleId)):visible.some(t=>t.key===tab);
  const navigate=(next:Tab)=>{window.location.href="/settings?tab="+next;};
  return <WorkspaceShell viewer={state.viewer} roleName={state.roles.find(r=>r.id===state.viewer?.roleId)?.name} title={title} active={tab} onLogout={async()=>{try{await call("logout",{});await reload();}catch(e){setError(e instanceof Error?e.message:"Sign out failed");}}}>
    {["organization","branches","business-policy","products","security","terms","sms-alerts","launch-readiness"].includes(tab)&&<a className="bs-back-link" href="/settings?tab=settings">← All settings</a>}
    {!allowed&&<div className="bs-empty">You do not have access to this workspace. <a href="/settings">Return to overview</a></div>}
    {error&&<p className="calc-error" role="alert">{error}</p>}
    {notice&&<div className="st-feedback" role="status"><Check size={16}/>{notice}</div>}
    <section className={tab==="overview"?"bs-overview":"st-work bs-work-card"}>
        {tab==="shares"&&allowed&&<Shareholders/>}
        {tab==="overview"&&<Overview state={state} navigate={navigate}/>}
        {(tab==="loan-accounts"||tab==="payments")&&allowed&&<LoanAccounts key={tab} viewer={state.viewer} mode={tab==="payments"?"payments":"accounts"} initialLoan={initialLoan}/>}
        {tab==="terms"&&allowed&&<TermsSettings/>}
        {tab==="settings"&&<SettingsLinks permissions={state.viewer.permissions}/>}
        {tab==="support"&&allowed&&<SupportInbox/>}
        {tab==="customer-services"&&allowed&&<CustomerWorkspace mode="work" permissions={state.viewer.permissions} superAdmin={state.viewer.roleId==="super"}/>}
        {tab==="customer-access"&&allowed&&<CustomerWorkspace mode="settings" permissions={state.viewer.permissions} superAdmin={true}/>}
        {tab==="finance"&&finance&&<Portfolio report={state.report}/>}
        {tab==="account"&&state.viewer.profile&&<div className="sh-panel"><h3>Account profile</h3><p>Date of birth: {state.viewer.profile.dateOfBirth||"Not recorded"}</p><p>Email: {state.viewer.profile.email||"Not provided"}</p><p>Verified mobile: {state.viewer.profile.phoneVerifiedAt?state.viewer.profile.phoneVerifiedAt.slice(0,10):"Not recorded"}</p></div>}
        {tab==="account"&&<MyAccount state={state} onSaved={async()=>{await reload();setNotice("Password changed.");}}/>}
        {tab==="journals"&&can("finance.read")&&<JournalRegister accounts={state.ledgerAccounts||[]} branches={state.branches} rows={state.journalDrafts||[]} viewer={state.viewer} onSubmit={async v=>{await call("accounting/journals",v);await reload();setNotice("Journal submitted for independent review.");}} onDecide={async v=>{await call("accounting/journals/decide",v);await reload();setNotice("Journal review recorded.");}} postingEnabled={state.postingEnabled} onPost={async v=>{await call("accounting/journals/post",v);await reload();setNotice("Journal posted.");}} onReverse={async v=>{await call("accounting/journals/reversal",v);await reload();setNotice("Correction submitted.");}}/>}
        {tab==="accounting"&&can("finance.read")&&<><FinancialStatements/><Accounting accounts={state.ledgerAccounts||[]} canManage={can("finance.reconcile")&&can("scope.all")} onSave={async value=>{await call("accounting/accounts",value);await reload();setNotice("Account created.");}}/></>}
        {tab==="sms-alerts"&&allowed&&<SmsAlerts/>}
        {tab==="launch-readiness"&&allowed&&<LaunchReadiness/>}
        {tab==="sms"&&state.viewer.roleId==="super"&&<SmsCentre configured={!!state.smsConfigured} approved={!!state.smsSenderApproved} rows={state.smsLog||[]} branches={state.branches} onRefresh={reload} onSave={async value=>{await call("sms/policy",value);await reload();setNotice("SMS policy saved.");}}/>}
        {tab==="exports"&&allowed&&<ExportCentre viewer={state.viewer} branches={state.branches}/>}
        {tab==="documents"&&loan&&<Documents apps={state.applications||[]}/>}
        {tab==="organization"&&can("organization.write")&&<OrganizationForm state={state} onSaved={async message=>{await reload();setNotice(message);}} onError={setError}/>}
        {tab==="branches"&&can("branches.write")&&<BranchForm state={state} onSaved={async message=>{await reload();setNotice(message);}} onError={setError}/>}
        {tab==="business-policy"&&(can("organization.write")||can("products.approve")&&can("scope.all"))&&<BusinessPolicyForm state={state} canPropose={can("organization.write")&&can("scope.all")} canApprove={can("products.approve")&&can("scope.all")} onSaved={async message=>{await reload();setNotice(message);}} onError={setError}/>}
        {tab==="products"&&(can("products.propose")||can("products.approve"))&&<ProductForm state={state} canPropose={can("products.propose")} canApprove={can("products.approve")} onSaved={async message=>{await reload();setNotice(message);}} onError={setError}/>}
        {tab==="roles"&&can("roles.write")&&<RoleForm state={state} onSaved={async message=>{await reload();setNotice(message);}} onError={setError}/>}
        {tab==="staff"&&can("staff.grant_admin")&&<StaffForm state={state} canGrantAdmin={can("staff.grant_admin")} onRemoved={id=>setState(previous=>previous?{...previous,invites:(previous.invites||[]).filter(i=>i.id!==id)}:previous)} onSaved={async message=>{await reload();setNotice(message);}} onError={setError}/>}
        {tab==="security"&&can("security.write")&&<SecurityForm state={state} onSaved={async message=>{await reload();setNotice(message);}} onError={setError}/>}
        {tab==="audit"&&can("audit.read")&&can("scope.all")&&<AuditList state={state}/>}
      </section>
  </WorkspaceShell>;
}
function SetupGate({onDone}:{onDone:()=>Promise<unknown>}){
 const [form,setForm]=useState({name:"",phone:"",setupToken:"",password:"",confirm:""}),[busy,setBusy]=useState(false),[error,setError]=useState("");
 return <AuthFrame audience="staff" title="First administrator" description="Complete your authorized institution setup."><form className="bs-auth-form" onSubmit={async e=>{e.preventDefault();setError("");if(form.password!==form.confirm){setError("Passwords must match.");return;}setBusy(true);try{await call("setup",form);await onDone();}catch(e){setError(e instanceof Error?e.message:"Setup failed");}finally{setBusy(false);}}}>
 {([["name","Full name","text"],["phone","Owner mobile number","tel"],["setupToken","One-time setup token","password"],["password","New password","password"],["confirm","Confirm password","password"]] as const).map(([key,label,type])=><label key={key}>{label}<input required type={type} autoComplete={key==="password"||key==="confirm"?"new-password":"off"} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}
 {error&&<p role="alert" className="calc-error">{error}</p>}<button className="st-primary" disabled={busy}>{busy?"Setting up…":"Create first administrator"}</button></form></AuthFrame>;
}
function Gate({onDone,adminRecoveryAvailable}:{onDone:()=>Promise<unknown>;adminRecoveryAvailable:boolean}){
  const [form,setForm]=useState({phone:"",password:"",code:"",confirmPassword:""});const [error,setError]=useState("");const [busy,setBusy]=useState(false);const [recovery,setRecovery]=useState(false);const [showPassword,setShowPassword]=useState(false);
  async function submit(event:FormEvent){event.preventDefault();setError("");setBusy(true);try{await call(recovery?"admin-recovery":"login",recovery?form:{phone:form.phone,password:form.password});await onDone();}catch(e){setError(e instanceof Error?e.message:"Request failed");}finally{setBusy(false);}}
  return <AuthFrame audience="staff" title={recovery?"Recover administrator access":"Staff sign in"} description={recovery?"Enter your one-time recovery code and choose a new password.":"Staff and shareholders sign in with their mobile number and password."}><form className="bs-auth-form" onSubmit={submit}>
      <label>Mobile number<input required type="tel" inputMode="tel" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} autoComplete="username" placeholder="05X XXX XXXX"/></label>
      {recovery&&<label>One-time recovery code<input required type="password" autoComplete="off" value={form.code} onChange={e=>setForm({...form,code:e.target.value})}/></label>}
      <label>{recovery?"New permanent password":"Password"}<div className="bs-password-field"><input required type={showPassword?"text":"password"} value={form.password} onChange={e=>setForm({...form,password:e.target.value})} autoComplete={recovery?"new-password":"current-password"}/><button type="button" aria-label={showPassword?"Hide password":"Show password"} onClick={()=>setShowPassword(!showPassword)}>{showPassword?<EyeOff size={19}/>:<Eye size={19}/>}</button></div></label>
      {recovery&&<label>Confirm new password<input required type="password" autoComplete="new-password" value={form.confirmPassword} onChange={e=>setForm({...form,confirmPassword:e.target.value})}/></label>}
      {!recovery&&<a className="bs-forgot" href="/staff/recovery">Forgot password?</a>}{error&&<p role="alert" className="calc-error">{error}</p>}
      <button type="submit" disabled={busy} className="st-primary">{busy?"Please wait…":recovery?"Reset password and sign in":"Sign in"}<ArrowRight size={18}/></button>
    </form>{adminRecoveryAvailable&&<button className="bs-forgot" type="button" onClick={()=>{setRecovery(!recovery);setError("");setForm({...form,password:"",code:"",confirmPassword:""});}}>{recovery?"Back to sign in":"Use one-time administrator recovery code"}</button>}</AuthFrame>;
}
function PasswordGate({onDone}:{onDone:()=>Promise<unknown>}){
  const [password,setPassword]=useState("");const [error,setError]=useState("");
  return <AuthFrame audience="staff" title="Set a new password" description="Replace your temporary password before continuing."><form className="bs-auth-form" onSubmit={async event=>{event.preventDefault();try{await call("password",{password});await onDone();}catch(e){setError(e instanceof Error?e.message:"Request failed");}}}><label>New password<input type="password" required autoComplete="new-password" value={password} onChange={event=>setPassword(event.target.value)}/></label>
    {error&&<p className="calc-error" role="alert">{error}</p>}<button className="st-primary" type="submit">Save password</button></form></AuthFrame>;
}
function Overview({state,navigate}:{state:State;navigate:(tab:Tab)=>void}){
 const approved=state.products.filter(item=>item.status==="approved").length;
 const active=state.staff.filter(item=>item.status==="active").length;
 const pending=(state.invites||[]).filter(i=>i.status==="sent"||i.status==="sending").length;
 const isAdmin=state.viewer?.roleId==="super";
 const p=state.viewer?.permissions||[], can=(...permissions:Permission[])=>permissions.some(x=>p.includes(x));
 const service=state.portalSummary,report=state.report;
 const test=(id:string)=>id.startsWith("bs-test-v1-");
 const realBranches=state.branches.filter(b=>!test(b.id)),realStaff=state.staff.filter(s=>!test(s.id)),realProducts=state.products.filter(p=>!test(p.id));
 const loanAccess=can("lending.originate","lending.branch_review","lending.head_office");
 return <><header className="bs-dashboard-header"><div><p>{new Intl.DateTimeFormat("en-GH",{weekday:"long",day:"numeric",month:"long",timeZone:"Africa/Accra"}).format(new Date())}</p><h2>Welcome, {state.viewer?.name.split(" ")[0]}</h2><small>{report?.scope||state.organization.legalName}</small></div><div className="bs-dashboard-mark" aria-hidden="true"><img src="/logo-official.svg" alt=""/></div></header>
  <div className="bs-dashboard-actions">
   {state.viewer&&canOriginate(state.viewer.roleId,state.viewer.permissions)&&<a className="bs-dashboard-primary" href="/operations?new=1"><Plus size={20}/><span>Create loan</span><ChevronRight size={16}/></a>}{can("customers.write")&&<a href="/workspace/customers?new=1"><Plus size={20}/><span>Register customer</span><ChevronRight size={16}/></a>}
   {can("lending.originate","lending.branch_review","lending.head_office")&&<a href="/operations"><FileText size={20}/><span>Loan files</span><ChevronRight size={16}/></a>}
   {can("customers.support","customers.write","lending.originate","lending.branch_review","lending.head_office")&&<button onClick={()=>navigate("customer-services")}><Users size={20}/><span>Customer services</span><ChevronRight size={16}/></button>}
   {can("lending.collect","finance.read","finance.review")&&<button onClick={()=>navigate("payments")}><Wallet size={20}/><span>Record payments</span><ChevronRight size={16}/></button>}{can("lending.disburse","lending.collect","finance.read","reports.branch","reports.all")&&<button onClick={()=>navigate("loan-accounts")}><Wallet size={20}/><span>Loan accounts</span><ChevronRight size={16}/></button>}
   {isAdmin&&<button onClick={()=>navigate("launch-readiness")}><ShieldCheck size={20}/><span>Launch readiness</span><ChevronRight size={16}/></button>}{isAdmin&&<button onClick={()=>navigate("sms")}><Send size={20}/><span>SMS centre</span><ChevronRight size={16}/></button>}
  </div>
  <div className="bs-stat-grid">{[...(can("customers.read","customers.write")?[{label:"Active customers",tone:"blue",value:state.customers?.filter(c=>c.active).length||0,Icon:Users}]:[]),...(report?[{label:"Loan files",tone:"teal",value:report.count,Icon:FileText},{label:"Awaiting review",tone:"gold",value:report.waiting,Icon:ClipboardCheck}]:[]),{label:"Approved products",tone:"blue",value:approved,Icon:Wallet},...(isAdmin?[{label:"Active staff",tone:"plum",value:active,Icon:Users},{label:"Pending invitations",tone:"gold",value:pending,Icon:MailCheck}]:[])].map(({label,value,Icon,tone})=><article className="bs-stat" data-tone={tone} key={label}><span><Icon size={21}/></span><p>{label}</p><strong>{value}</strong></article>)}</div>
  <div className="bs-overview-inbox-grid">{service&&can("customers.write","customers.support")&&<section className="st-work bs-work-card bs-inbox-overview"><div className="bs-section-head"><h2>Website enquiries</h2><a className="bs-secondary" href="/settings?tab=support">Open inbox <ChevronRight size={16}/></a></div><div className="bs-inbox-amount"><span><MailCheck size={27}/></span><div><strong>{service.publicEnquiries||0}</strong><small>Open messages from the website</small></div></div></section>}
  {service&&can("customers.write","customers.support","lending.originate","lending.branch_review","lending.head_office")&&<section className="st-work bs-work-card bs-queue-overview"><div className="bs-section-head"><h2>Customer work queue</h2><button className="bs-secondary" onClick={()=>navigate("customer-services")}>Open queue <ChevronRight size={16}/></button></div><div className="bs-task-list">{[{label:"Loan requests",value:service.requests,Icon:FileText},{label:"Verification cases",value:service.verification,Icon:ShieldCheck},{label:"Unread messages",value:service.unread,Icon:MailCheck}].map(({label,value,Icon})=><button key={label} onClick={()=>navigate("customer-services")}><Icon size={20}/><span>{label}</span><strong>{value}</strong><ChevronRight size={16}/></button>)}</div></section>}</div>
 <Portfolio report={state.report} compact loanAccess={loanAccess}/>
  {isAdmin&&<article className="st-work bs-work-card"><h2>Institution readiness</h2><div className="bs-action-list">
 {([{ready:realBranches.some(b=>b.active),label:"Active branch",tab:"branches"},{ready:state.businessPolicies.some(p=>p.status==="approved"),label:"Approved business policy",tab:"business-policy"},{ready:realProducts.some(p=>p.status==="approved"&&p.pricingVerified),label:"Approved loan product",tab:"products"},{ready:realStaff.filter(s=>s.status==="active"&&!s.mustChangePassword).length>1,label:"Independent staff accounts",tab:"staff"},{ready:state.smsEnabled,label:"Approved SMS sender",tab:"sms"},{ready:!!state.customerOnboardingEnabled,label:"Customer registration",tab:"customer-access"},{ready:!!state.portalSummary?.enabled,label:"Customer portal",tab:"customer-access"}] as {ready:boolean;label:string;tab:Tab}[]).map(item=><button key={item.label} onClick={()=>navigate(item.tab)}><span>{item.label}</span><b className={"bs-status "+(item.ready?"active":"pending")}>{item.ready?"Ready":"Action required"}</b><ChevronRight size={16}/></button>)}
 </div></article>}
 <section className="bs-overview-grid"><article className="st-work bs-work-card"><h2>Quick actions</h2><div className="bs-action-list">{isAdmin&&<><button onClick={()=>navigate("staff")}><Users size={21}/><span>Invite staff</span><ChevronRight size={18}/></button><button onClick={()=>navigate("branches")}><Building2 size={21}/><span>Manage branches</span><ChevronRight size={18}/></button><button onClick={()=>navigate("products")}><Wallet size={21}/><span>Loan products</span><ChevronRight size={18}/></button></>}{loanAccess?<a href="/operations"><FileText size={21}/><span>Applications register</span><ChevronRight size={18}/></a>:can("lending.disburse","lending.collect","finance.read","reports.branch","reports.all")?<a href="/settings?tab=loan-accounts"><Wallet size={21}/><span>Loan accounts</span><ChevronRight size={18}/></a>:<a href="/settings?tab=account"><LockKeyhole size={21}/><span>My account</span><ChevronRight size={18}/></a>}</div></article>
  <article className="st-work bs-work-card"><h2>Service status</h2><div className="bs-status-row"><span>Staff SMS</span><b className={state.smsEnabled?"bs-status active":"bs-status"}>{state.smsEnabled?"Sender confirmed":state.smsConfigured?"Approval pending":"Unavailable"}</b></div><div className="bs-status-row"><span>Multi-factor authentication</span><b className="bs-status">Not active</b></div><div className="bs-status-row"><span>External loan records</span><b className={state.loanRecordingEnabled?"bs-status active":"bs-status"}>{state.loanRecordingEnabled?"Enabled":"Disabled"}</b></div><div className="bs-status-row"><span>Staff password sign-in</span><b className="bs-status active">Active</b></div></article></section>
 </>;
}
function OrganizationForm({state,onSaved,onError}:{state:State;onSaved:(m:string)=>Promise<void>;onError:(m:string)=>void}){
  const [form,setForm]=useState(state.organization);
  return <form onSubmit={async event=>{event.preventDefault();try{await call("organization",form);await onSaved("Company profile saved.");}catch(e){onError(e instanceof Error?e.message:"Save failed");}}}><h2>Company profile</h2><div className="st-fields">
    <label><span>Registered name</span><input value={form.legalName} onChange={e=>setForm({...form,legalName:e.target.value})}/></label>
    <label><span>Registration number</span><input value={form.registrationNumber} onChange={e=>setForm({...form,registrationNumber:e.target.value})}/></label>
    <label><span>City</span><input value={form.city} onChange={e=>setForm({...form,city:e.target.value})}/></label>
    <label><span>Business phone</span><input type="tel" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></label>
    <label><span>Business email</span><input type="email" value={form.publicEmail||""} onChange={e=>setForm({...form,publicEmail:e.target.value})}/></label>
    <label><span>Address</span><input value={form.address} onChange={e=>setForm({...form,address:e.target.value})}/></label>
  </div><h2>Customer support channels</h2><div className="st-fields">
    <label><span>Support telephone</span><input type="tel" value={form.supportPhone||""} onChange={e=>setForm({...form,supportPhone:e.target.value})}/></label>
    <label><span>Support email</span><input type="email" value={form.supportEmail||""} onChange={e=>setForm({...form,supportEmail:e.target.value})}/></label>
    <label><span>WhatsApp number</span><input type="tel" value={form.whatsapp||""} onChange={e=>setForm({...form,whatsapp:e.target.value})}/></label>
    <label><span>Support opening hours</span><input maxLength={120} value={form.supportHours||""} onChange={e=>setForm({...form,supportHours:e.target.value})} placeholder="e.g. Mon–Fri, 8am–5pm"/></label>
    </div><label className="st-toggle"><span><b>Publish company contact details</b><small>Show business and support contacts on the public website. Unpublished contact information stays private.</small></span><input type="checkbox" checked={!!form.publishContact} onChange={e=>setForm({...form,publishContact:e.target.checked})}/></label><button className="st-primary" type="submit">Save company profile</button></form>;
}
function BranchForm({state,onSaved,onError}:{state:State;onSaved:(m:string)=>Promise<void>;onError:(m:string)=>void}){
  const [code,setCode]=useState("");const [name,setName]=useState("");
  return <div><h2>Branches</h2><div className="st-branches">{state.branches.map(branch=><div key={branch.id}><span><Building2 size={20}/></span><div><b>{branch.name}</b><small>{branch.code}</small></div><button className="st-primary" type="button" disabled={branch.id.startsWith("bs-test-v1-")} onClick={async()=>{try{await call("branches/active",{id:branch.id,active:!branch.active});await onSaved(branch.active?"Branch closed.":"Branch reopened.");}catch(e){onError(e instanceof Error?e.message:"Update failed");}}}>{branch.active?"Close":"Reopen"}</button></div>)}</div>
    <form className="st-fields" onSubmit={async event=>{event.preventDefault();try{await call("branches",{code,name});setCode("");setName("");await onSaved("Branch added.");}catch(e){onError(e instanceof Error?e.message:"Could not add branch");}}}>
      <label><span>Code</span><input value={code} onChange={e=>setCode(e.target.value)} placeholder="KSI-HO"/></label>
      <label><span>Name</span><input value={name} onChange={e=>setName(e.target.value)}/></label>
      <button className="st-primary" type="submit"><Plus size={16}/> Add branch</button>
    </form></div>;
}
const policyGroups:{title:string;fields:{key:keyof BusinessLimits;label:string;unit:"money"|"bps"|"rate"|"integer"}[]}[]=[
 {title:"Loan limits",fields:[{key:"minPrincipalPesewas",label:"Minimum loan (GHS)",unit:"money"},{key:"maxPrincipalPesewas",label:"Maximum loan (GHS)",unit:"money"},{key:"minTermMonths",label:"Minimum term (months)",unit:"integer"},{key:"maxTermMonths",label:"Maximum term (months)",unit:"integer"},{key:"maxBranchApprovalPesewas",label:"Branch approval ceiling (GHS)",unit:"money"},{key:"maxInstallmentToIncomeBps",label:"Maximum monthly repayment / income (%)",unit:"bps"},{key:"minGuarantors",label:"Minimum guarantors",unit:"integer"},{key:"maxGuarantors",label:"Maximum guarantors",unit:"integer"}]},
 {title:"Pricing ceilings",fields:[{key:"maxAnnualRatePercent",label:"Annual interest (%)",unit:"rate"},{key:"maxTermRatePercent",label:"Whole-term interest (%)",unit:"rate"},{key:"maxProcessingFeePesewas",label:"Fixed processing fee (GHS)",unit:"money"},{key:"maxProcessingFeeBps",label:"Percentage processing fee (%)",unit:"bps"},{key:"maxCollateralPesewas",label:"Fixed collateral (GHS)",unit:"money"},{key:"maxCollateralBps",label:"Percentage collateral (%)",unit:"bps"}]},
 {title:"Late payments",fields:[{key:"maxLateAnnualRatePercent",label:"Annual late charge (%)",unit:"rate"},{key:"minGraceDays",label:"Minimum grace days",unit:"integer"},{key:"maxGraceDays",label:"Maximum grace days",unit:"integer"}]}
];
function policyFields(policy?:BusinessLimits):Record<string,string>{
 return Object.fromEntries(policyGroups.flatMap(g=>g.fields).map(f=>[f.key,policy?String(f.unit==="money"||f.unit==="bps"?Number(policy[f.key])/100:policy[f.key]):""]));
}
function BusinessPolicyForm({state,canPropose,canApprove,onSaved,onError}:{state:State;canPropose:boolean;canApprove:boolean;onSaved:(m:string)=>Promise<void>;onError:(m:string)=>void}){
 const policies=state.businessPolicies||[],active=policies.find(p=>p.status==="approved"),pending=policies.find(p=>p.status==="pending");
 const [values,setValues]=useState<Record<string,string>>(()=>policyFields(active)),[busy,setBusy]=useState(false);
 const fields=policyGroups.flatMap(g=>g.fields);
 async function propose(event:FormEvent){event.preventDefault();setBusy(true);try{
  const limits=Object.fromEntries(fields.map(f=>{const value=values[f.key]?.trim();if(!value)throw Error("Enter every policy value, including zero where intended.");
    if(f.unit==="rate")return [f.key,value];
    if(f.unit==="money"||f.unit==="bps"){if(!/^\\d+(\\.\\d{1,2})?$/.test(value))throw Error("Enter no more than two decimal places.");const [whole,frac=""]=value.split(".");return [f.key,Number(whole)*100+Number(frac.padEnd(2,"0"))];}const n=Number(value);if(!Number.isInteger(n))throw Error("Enter whole numbers for counts and days.");return [f.key,n];}));
  await call("business-policy/propose",{limits});await onSaved("Policy submitted for independent approval.");
 }catch(e){onError(e instanceof Error?e.message:"Could not submit policy");}finally{setBusy(false);}}
 async function decide(approve:boolean){if(!pending)return;setBusy(true);try{await call("business-policy/decide",{id:pending.id,approve});await onSaved(approve?"Institution policy approved. New loan files must comply.":"Policy proposal declined.");}catch(e){onError(e instanceof Error?e.message:"Policy decision failed");}finally{setBusy(false);}}
 function summary(policy:BusinessPolicy){const values=policyFields(policy);return <div className="st-readiness">{fields.map(f=><div key={f.key}><strong>{f.label}</strong><span>{values[f.key]}</span></div>)}</div>;}
 return <div><h2>Institution-wide lending policy</h2><p className="bs-help">Applies to every branch and new loan file. Existing submitted contracts keep their original policy. Products outside new limits must be revised.</p>
 {active?<details className="bs-record" open={!pending}><summary>Active policy · Version {active.version}</summary>{summary(active)}</details>:<p className="st-safe">No approved policy. New product pricing and loan submissions are blocked until approval.</p>}
 {pending&&<section className="bs-record"><h3>Pending policy · Version {pending.version}</h3>{summary(pending)}{canApprove&&pending.proposedBy!==state.viewer?.id?<div className="bs-record-actions"><button className="st-primary" disabled={busy} onClick={()=>decide(true)}>Approve policy</button><button disabled={busy} onClick={()=>decide(false)}>Decline</button></div>:<p className="bs-help">Waiting for a different authorized officer.</p>}</section>}
 {canPropose&&!pending&&<form onSubmit={propose}><h3>{active?"Propose revised policy":"Set first business policy"}</h3>{policyGroups.map(g=><fieldset className="st-fields" key={g.title}><legend>{g.title}</legend>{g.fields.map(f=><label key={f.key}><span>{f.label}</span><input required type="number" min="0" step={f.unit==="integer"?"1":f.unit==="rate"?"0.0001":"0.01"} value={values[f.key]||""} onChange={e=>setValues({...values,[f.key]:e.target.value})}/></label>)}</fieldset>)}<button className="st-primary" disabled={busy} type="submit">Submit policy for approval</button></form>}
 {policies.some(p=>p.status==="retired"||p.status==="declined")&&<details><summary>Policy history</summary>{policies.filter(p=>p.status==="retired"||p.status==="declined").slice().reverse().map(p=><details key={p.id}><summary>Version {p.version} · {p.status}</summary>{summary(p)}</details>)}</details>}</div>
}
function ProductForm({state,canPropose,canApprove,onSaved,onError}:{state:State;canPropose:boolean;canApprove:boolean;onSaved:(m:string)=>Promise<void>;onError:(m:string)=>void}){
 const activePolicy=(state.businessPolicies||[]).find(p=>p.status==="approved");
 const [product,setProduct]=useState<Product>(()=>blankProduct("",activePolicy));const [sample,setSample]=useState({principal:"",term:"",income:""});const [step,setStep]=useState(0);const [preview,setPreview]=useState<PriceResult|null>(null);const [reviewId,setReviewId]=useState("");const [busy,setBusy]=useState(false);
 const set=<K extends keyof Product>(key:K,value:Product[K])=>{setProduct(current=>({...current,[key]:value}));setPreview(null);};
 useEffect(()=>{setPreview(null);},[product,sample]);
 const getPreview=async(p:Product,principal:number,term:number,income:number)=>{setBusy(true);setPreview(null);try{setPreview(await call("products/preview",{product:p,principalPesewas:principal,termMonths:term,incomePesewas:income}));}catch(e){onError(e instanceof Error?e.message:"Pricing unavailable");}finally{setBusy(false);}};
 return <div><h2>Loan products & interest rates</h2><p className="bs-help">Create separate products for 1 month, 2–3 months, 6 months or 12 months, with the exact term range, rate and weekly/monthly repayments you approve. Existing signed loans retain their terms.</p>{!activePolicy&&<p className="st-safe">Approve the institution business policy first. <a href="/settings?tab=business-policy">Open business policy</a>.</p>}{activePolicy&&<p className="bs-help">Institution policy v{activePolicy.version} applies. Enter the product’s own rates and fees within those limits.</p>}{canPropose&&activePolicy&&<form onSubmit={async event=>{event.preventDefault();if(step!==3||!preview)return;try{await call("products",{product});await onSaved("Draft saved. Submit it for independent approval.");setPreview(null);setStep(0);setProduct(blankProduct("",activePolicy));}catch(e){onError(e instanceof Error?e.message:"Could not save product");}}}>
 <div className="bs-wizard" aria-label="Product setup">{["Price","Approval","Servicing","Preview"].map((label,i)=><button key={label} type="button" aria-current={i===step?"step":undefined} onClick={()=>{setStep(i);setReviewId("");setPreview(null);}}>{label}</button>)}</div>
 {step===0&&<div className="st-fields">
         <label><span>Code</span><input value={product.code} onChange={e=>set("code",e.target.value.toUpperCase())}/></label>
        <label><span>Name</span><input value={product.name} onChange={e=>set("name",e.target.value)}/></label>
        <label><span>Interest method</span><select value={product.method} onChange={e=>set("method",e.target.value as Product["method"])}><option value="FLAT">Flat</option><option value="REDUCING">Reducing balance</option></select></label>
        <label><span>Frequency</span><select value={product.frequency} onChange={e=>set("frequency",e.target.value as Product["frequency"])}><option value="WEEKLY">Weekly</option><option value="MONTHLY">Monthly</option></select></label>
        <label><span>Default interest rate %</span><input value={product.annualRatePercent} onChange={e=>set("annualRatePercent",e.target.value)} inputMode="decimal"/></label>
        <label><span>Staff interest entry</span><select value={product.manualRateMinPercent===undefined?"fixed":"range"} onChange={e=>{setProduct(p=>({...p,manualRateMinPercent:e.target.value==="range"?p.annualRatePercent:undefined,manualRateMaxPercent:e.target.value==="range"?p.annualRatePercent:undefined}));setPreview(null);}}><option value="fixed">Fixed approved rate</option><option value="range">Allow entry within approved range</option></select></label>
 {product.manualRateMinPercent!==undefined&&<><label>Minimum staff interest %<input inputMode="decimal" value={product.manualRateMinPercent} onChange={e=>set("manualRateMinPercent",e.target.value)}/></label><label>Maximum staff interest %<input inputMode="decimal" value={product.manualRateMaxPercent||""} onChange={e=>set("manualRateMaxPercent",e.target.value)}/></label></>}
 <label><span>Processing fee GHS</span><input value={(product.processingFeePesewas/100).toString()} onChange={e=>set("processingFeePesewas",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Processing fee %</span><input value={(product.processingFeeBps/100).toString()} onChange={e=>set("processingFeeBps",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Fee cap GHS, blank for none</span><input value={product.processingFeeCapPesewas==null?"":(product.processingFeeCapPesewas/100).toString()} onChange={e=>set("processingFeeCapPesewas",e.target.value.trim()?Math.round(Number(e.target.value)*100):null)} inputMode="decimal"/></label>
        <label><span>Collateral fixed GHS</span><input value={(product.collateralFixedPesewas/100).toString()} onChange={e=>set("collateralFixedPesewas",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Collateral %</span><input value={(product.collateralBps/100).toString()} onChange={e=>set("collateralBps",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Minimum months</span><input value={product.minTermMonths} onChange={e=>set("minTermMonths",Number(e.target.value))} inputMode="numeric"/></label>
        <label><span>Maximum months</span><input value={product.maxTermMonths} onChange={e=>set("maxTermMonths",Number(e.target.value))} inputMode="numeric"/></label>
        <label><span>Minimum principal GHS</span><input value={(product.minPrincipalPesewas/100).toString()} onChange={e=>set("minPrincipalPesewas",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Maximum principal GHS</span><input value={(product.maxPrincipalPesewas/100).toString()} onChange={e=>set("maxPrincipalPesewas",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
 <label><span>Rate applies to</span><select required value={product.rateBasis} onChange={e=>set("rateBasis",e.target.value as Product["rateBasis"])}><option value="ANNUAL">Per year</option><option value="FOR_THE_TERM" disabled={product.method==="REDUCING"}>Entire loan term</option></select></label>
 </div>}
 {step===1&&<div className="st-fields">        <label><span>Branch can approve up to GHS</span><input value={(product.branchApprovalLimitPesewas/100).toString()} onChange={e=>set("branchApprovalLimitPesewas",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Max instalment of income %</span><input value={(product.maxInstallmentToIncomeBps/100).toString()} onChange={e=>set("maxInstallmentToIncomeBps",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Minimum guarantors</span><input value={product.minGuarantors} onChange={e=>set("minGuarantors",Number(e.target.value))} inputMode="numeric"/></label></div>}
 {step===2&&<><p className="bs-help">For a release-ready product, use full contractual settlement, reject excess payments and leave top-ups and refinancing off. Partial repayments can be allowed.</p><div className="st-fields">        <label><span>Annual late interest %</span><input value={product.lateAnnualRatePercent} onChange={e=>set("lateAnnualRatePercent",e.target.value)} inputMode="decimal"/></label>
        <label><span>Late interest calculation</span><select value={product.lateInterestBasis||""} onChange={e=>set("lateInterestBasis",e.target.value==="OVERDUE_PRINCIPAL"?"OVERDUE_PRINCIPAL":undefined)}><option value="">Not configured / no late charge</option><option value="OVERDUE_PRINCIPAL">Simple daily interest on unpaid overdue principal</option></select></label><label><span>Grace days</span><input value={product.graceDays} onChange={e=>set("graceDays",Number(e.target.value))} inputMode="numeric"/></label>
        <label><span>Early settlement</span><select value={product.earlySettlement} onChange={e=>{const early=e.target.value as Product["earlySettlement"];setProduct(current=>({...current,earlySettlement:early,unearnedRebateBps:early==="CONTRACTUAL_REMAINING"?0:early==="REDUCING_ACCRUED"?10000:current.unearnedRebateBps}));}}><option value="REBATE_UNEARNED_INTEREST" disabled>Rebate unearned interest (not commissioned)</option><option value="REDUCING_ACCRUED" disabled>Charge accrued reducing interest (not commissioned)</option><option value="CONTRACTUAL_REMAINING">Charge the full remaining contract</option></select></label>
        <label><span>Unearned interest rebate %</span><input value={(product.unearnedRebateBps/100).toString()} onChange={e=>set("unearnedRebateBps",Math.round(Number(e.target.value||0)*100))} inputMode="decimal"/></label>
        <label><span>Overpayment</span><select value={product.surplus} onChange={e=>set("surplus",e.target.value as Product["surplus"])}><option value="REJECT">Reject</option><option value="HOLD_SUSPENSE" disabled>Hold as suspense (not commissioned)</option></select></label>
 <label><span>Partial repayments</span><select value={String(product.allowPartial)} onChange={e=>set("allowPartial",e.target.value==="true")}><option value="true">Allowed by policy</option><option value="false">Not allowed</option></select></label>
 <label><span>Top-up</span><select value={String(product.allowTopUp)} onChange={e=>set("allowTopUp",e.target.value==="true")}><option value="true" disabled>Not commissioned</option><option value="false">Not allowed</option></select></label>
 <label><span>Refinance</span><select value={String(product.allowRefinance)} onChange={e=>set("allowRefinance",e.target.value==="true")}><option value="true" disabled>Not commissioned</option><option value="false">Not allowed</option></select></label></div></>}
 {step===3&&<><div className="st-fields">        <label><span>Preview principal GHS</span><input value={sample.principal} onChange={e=>setSample({...sample,principal:e.target.value})}/></label>
        <label><span>Preview months</span><input value={sample.term} onChange={e=>setSample({...sample,term:e.target.value})}/></label>
        <label><span>Preview monthly income GHS (optional)</span><input value={sample.income} onChange={e=>setSample({...sample,income:e.target.value})}/></label></div><button type="button" className="st-primary" disabled={busy} onClick={()=>{setReviewId("");void getPreview(product,Math.round(Number(sample.principal)*100),Number(sample.term),Math.round(Number(sample.income)*100));}}>{busy?"Calculating…":"Calculate preview"}</button>{preview&&!reviewId&&<PriceSummary preview={preview}/>}<p className="bs-help">Late interest accrues on overdue unpaid principal only, after grace days; no interest on interest. Preview does not post money.</p></>}
 <div className="bs-wizard-actions">{step>0&&<button type="button" onClick={()=>setStep(step-1)}>Back</button>}{step<3?<button type="button" className="st-primary" onClick={()=>setStep(step+1)}>Next <ArrowRight size={16}/></button>:<button className="st-primary" type="submit" disabled={!preview||!!reviewId}>Save draft</button>}</div>
 </form>}
 <div className="bs-records">{state.products.map(item=><article key={item.id} className="bs-record"><div><h3>{item.name}</h3><p>{item.code} · v{item.version} · {item.annualRatePercent}% {item.rateBasis==="FOR_THE_TERM"?"for term":"per year"} · {item.minTermMonths}–{item.maxTermMonths} months · {item.frequency.toLowerCase()}</p>{item.manualRateMinPercent!==undefined&&<p>Staff rate range: {item.manualRateMinPercent}–{item.manualRateMaxPercent}%</p>}<span className="bs-status">{item.status==="approved"&&!productMatchesPolicy(item,activePolicy)?"Outside current policy":item.status==="approved"&&!item.pricingVerified?"Revalidation required":item.status==="approved"&&!servicingPolicyReady(item)?"Revise servicing terms":item.status}</span></div><div className="bs-record-actions">
 {canPropose&&<button type="button" onClick={()=>{setProduct({...item,riskPremiumBps:0,rateBasis:item.rateBasis||"ANNUAL"});setStep(0);setReviewId("");}}>Revise product</button>}
 {item.status==="draft"&&canPropose&&<button type="button" className="st-primary" onClick={async()=>{try{await call("products/submit",{id:item.id});await onSaved("Submitted for approval.");}catch(e){onError(e instanceof Error?e.message:"Submit failed");}}}>Submit</button>}
 {item.status==="pending"&&canApprove&&<><button type="button" disabled={busy} onClick={()=>{setReviewId(item.id);void getPreview(item,item.minPrincipalPesewas,item.minTermMonths,0);}}>Review pricing</button><button className="st-primary" type="button" disabled={reviewId!==item.id||!preview||busy||!productMatchesPolicy(item,activePolicy)} onClick={async()=>{setBusy(true);try{await call("products/decide",{id:item.id,approve:true});await onSaved("Product validated and approved.");setReviewId("");setPreview(null);}catch(e){onError(e instanceof Error?e.message:"Approval failed");}finally{setBusy(false);}}}>Approve</button><button type="button" onClick={async()=>{try{await call("products/decide",{id:item.id,approve:false});await onSaved("Returned to draft.");}catch(e){onError(e instanceof Error?e.message:"Request failed");}}}>Return</button></>}</div>
 {reviewId===item.id&&preview&&<PriceSummary preview={preview}/>}</article>)}{!state.products.length&&<p className="bs-help">No products yet. Create the first product and request independent approval.</p>}</div></div>;
}
function PriceSummary({preview}:{preview:PriceResult}){return <div><div className="st-readiness">{[["Cash customer receives",money(preview.netBeforeOldLoanPesewas)],["Total repayment",money(preview.repaymentPesewas)],["Interest",money(preview.interestPesewas)],["Processing fee",money(preview.processingFeePesewas)],["Collateral held",money(preview.collateralPesewas)],["Total interest and fees",money(preview.totalCostPesewas)],["Maximum instalment",money(preview.instalmentPesewas)],["Illustrative annualised financing cost",preview.effectiveRateBasis&&preview.effectiveAnnualRatePercent!==null?preview.effectiveAnnualRatePercent+"%":"Not available"]].map(([label,value])=><div key={label}><strong>{label}</strong><span>{value}</span></div>)}</div><p className="bs-help">Not a regulated APR. Refundable collateral is excluded from financing cost; return is subject to settlement. {preview.instalments} instalments. {preview.approvalChain.join(" → ")}</p>{!preview.eligible&&<p className="calc-error">{preview.reasons.join(" ")}</p>}</div>;}
const permissionGroups:{title:string;entries:[Permission,string][]}[]=[
 {title:"Institution administration",entries:[["organization.write","Manage company and business policy"],["branches.write","Manage branches"],["security.write","Manage security settings"],["roles.write","Create and edit roles"],["staff.write","Manage staff"],["scope.all","Access all branches"]]},
 {title:"Loan products & decisions",entries:[["products.propose","Propose loan products"],["products.approve","Approve products"],["lending.quote","Calculate loan quotes"],["lending.originate","Originate loan applications"],["lending.branch_review","Review branch applications"],["lending.head_office","Make Head Office decisions"]]},
 {title:"Customers",entries:[["customers.read","View customers"],["customers.write","Register and update customers"],["customers.support","Provide customer support"]]},
 {title:"Finance & oversight",entries:[["finance.read","View financial reports"],["finance.reconcile","Prepare accounts and journals"],["finance.review","Independently review journals"],["reports.branch","View branch reports"],["reports.all","View institution reports"],["audit.read","View audit history"]]},
 {title:"External loan transaction access",entries:[["lending.disburse","Release loans"],["lending.collect","Collect payments"],["lending.reverse","Reverse transactions"],["lending.write_off","Write off loans"]]}
];
function RoleForm({state,onSaved,onError}:{state:State;onSaved:(m:string)=>Promise<void>;onError:(m:string)=>void}){
 const [name,setName]=useState(""),[description,setDescription]=useState(""),[permissions,setPermissions]=useState<Permission[]>([]),[editing,setEditing]=useState<string|null>(null),[busy,setBusy]=useState(false),[expanded,setExpanded]=useState(false);
 const held=state.viewer?.permissions||[];const toggle=(p:Permission)=>setPermissions(x=>x.includes(p)?x.filter(y=>y!==p):[...x,p]);
 const conflict=permissions.includes("lending.originate")&&(permissions.includes("lending.branch_review")||permissions.includes("lending.head_office"));
 return <><div className="bs-section-head"><div><h2>Role catalogue</h2><p>Assign a role when inviting a staff member.</p></div><button className="st-primary" onClick={()=>{setExpanded(true);setEditing(null);setName("");setDescription("");setPermissions([]);}}><Plus size={17}/> New role</button></div><div className="bs-role-grid">{state.roles.map(r=><article className="bs-record" key={r.id}><div className="bs-section-head"><h3>{r.name}</h3><span className="bs-status">{r.system?"Built-in":"Custom"}</span></div><p>{r.description}</p><small>{r.permissions.length} permissions</small>{!r.system&&<button type="button" onClick={()=>{setEditing(r.id);setName(r.name);setDescription(r.description);setPermissions(r.permissions);setExpanded(true);}}>Edit permissions</button>}</article>)}</div>
 {expanded&&<form className="bs-invite-form" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await call(editing?"roles/update":"roles",editing?{id:editing,permissions}:{name,description,permissions});setExpanded(false);await onSaved(editing?"Role updated.":"Role created.");}catch(e){onError(e instanceof Error?e.message:"Save failed.");}finally{setBusy(false);}}}><h3>{editing?"Edit role permissions":"Create a custom role"}</h3>{!editing&&<div className="st-fields"><label>Role name<input required value={name} onChange={e=>setName(e.target.value)}/></label><label>Description<input required value={description} onChange={e=>setDescription(e.target.value)}/></label><label>Start from an existing role<select value="" onChange={e=>setPermissions((state.roles.find(r=>r.id===e.target.value)?.permissions||[]).filter(p=>held.includes(p)&&p!=="staff.grant_admin"))}><option value="">Choose a template (optional)</option>{state.roles.filter(r=>r.id!=="super").map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label></div>}
 {permissionGroups.map(group=><details className="bs-permission-group" key={group.title} open={group.entries.some(([p])=>permissions.includes(p))||undefined}><summary>{group.title} <small>{group.entries.filter(([p])=>permissions.includes(p)).length} selected</small></summary>{group.entries.filter(([p])=>held.includes(p)).map(([p,label])=><label key={p} className="st-toggle"><span>{label}</span><input type="checkbox" checked={permissions.includes(p)} onChange={()=>toggle(p)}/></label>)}</details>)}
 {conflict&&<p className="calc-error">Originators cannot also approve loan applications.</p>}<div className="bs-record-actions"><button className="st-primary" disabled={busy||conflict||permissions.length===0}>Save role</button><button type="button" onClick={()=>setExpanded(false)}>Cancel</button></div></form>}</>;
}
function StaffForm({state,onSaved,onError,onRemoved}:{state:State;canGrantAdmin:boolean;onSaved:(m:string)=>Promise<void>;onError:(m:string)=>void;onRemoved:(id:string)=>void}){
 const [form,setForm]=useState({name:"",phone:"",roleId:typeof window!=="undefined"&&new URLSearchParams(window.location.search).get("invite")==="shareholder"?"shareholder":"credit",branchId:"",currentPassword:"",sharePercentage:"",shareReference:""});
 const [search,setSearch]=useState("");const [busy,setBusy]=useState(false);const [revoking,setRevoking]=useState("");
 const [assignment,setAssignment]=useState<{id:string;roleId:string;branchId:string;currentPassword:string}|null>(null);
 const role=state.roles.find(r=>r.id===form.roleId);
 const needsBranch=role&&!role.permissions.includes("scope.all")&&role.id!=="super"&&role.id!=="shareholder";
 const roleName=(id:string)=>state.roles.find(r=>r.id===id)?.name||id;
 const matches=(name:string,phone:string)=>[name,phone].some(v=>v.toLowerCase().includes(search.toLowerCase()));
 const status=(v:string)=><span className={"bs-status "+(v==="active"||v==="accepted"?"active":v==="sent"||v==="sending"?"pending":"")}>{v==="sent"?"Awaiting activation":v==="sending"?"Sending — revoke if stuck":v}</span>;
 async function invite(e:FormEvent){e.preventDefault();setBusy(true);try{await call("staff/invite",{...form,branchId:needsBranch?form.branchId:null});setForm({...form,name:"",phone:"",currentPassword:"",sharePercentage:"",shareReference:""});await onSaved("Invitation sent. It expires in four hours.");}catch(e){onError(e instanceof Error?e.message:"Invitation failed");}finally{setBusy(false);}}
 return <div><div className="bs-section-head"><div><h2>Staff and administrators</h2><p>Invite staff and shareholders to complete their own profiles and verify their phones.</p></div><span className={"bs-status "+(state.smsEnabled?"active":"")}>{state.smsEnabled?"SMS ready":state.smsConfigured?"Sender approval pending":"SMS not connected"}</span></div>
 <form className="bs-invite-form" onSubmit={invite}><h3><Send size={18}/> New invitation</h3><div className="st-fields">
   <label><span>Reference name (optional)</span><input maxLength={80} placeholder="e.g. Eugene Appiah" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/><small className="bs-help">Used to personalize the invitation SMS.</small></label>
   <label><span>Mobile number</span><input required type="tel" inputMode="tel" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="05X XXX XXXX"/></label>
   <label><span>Role</span><select value={form.roleId} onChange={e=>setForm({...form,roleId:e.target.value,branchId:""})}>{state.roles.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
   {needsBranch&&<label><span>Branch</span><select required value={form.branchId} onChange={e=>setForm({...form,branchId:e.target.value})}><option value="">Choose branch</option>{state.branches.filter(b=>b.active&&!b.id.startsWith("bs-test-v1-")).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
   <label><span>Ownership percentage (%) {form.roleId==="shareholder"?"":"— optional"}</span><input type="number" min={form.roleId==="shareholder"?"0.01":"0"} max="100" step=".01" required={form.roleId==="shareholder"} value={form.sharePercentage} onChange={e=>setForm({...form,sharePercentage:e.target.value})} placeholder="e.g. 10"/></label>
   {Number(form.sharePercentage)>0&&<label><span>Ownership register reference</span><input required value={form.shareReference} onChange={e=>setForm({...form,shareReference:e.target.value})}/></label>}
   <label><span>Confirm your password</span><input required type="password" autoComplete="current-password" value={form.currentPassword} onChange={e=>setForm({...form,currentPassword:e.target.value})}/></label></div>
   <div className="bs-invite-preview"><div><strong><Send size={15}/> Invitation SMS preview</strong><small>{invitationSmsSegments(staffInvitationMessage(form.name,"0".repeat(64)))} estimated SMS segments</small></div><p>{staffInvitationIntro(form.name)}</p><span>{STAFF_ORIGIN}/staff/invitation#…</span><small>Only the recipient receives their unique activation link.</small></div>
   {form.roleId==="super"&&<p className="bs-help">This invitation grants full administrative access after activation.</p>}
   <button className="st-primary" type="submit" disabled={busy||!state.smsEnabled}>{busy?"Sending…":"Send invitation"}<ArrowRight size={17}/></button><span className="bs-help"> Valid for 4 hours. {!state.smsEnabled&&<a href="/settings?tab=sms">SMS settings</a>}</span>
 </form>
 <div className="bs-section-head"><h3>Staff directory</h3><label className="bs-search"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search staff"/></label></div>
 {assignment&&<form className="bs-invite-form" onSubmit={async e=>{e.preventDefault();setBusy(true);try{const r=state.roles.find(r=>r.id===assignment.roleId);await call("staff/assignment",{...assignment,branchId:r?.id==="shareholder"||r?.permissions.includes("scope.all")?null:assignment.branchId});setAssignment(null);await onSaved("Role and branch updated. Previous sessions signed out.");}catch(e){onError(e instanceof Error?e.message:"Update failed");}finally{setBusy(false);}}}><h3>Change role · {state.staff.find(s=>s.id===assignment.id)?.name}</h3><div className="st-fields"><label>Role<select value={assignment.roleId} onChange={e=>setAssignment({...assignment,roleId:e.target.value,branchId:""})}>{state.roles.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>{assignment.roleId!=="shareholder"&&!state.roles.find(r=>r.id===assignment.roleId)?.permissions.includes("scope.all")&&<label>Branch<select required value={assignment.branchId} onChange={e=>setAssignment({...assignment,branchId:e.target.value})}><option value="">Choose branch</option>{state.branches.filter(b=>b.active&&!b.id.startsWith("bs-test-v1-")).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}<label>Confirm password<input required type="password" autoComplete="current-password" value={assignment.currentPassword} onChange={e=>setAssignment({...assignment,currentPassword:e.target.value})}/></label></div><div className="bs-record-actions"><button type="submit" className="st-primary" disabled={busy}>Save assignment</button><button type="button" onClick={()=>setAssignment(null)}>Cancel</button></div></form>}
 <div className="st-table-wrap"><table><thead><tr><th>Name</th><th>Phone</th><th>Role</th><th>Status</th><th>Action</th></tr></thead><tbody>{state.staff.filter(p=>matches(p.name,p.phone)).map(person=><tr key={person.id}><td data-label="Name"><strong>{person.name}</strong>{person.shareholder&&<small>Shareholder</small>}{person.dateOfBirth&&<small>DOB: {person.dateOfBirth}</small>}{person.email&&<small>{person.email}</small>}</td><td data-label="Phone">{person.phone}</td><td data-label="Role">{roleName(person.roleId)}</td><td data-label="Status">{status(person.status)}</td><td data-label="Action">{person.id!==state.viewer?.id&&<><button type="button" onClick={()=>setAssignment({id:person.id,roleId:person.roleId,branchId:person.branchId||"",currentPassword:""})}>Change role</button><button className="bs-table-action" type="button" onClick={async()=>{try{await call("staff/status",{id:person.id,status:person.status==="active"?"suspended":"active"});await onSaved("Staff access updated.");}catch(e){onError(e instanceof Error?e.message:"Update failed");}}}>{person.status==="active"?"Block":"Restore"}</button></>}</td></tr>)}</tbody></table></div>
 <h3>Invitations</h3><div className="st-table-wrap"><table><thead><tr><th>Name</th><th>Role</th><th>Expiry</th><th>Status</th><th>Action</th></tr></thead><tbody>{(state.invites||[]).filter(i=>matches(i.name,i.phone)).map(i=><tr key={i.id}><td data-label="Name"><strong>{i.name}</strong><small>{i.phone}</small></td><td data-label="Role">{roleName(i.roleId)}</td><td data-label="Expiry">{new Date(i.expiresAt).toLocaleString("en-GH",{timeZone:"Africa/Accra",dateStyle:"medium",timeStyle:"short"})}</td><td data-label="Status">{status(i.status)}</td><td data-label="Action">{["sent","sending"].includes(i.status)&&<button className="bs-table-action" type="button" disabled={!!revoking} onClick={async()=>{setRevoking(i.id);try{await call("staff/invite/revoke",{id:i.id});onRemoved(i.id);await onSaved("Invitation revoked and removed.");}catch(e){onError(e instanceof Error?e.message:"Could not revoke");}finally{setRevoking("");}}}>{revoking===i.id?"Removing…":"Revoke & delete"}</button>}</td></tr>)}{!(state.invites||[]).length&&<tr><td data-label="Name" colSpan={5} className="bs-empty">No invitations yet</td></tr>}</tbody></table></div></div>;
}
function SecurityForm({state,onSaved,onError}:{state:State;onSaved:(m:string)=>Promise<void>;onError:(m:string)=>void}){
  const [form,setForm]=useState(state.security);
  return <form onSubmit={async event=>{event.preventDefault();try{await call("security",form);await onSaved("Security policy saved. Multi-factor authentication is not configured.");}catch(e){onError(e instanceof Error?e.message:"Save failed");}}}><h2>Security policy</h2><div className="st-fields">
    <label><span>Session minutes</span><input value={form.sessionMinutes} onChange={e=>setForm({...form,sessionMinutes:Number(e.target.value)})} inputMode="numeric"/></label>
    <label><span>Minimum password length</span><input value={form.passwordMinLength} onChange={e=>setForm({...form,passwordMinLength:Number(e.target.value)})} inputMode="numeric"/></label>
    <label><span>Attempts before lockout</span><input value={form.lockoutAttempts} onChange={e=>setForm({...form,lockoutAttempts:Number(e.target.value)})} inputMode="numeric"/></label>
    <label><span>Lockout minutes</span><input value={form.lockoutMinutes} onChange={e=>setForm({...form,lockoutMinutes:Number(e.target.value)})} inputMode="numeric"/></label>
    <label><span>Quiet hour starts</span><input value={form.quietHourStart} onChange={e=>setForm({...form,quietHourStart:Number(e.target.value)})} inputMode="numeric"/></label>
    <label><span>Quiet hour ends</span><input value={form.quietHourEnd} onChange={e=>setForm({...form,quietHourEnd:Number(e.target.value)})} inputMode="numeric"/></label>
  </div><p className="st-sub">Staff sign-in currently uses a phone number and password. MFA is not active.</p><button className="st-primary" type="submit">Save security policy</button></form>;
}
function AuditList({state}:{state:State}){
 const [search,setSearch]=useState(""),[category,setCategory]=useState("all");
 const names:Record<string,string>={"staff.admin_recovery":"Administrator account recovered","staff.password":"Password changed","control.setup":"Institution activated","report.export":"Report downloaded","sms.policy":"SMS policy changed","accounting.account":"Account created"};
 const human=(a:string)=>names[a]||a.replace(/[._]/g," ").replace(/^./,c=>c.toUpperCase());
 const rows=state.audit.filter(a=>(category==="all"||a.action.startsWith(category+"."))&&(human(a.action)+" "+a.detail+" "+a.actorId).toLowerCase().includes(search.toLowerCase()));
 return <><div className="bs-section-head"><div><h2>Audit history</h2><p>Latest 500 recorded actions</p></div><a className="bs-secondary" href="/settings?tab=exports&report=audit">Export audit report</a></div><div className="st-fields"><label>Search activity<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Action or detail"/></label><label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">All activity</option>{[...new Set(state.audit.map(a=>a.action.split(".")[0]))].map(x=><option key={x}>{x}</option>)}</select></label></div><div className="bs-activity">{rows.map((a,i)=><article className="bs-record" key={a.at+a.actorId+i}><span className="bs-activity-dot"/><div><h3>{human(a.action)}</h3><p>{a.detail}</p><small>{new Date(a.at).toLocaleString("en-GH",{timeZone:"Africa/Accra"})} · {state.staff.find(x=>x.id===a.actorId)?.name||"Recorded actor"}</small></div></article>)}</div>{!rows.length&&<p className="bs-empty">No matching activity.</p>}</>;
}

function MyAccount({state,onSaved}:{state:State;onSaved:()=>Promise<void>}){
 const [currentPassword,setCurrent]=useState(""),[password,setPassword]=useState(""),[confirm,setConfirm]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 return <><div className="bs-section-head"><div><h2>{state.viewer?.name}</h2><p>{state.roles.find(r=>r.id===state.viewer?.roleId)?.name||"Staff"}</p></div></div><form className="bs-invite-form" onSubmit={async e=>{e.preventDefault();setError("");if(password!==confirm){setError("Passwords must match.");return;}setBusy(true);try{await call("password",{currentPassword,password});setCurrent("");setPassword("");setConfirm("");await onSaved();}catch(e){setError(e instanceof Error?e.message:"Change failed.");}finally{setBusy(false);}}}><h3>Change password</h3><div className="st-fields"><label>Current password<input required type="password" autoComplete="current-password" value={currentPassword} onChange={e=>setCurrent(e.target.value)}/></label><label>New password<input required type="password" autoComplete="new-password" minLength={state.security.passwordMinLength} maxLength={200} value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm password<input required type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label></div>{error&&<p className="calc-error" role="alert">{error}</p>}<button className="st-primary" disabled={busy}>Change password</button></form></>;
}

