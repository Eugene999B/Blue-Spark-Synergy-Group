"use client";
import {useState} from "react";
import Link from "next/link";
import {Activity,ArrowRight,Bell,BookOpenCheck,Building2,Check,ChevronRight,ClipboardCheck,
 Cloud,Download,FileLock2,FileSpreadsheet,FileText,KeyRound,Landmark,LockKeyhole,Mail,
 MessageCircle,MessageSquareText,Palette,Plus,RefreshCcw,Save,Search,Settings2,Shield,
 ShieldCheck,ShieldHalf,SlidersHorizontal,Smartphone,UserCog,UserPlus,Users,Wallet,X} from "lucide-react";
import "./settings.css";
type PageKey="overview"|"users"|"roles"|"branches"|"sms"|"organization"|"products"|"approvals"|"security"|"integrations"|"documents"|"exports"|"backups"|"branding"|"notifications";
const nav:{key:PageKey;title:string;description:string;icon:typeof Shield}[]=[
 {key:"overview",title:"Overview",description:"Configuration status and readiness",icon:Settings2},
 {key:"users",title:"Staff & invitations",description:"Create staff and activate access",icon:Users},
 {key:"roles",title:"Roles & permissions",description:"Branch and Head Office access",icon:ShieldCheck},
 {key:"branches",title:"Branches",description:"Offices and staff assignments",icon:Building2},
 {key:"sms",title:"SMS gateway",description:"Sender ID, templates and delivery",icon:MessageSquareText},
 {key:"organization",title:"Company profile",description:"Legal name, addresses and GHS",icon:Landmark},
 {key:"products",title:"Loan products",description:"Interest, fees, repayment cycles",icon:Wallet},
 {key:"approvals",title:"Approval workflow",description:"Thresholds and maker-checker",icon:ClipboardCheck},
 {key:"security",title:"Security policies",description:"MFA, sessions, password policies",icon:LockKeyhole},
 {key:"integrations",title:"API integrations",description:"Arkesel, MoMo and banking",icon:Cloud},
 {key:"documents",title:"Document templates",description:"Agreements, receipts and KYC",icon:FileText},
 {key:"exports",title:"Exports & privacy",description:"Data packages and download controls",icon:FileSpreadsheet},
 {key:"backups",title:"Backups & recovery",description:"Retention, restore and monitoring",icon:FileLock2},
 {key:"branding",title:"Brand identity",description:"Logo, theme and staff experience",icon:Palette},
 {key:"notifications",title:"Notifications",description:"Alerts, notices and quiet hours",icon:Bell}
];
type DemoStaff={id:number;name:string;role:string;branch:string;status:string;contact:string};
const starter:DemoStaff[]=[
 {id:1,name:"Demo Head Office",role:"Super Administrator",branch:"All branches",status:"Setup pending",contact:"No account created"},
 {id:2,name:"Demo Branch Manager",role:"Branch Manager",branch:"Kumasi Central",status:"Sample only",contact:"No account created"},
 {id:3,name:"Demo Loan Officer",role:"Loan Officer",branch:"Adum",status:"Sample only",contact:"No account created"}
];
const roleRows=[
 ["Super Administrator","Full platform configuration","All branches","MFA + step-up"],
 ["Head Office Approver","Final loan decisions","Authorized branches","Independent approval"],
 ["Branch Manager","Branch review and staff oversight","Assigned branch","No self-approval"],
 ["Loan Officer","Customers and loan applications","Assigned branch","No disbursement"],
 ["Cashier","Receipts and disbursement operations","Assigned branch","Approved loans only"],
 ["Treasury","Reconciliation, cheque clearance","Assigned branches","Two-person reversals"],
 ["Auditor","Read-only approved evidence","Authorized scope","All exports logged"]
];
const branches=["Kumasi Central","Adum","Tafo","Sunyani"];
const services=[["SMS Provider","Arkesel","Not connected","SMS_ENABLED=false"],["PostgreSQL","Railway","Provisioned","Customer tables inactive"],["File storage","Cloudflare R2","Not connected","Private document policy required"],["Payment gateway","MoMo / bank API","Not connected","DISBURSEMENTS_ENABLED=false"],["Identity provider","Staff OIDC","Not connected","MFA required"],["Email sender","Transactional email","Not connected","Invitation delivery disabled"]];
const messages=[["STAFF_INVITATION","Activate your Blue Spark staff account","Invitation"],["PAYMENT_RECEIPT","Payment received and receipted","Customer"],["PAYMENT_DUE","Upcoming payment reminder","Customer"],["OVERDUE","Overdue instalment notice","Customer"],["LOAN_APPROVED","Application approval notice","Customer"],["CUSTOMER_LOGIN_OTP","Customer login verification code","Security"]];
export default function SettingsCenter({initialTab}:{initialTab:string}){
 const [tab,setTab]=useState<PageKey>(nav.some(x=>x.key===initialTab)?initialTab as PageKey:"overview");
 const [staff,setStaff]=useState(starter),[showInvite,setShowInvite]=useState(false),[newName,setNewName]=useState("Demo New Officer"),[newRole,setNewRole]=useState("Loan Officer"),[newBranch,setNewBranch]=useState("Kumasi Central");
 const [feedback,setFeedback]=useState(""),[search,setSearch]=useState("");
 const [prefs,setPrefs]=useState({mfa:true,stepup:true,session:true,download:true,quiet:true,sms:false,customerPortal:false});
 const current=nav.find(x=>x.key===tab)!;
 function choose(key:PageKey){setTab(key);setFeedback("");window.history.replaceState(null,"","/settings?tab="+key);}
 function simulateInvite(){
  if(newName.trim().length<3||newName.trim().length>90){setFeedback("Use a fictional demonstration name of 3–90 characters.");return;}
  setStaff(p=>[...p,{id:Date.now(),name:newName.trim(),role:newRole,branch:newBranch,status:"Demo draft · not sent",contact:"No SMS or email sent"}]);
  setShowInvite(false);setFeedback("A fictional invitation draft was added for interface testing. No staff account or message was created.");
 }
 const toggle=(key:keyof typeof prefs)=>setPrefs(v=>({...v,[key]:!v[key]}));
 const shown=staff.filter(x=>(x.name+" "+x.role+" "+x.branch).toLowerCase().includes(search.toLowerCase()));
 const Tile=({title,desc,status}:{title:string;desc:string;status?:string})=><div className="st-tile"><span className="st-tile-icon"><ShieldCheck size={21}/></span><b>{title}</b><p>{desc}</p>{status&&<small>{status}</small>}</div>;
 return <main className="st-wrap">
 <header className="st-intro"><div><h1>System settings</h1></div><div className="st-intro-actions"><Link href="/setup"><KeyRound size={16}/> First administrator</Link><Link href="/staff/login"><LockKeyhole size={16}/> Staff sign-in</Link></div></header>
 <div className="st-safe"><ShieldCheck size={20}/><p>Demo settings. Changes are not saved.</p></div>
 <div className="st-grid"><nav className="st-menu" aria-label="Settings sections">{nav.map(({key,title,icon:Icon})=><button key={key} onClick={()=>choose(key)} className={tab===key?"st-menu-current":""}><Icon size={18}/><span>{title}</span><ChevronRight size={15}/></button>)}</nav>
 <section className="st-work"><div className="st-work-head"><span className="st-work-symbol"><current.icon size={24}/></span><div><h2>{current.title}</h2></div><span className="st-work-tag">DEVELOPMENT</span></div>
 {tab==="overview"&&<><div className="st-readiness"><div><strong>Identity & MFA</strong><span>Awaiting provider</span></div><div><strong>SMS gateway</strong><span>Not connected</span></div><div><strong>Database</strong><span>Provisioned · no live records</span></div><div><strong>Financial posting</strong><span>Disabled for safety</span></div></div><div className="st-tile-grid">{nav.filter(x=>x.key!=="overview").slice(0,12).map(x=><button className="st-link-tile" key={x.key} onClick={()=>choose(x.key)}><x.icon size={22}/><b>{x.title}</b><ArrowRight size={15}/></button>)}</div></>}
 {tab==="users"&&<><div className="st-row-head"><div><h3>Staff accounts & activation</h3></div><button className="st-primary" onClick={()=>setShowInvite(true)}><UserPlus size={17}/> Design invitation</button></div>
 <div className="st-inline-info"><LockKeyhole size={18}/> No staff accounts have been activated.</div>
 <label className="st-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find demonstration users..." aria-label="Search demo staff"/></label>
 <div className="st-table-wrap"><table><thead><tr><th>Staff member</th><th>Assigned role</th><th>Branch</th><th>Status</th></tr></thead><tbody>{shown.map(x=><tr key={x.id}><td><strong>{x.name}</strong><small>{x.contact}</small></td><td>{x.role}</td><td>{x.branch}</td><td><span className="st-pending">{x.status}</span></td></tr>)}</tbody></table></div>
 <div className="st-help-grid"><Tile title="Invite by SMS" desc="After authorized Arkesel setup, send one-time activation links without passwords in messages." status="NOT CONNECTED"/><Tile title="Invite by email" desc="Signed, expiring setup links and one-use activation tokens." status="NOT CONNECTED"/><Tile title="Mandatory credential setup" desc="Strong first password, MFA setup and permission provisioning." status="MANDATORY DESIGN"/></div></>}
 {tab==="roles"&&<><h3>Role permissions matrix</h3><div className="st-table-wrap"><table><thead><tr><th>Role</th><th>Capabilities</th><th>Scope</th><th>Safeguard</th></tr></thead><tbody>{roleRows.map(r=><tr key={r[0]}>{r.map((v,i)=><td key={i}>{v}</td>)}</tr>)}</tbody></table></div><div className="st-inline-info"><ShieldCheck size={17}/> Production permission decisions will be checked against the authenticated staff identity on the server, not a role dropdown.</div></>}
 {tab==="branches"&&<><h3>Branch and office directory</h3><div className="st-branches">{branches.map((b,i)=><div key={b}><span><Building2 size={20}/></span><div><b>{b}</b><small>DEMO-BR-{String(i+1).padStart(2,"0")}</small></div><strong>Sample</strong></div>)}</div><button className="st-disabled-action" onClick={()=>setFeedback("Adding actual branches is locked until administrator authentication and database migrations are complete.")}><Plus size={17}/> Add branch (requires admin sign-in)</button></>}
 {tab==="sms"&&<><div className="st-sms-hero"><span><MessageSquareText size={28}/></span><div><h3>SMS Communication Center</h3><p>SMS settings and templates.</p></div><span className="st-offline">OFFLINE</span></div>
 <div className="st-fields"><label><span>Preferred SMS provider</span><input value="Arkesel (planned)" readOnly/></label><label><span>SMS sender identification</span><input value="Awaiting approved sender ID" readOnly/></label><label><span>API credentials</span><input value="Not configured — never enter secrets on a public demo" readOnly/></label><label><span>Delivery callback URL</span><input value="Requires verified private webhook setup" readOnly/></label></div>
 <div className="st-inline-info"><LockKeyhole size={17}/> Do not enter real API keys.</div>
 <h3>Message template catalog</h3><div className="st-table-wrap"><table><thead><tr><th>Template</th><th>Purpose</th><th>Category</th><th>State</th></tr></thead><tbody>{messages.map(m=><tr key={m[0]}><td><strong>{m[0]}</strong></td><td>{m[1]}</td><td>{m[2]}</td><td><span className="st-pending">Not sending</span></td></tr>)}</tbody></table></div>
 <div className="st-section-actions"><Link href="/customer/login">Customer OTP screen <ArrowRight size={16}/></Link><Link href="/staff/activate">Staff activation screen <ArrowRight size={16}/></Link></div></>}
 {tab==="organization"&&<><h3>Organization identity</h3><div className="st-fields"><label><span>Registered company name</span><input value="Blue Spark Synergy Group" readOnly/></label><label><span>Operating country</span><input value="Ghana" readOnly/></label><label><span>Currency</span><input value="GHS · Ghana cedi" readOnly/></label><label><span>Operational timezone</span><input value="Africa/Accra" readOnly/></label><label><span>Official staff domain</span><input value="staff.[future-domain]" readOnly/></label><label><span>Customer portal domain</span><input value="[future-domain]" readOnly/></label></div><div className="st-inline-info"><InfoIcon/> Company details await confirmation.</div></>}
 {tab==="products"&&<><h3>Loan products & repayment policies</h3><div className="st-help-grid"><Tile title="Weekly instalments" desc="Four weekly instalments per contractual month; due seven days apart." status="SUPPORTED BY ENGINE"/><Tile title="Flat & reducing interest" desc="Precisely calculated using Kotlin BigDecimal and integer pesewas." status="QUOTATION ENGINE"/><Tile title="Collateral & renewals" desc="Cash collateral, old-loan deductions, refunds, and net cash released." status="POLICY REVIEW REQUIRED"/></div><div className="st-section-actions"><Link href="/quote">Open loan calculator <ArrowRight size={16}/></Link><Link href="/policies">Penalty configuration <ArrowRight size={16}/></Link></div></>}
 {tab==="approvals"&&<><h3>Multi-level authorization</h3><div className="st-approval-flow">{["Branch Officer submits","Branch Manager recommends","Head Office approves","Cashier releases after validation"].map((x,i)=><div key={x}><span>{i+1}</span><b>{x}</b></div>)}</div><Link className="st-primary" href="/operations">Explore simulated approval workflow <ArrowRight size={16}/></Link></>}
 {tab==="security"&&<><h3>Security baseline</h3><div className="st-toggle-list">{[
 ["mfa","Multi-factor authentication","Required for every staff session"],
 ["stepup","Step-up authorization","Required for approvals, reversals and whole-business exports"],
 ["session","Automatic session expiry","Inactivity timeout and device revocation"],
 ["download","Audit sensitive exports","Who, what, purpose, where and when"],
 ["quiet","Communication quiet hours","Do not send non-essential overnight SMS"]
 ].map(([key,label,desc])=><label key={key} className="st-toggle"><span><b>{label}</b><small>{desc}</small></span><input type="checkbox" checked={prefs[key as keyof typeof prefs]} onChange={()=>toggle(key as keyof typeof prefs)}/></label>)}</div><div className="st-inline-info"><LockKeyhole size={18}/> Live security settings are locked.</div></>}
 {tab==="integrations"&&<><h3>Integrations & service health</h3><div className="st-integration-list">{services.map(([name,provider,status,detail])=><div key={name}><span><Cloud size={19}/></span><div><b>{name}</b><small>{provider} · {detail}</small></div><strong className={status==="Provisioned"?"st-connected":""}>{status}</strong></div>)}</div></>}
 {tab==="documents"&&<><h3>Document studio</h3><div className="st-help-grid">{["Loan agreement","Repayment schedule","Cash receipt","Customer statement","Settlement letter","Collateral refund certificate","Guarantor form","KYC checklist","Audit report"].map(title=><Tile key={title} title={title} desc="Branded editable template, source data and authorization workflow." status="TEMPLATE PLANNED"/>)}</div><Link className="st-primary" href="/exports">Explore document exports <ArrowRight size={16}/></Link></>}
 {tab==="exports"&&<><h3>Export permissions and archive design</h3><div className="st-help-grid"><Tile title="Customers & guarantors" desc="Identity and KYC registers with approval-controlled sensitive data access."/><Tile title="Loan portfolio" desc="Applications, terms, approvals, repayment schedules, arrears and collections."/><Tile title="Finance & accounting" desc="Cashbook, reconciliations, collateral, receipts and settlement."/><Tile title="Internal audit" desc="Approvals, document histories, financial exceptions and access events."/><Tile title="Whole business" desc="Manifest-backed multi-format archives for authorized Head Office only."/></div><Link className="st-primary" href="/exports">Open simplified export center <ArrowRight size={16}/></Link></>}
 {tab==="backups"&&<><h3>Backup and disaster recovery</h3><div className="st-readiness"><div><strong>PostgreSQL</strong><span>Dedicated Railway service</span></div><div><strong>Scheduled backups</strong><span>Verify in Railway</span></div><div><strong>Recovery verification</strong><span>Restore drill not yet run</span></div><div><strong>Document backups</strong><span>Private storage not configured</span></div></div><div className="st-inline-info"><ShieldCheck size={17}/> An Excel or ZIP export is not a replacement for point-in-time database and document backups.</div></>}
 {tab==="branding"&&<><h3>Enterprise visual identity</h3><div className="st-brand-preview"><img src="/logo-official.svg" alt="Blue Spark Synergy Group" width={145}/></div><div className="st-colors">{["#0B1930","#145BB6","#2679F1","#26BDEB","#DCEBFF"].map(v=><div key={v} style={{background:v}} title={v}/>)}</div></>}
 {tab==="notifications"&&<><h3>Notification workflow</h3><div className="st-help-grid"><Tile title="Staff invitations" desc="Time-limited SMS or email activation links, verified MFA and expiry."/><Tile title="Repayment reminders" desc="Customer-approved due-date alerts with opt-out and quiet hours."/><Tile title="Approval queues" desc="Branch Manager and Head Office exception notifications."/><Tile title="Finance & audit" desc="Unreconciled payments, failed exports, large reversals and backup alerts."/><Tile title="Customer OTP" desc="One-use time-limited verification codes with throttling and abuse controls."/></div></>}
 {feedback&&<div className="st-feedback" role="status"><ShieldCheck size={16}/>{feedback}</div>}

 </section></div>
 {showInvite&&<div className="st-modal-overlay" role="presentation" onClick={()=>setShowInvite(false)}><section className="st-modal" role="dialog" aria-modal="true" aria-label="Demo staff invitation" onClick={e=>e.stopPropagation()}><header><div><span>DEMONSTRATION ONLY</span><h2>Prepare staff invitation</h2></div><button onClick={()=>setShowInvite(false)} aria-label="Close"><X size={21}/></button></header>
 <p>Demo only. No invitation is sent.</p>
 <div className="st-fields"><label><span>Fictional staff name</span><input value={newName} onChange={e=>setNewName(e.target.value)} maxLength={90}/></label><label><span>Role</span><select value={newRole} onChange={e=>setNewRole(e.target.value)}>{roleRows.map(r=><option key={r[0]}>{r[0]}</option>)}</select></label><label><span>Branch assignment</span><select value={newBranch} onChange={e=>setNewBranch(e.target.value)}>{branches.map(b=><option key={b}>{b}</option>)}<option>All branches</option></select></label></div>
 <button className="st-primary" onClick={simulateInvite}><UserPlus size={17}/> Add demo invitation</button></section></div>}
 </main>;
}
function InfoIcon(){return <ShieldCheck size={17}/>;}
