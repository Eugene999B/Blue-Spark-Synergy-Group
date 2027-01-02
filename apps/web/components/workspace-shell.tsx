"use client";
import {reportKinds,canBuildReport} from "../lib/control/export-model";
import ThemeToggle from "./theme-toggle";
import {useState,useEffect,useRef,type ReactNode} from "react";
import {LayoutDashboard,FileText,Users,ClipboardCheck,ChartNoAxesCombined,BookOpen,Download,MessageSquare,Settings,ShieldCheck,Building2,Wallet,LockKeyhole,X,LogOut,ChevronRight,SlidersHorizontal,FolderOpen,UserRoundCog,LayoutGrid,PanelLeft,PanelTop,Search,BriefcaseBusiness} from "lucide-react";
type Viewer={testDataPresent?:boolean;name:string;roleId:string;shareholder?:boolean;permissions:readonly string[]};
type Item={id:string;label:string;href:string;icon:typeof Settings;when:boolean};
export function WorkspaceShell({viewer,roleName,title,active,children,onLogout}:{viewer:Viewer;roleName?:string;title:string;active:string;children:ReactNode;onLogout:()=>void}){
 const [open,setOpen]=useState(false),[layout,setLayout]=useState<"deck"|"sidebar">("deck"),[selectedGroup,setSelectedGroup]=useState<string|null>(null),[query,setQuery]=useState("");
 const dialog=useRef<HTMLDialogElement>(null),search=useRef<HTMLInputElement>(null);
 useEffect(()=>{try{if(localStorage.getItem("bs-workspace-layout")==="sidebar")setLayout("sidebar");}catch{}},[]);
 useEffect(()=>{setSelectedGroup(null)},[active]);
 useEffect(()=>{if(open){if(!dialog.current?.open)dialog.current?.showModal();if(window.matchMedia("(min-width:901px)").matches)search.current?.focus();}else if(dialog.current?.open)dialog.current.close();},[open]);
 function switchLayout(){const next=layout==="deck"?"sidebar":"deck";setLayout(next);try{localStorage.setItem("bs-workspace-layout",next)}catch{}}
 function launchTools(){setQuery("");setOpen(true)}
 const can=(...p:string[])=>p.some(x=>viewer.permissions.includes(x));
 const finance=can("finance.read","reports.all","reports.branch"),loan=can("lending.originate","lending.branch_review","lending.head_office");
 const tab=(id:string)=>"/settings?tab="+id;
 const groups:{title:string;tone:string;items:Item[]}[]=[
  {title:"Workspace",tone:"blue",items:[{id:"overview",label:"Overview",href:"/settings",icon:LayoutDashboard,when:viewer.roleId!=="shareholder"},{id:"customers",label:"Customers",href:"/workspace/customers",icon:Users,when:can("customers.read","customers.write")},{id:"legacy-import",label:"Import existing loans",href:tab("legacy-import"),icon:FolderOpen,when:viewer.roleId==="super"},{id:"new-loan",label:"Create loan",href:"/operations?new=1",icon:FileText,when:can("lending.originate")&&(viewer.roleId==="super"||!can("lending.branch_review","lending.head_office"))},{id:"applications",label:"Loan applications",href:"/operations",icon:FileText,when:loan},{id:"approvals",label:"Approvals",href:"/workspace/approvals",icon:ClipboardCheck,when:can("lending.branch_review","lending.head_office")},{id:"support",label:"Website enquiries",href:tab("support"),icon:MessageSquare,when:can("customers.write","customers.support")},{id:"customer-services",label:"Customer services",href:tab("customer-services"),icon:MessageSquare,when:loan||can("customers.write","customers.support")}]},
  {title:"Ownership",tone:"teal",items:[{id:"shares",label:"Shares & ownership",href:tab("shares"),icon:ChartNoAxesCombined,when:viewer.roleId==="super"||viewer.shareholder===true||viewer.roleId==="shareholder"}]},
  {title:"Finance & records",tone:"teal",items:[{id:"finance",label:"Portfolio reports",href:tab("finance"),icon:ChartNoAxesCombined,when:finance},{id:"accounting",label:"Financial statements",href:tab("accounting"),icon:BookOpen,when:can("finance.read")},{id:"payments",label:"Record payments",href:tab("payments"),icon:Wallet,when:can("lending.collect","finance.read","finance.review")},{id:"loan-accounts",label:"Loan accounts",href:tab("loan-accounts"),icon:Wallet,when:loan||finance||can("lending.disburse","lending.collect")},{id:"journals",label:"Manual journals",href:tab("journals"),icon:ClipboardCheck,when:can("finance.read")},{id:"documents",label:"Loan documents",href:tab("documents"),icon:FolderOpen,when:loan},{id:"exports",label:"Exports",href:tab("exports"),icon:Download,when:reportKinds.some(k=>canBuildReport(k,viewer.permissions,viewer.roleId))},{id:"audit",label:"Audit history",href:tab("audit"),icon:ShieldCheck,when:can("scope.all")&&can("audit.read")}]},
  {title:"Administration",tone:"gold",items:[{id:"sms",label:"SMS centre",href:tab("sms"),icon:MessageSquare,when:viewer.roleId==="super"},{id:"staff",label:"Staff & admins",href:tab("staff"),icon:Users,when:can("staff.grant_admin")},{id:"roles",label:"Roles & permissions",href:tab("roles"),icon:UserRoundCog,when:can("roles.write")},{id:"settings",label:"Settings",href:tab("settings"),icon:Settings,when:can("organization.write","branches.write","products.propose","products.approve","security.write")},{id:"account",label:"My account",href:tab("account"),icon:LockKeyhole,when:true}]}
 ];
 const settings=["organization","branches","business-policy","products","security","settings","customer-access","terms","sms-alerts","launch-readiness"].includes(active);
 const links=groups.flatMap(g=>g.items).filter(x=>x.when);
 const primary=(viewer.roleId==="shareholder"?["shares","account"]:["overview","customers","applications",can("lending.collect","finance.review")?"payments":"finance"]).map(id=>links.find(x=>x.id===id)).filter((x):x is Item=>!!x).slice(0,4);
 const initials=viewer.name.split(" ").slice(0,2).map(x=>x[0]).join("").toUpperCase();
 const current=(id:string)=>active===id||id==="settings"&&settings;
 const visibleGroups=groups.filter(g=>g.items.some(x=>x.when));
 const currentGroup=visibleGroups.find(g=>g.items.some(x=>x.when&&current(x.id)))||visibleGroups[0];
 const selected=visibleGroups.find(g=>g.title===selectedGroup)||currentGroup;
 const pageItem=links.find(x=>current(x.id)),PageIcon=pageItem?.icon||Settings;
 const account=<a className="bs-account" href="/settings?tab=account" aria-label="My account"><span className="bs-avatar">{initials}</span><div>{viewer.name}<small>{roleName||"Staff"}</small></div></a>;
 const layoutButton=<button className="bs-layout-switch" onClick={switchLayout} title={layout==="deck"?"Switch to sidebar layout":"Switch to top navigation layout"} aria-label={layout==="deck"?"Switch to sidebar layout":"Switch to top navigation layout"}>{layout==="deck"?<PanelLeft size={19}/>:<PanelTop size={19}/>}<span>{layout==="deck"?"Sidebar":"Top navigation"}</span></button>;
 const renderedLinks=(g:typeof groups[number])=>g.items.filter(x=>x.when).map(({id,label,href,icon:Icon})=><a key={id} className={current(id)?"bs-nav-current":""} aria-current={current(id)?"page":undefined} href={href}><span className="bs-nav-symbol"><Icon size={18}/></span><span>{label}</span></a>);
 const matching=visibleGroups.map(g=>({...g,items:g.items.filter(x=>x.when&&(`${g.title} ${x.label}`).toLowerCase().includes(query.trim().toLowerCase()))})).filter(g=>g.items.length);
 return <main className="bs-workspace" data-module={active} data-workspace-layout={layout} data-module-tone={currentGroup.tone}>
   <div className="bs-mobile-head"><a className="bs-side-brand" href="/settings"><img src="/logo-official.svg" alt=""/><span>Blue Spark</span></a><button className="bs-icon-button" aria-label="Open navigation" aria-haspopup="dialog" aria-expanded={open} onClick={launchTools}><LayoutGrid/></button></div>
   <header className="bs-deck" aria-label="Staff workspace">
     <div className="bs-deck-top"><a className="bs-side-brand" href="/settings"><img src="/logo-official.svg" alt=""/><span>Blue Spark<small>SYNERGY GROUP</small></span></a><div className="bs-deck-groups" aria-label="Workspace sections">{visibleGroups.map(g=>{const Icon=g.tone==="blue"?BriefcaseBusiness:g.tone==="teal"?ChartNoAxesCombined:Settings;return <button key={g.title} data-tone={g.tone} aria-pressed={selected.title===g.title} onClick={()=>setSelectedGroup(g.title)}><Icon size={18}/>{g.title}</button>})}</div><div className="bs-deck-tools"><button className="bs-launch-button" aria-haspopup="dialog" aria-expanded={open} onClick={launchTools}><LayoutGrid size={19}/><span>All tools</span></button>{layoutButton}<ThemeToggle/>{account}</div></div>
     <nav className="bs-deck-links bs-nav-group" data-tone={selected.tone} aria-label={selected.title+" shortcuts"}>{renderedLinks(selected)}</nav>
   </header>
   <aside className="bs-side">
     <a className="bs-side-brand bs-desktop-brand" href="/settings"><img src="/logo-official.svg" alt=""/><span>Blue Spark<small>SYNERGY GROUP</small></span></a>
     <button className="bs-launch-button" aria-haspopup="dialog" aria-expanded={open} onClick={launchTools}><LayoutGrid size={19}/> All tools <ChevronRight size={16}/></button>
     <nav aria-label="Workspace navigation">{visibleGroups.map(g=><div className="bs-nav-group" data-tone={g.tone} key={g.title}><span className="bs-nav-label">{g.title}</span>{renderedLinks(g)}</div>)}</nav>
     <button className="bs-signout" onClick={onLogout}><LogOut size={19}/> Sign out</button>
   </aside>
   <div className="bs-work-main"><header className="bs-top"><div className="bs-title"><span className="bs-page-symbol" aria-hidden="true"><PageIcon size={24}/></span><div><small>{currentGroup.title}</small><h1>{title}</h1></div></div><div className="bs-header-tools bs-classic-tools">{layoutButton}<ThemeToggle/>{account}</div><button className="bs-deck-signout" onClick={onLogout}><LogOut size={17}/> <span>Sign out</span></button></header><div className="bs-content">{viewer.testDataPresent&&<div className="bs-test-notice" role="status"><ShieldCheck size={18}/><span>Pre-launch testing · Reports include fictional TEST records. No actual funds or messages were transferred.</span></div>}{children}</div></div>
   <nav className="bs-bottom" aria-label="Quick navigation">{primary.map(({id,label,href,icon:Icon})=><a href={href} key={id} aria-current={active===id?"page":undefined}><Icon size={21}/><span>{id==="applications"?"Loans":id==="finance"?"Reports":id==="payments"?"Payments":label}</span></a>)}<button onClick={launchTools} aria-haspopup="dialog" aria-expanded={open}><LayoutGrid size={21}/><span>All tools</span></button></nav>
   <dialog ref={dialog} className="bs-tools-dialog" aria-labelledby="bs-tools-title" onClose={()=>setOpen(false)} onClick={e=>{if(e.target===dialog.current)setOpen(false)}}>
    <div className="bs-tools-inner"><header className="bs-tools-header"><div><span className="bs-tools-mark"><LayoutGrid size={24}/></span><h2 id="bs-tools-title">Your workspace</h2></div><button aria-label="Close navigation" onClick={()=>setOpen(false)}><X size={21}/></button></header>
    <label className="bs-tools-search"><Search size={19}/><input ref={search} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a tool…" aria-label="Find a tool"/></label>
    <nav aria-label="All authorized tools">{matching.map(g=><div key={g.title} data-tone={g.tone} className="bs-tools-group bs-nav-group"><h3>{g.title}</h3><div>{renderedLinks(g)}</div></div>)}</nav>
    {!matching.length&&<p role="status">No tools match your search.</p>}
    <footer><button onClick={onLogout}><LogOut size={18}/> Sign out</button></footer></div>
   </dialog>
 </main>;
}
export function SettingsLinks({permissions}:{permissions:readonly string[]}){
 const items=[{id:"shares",title:"Shares & ownership",desc:"Ownership register, distributions and investor workspace",Icon:ChartNoAxesCombined,need:"staff.grant_admin"},{id:"launch-readiness",title:"Launch readiness",desc:"Check actual launch blockers, staff roles, controls and services",Icon:ShieldCheck,need:"staff.grant_admin"},{id:"sms-alerts",title:"SMS notifications",desc:"Automated alerts, recipients, schedules and history",Icon:MessageSquare,need:"staff.grant_admin"},{id:"sms",title:"SMS centre",desc:"Gateway approval, manual messages and templates",Icon:MessageSquare,need:"staff.grant_admin"},{id:"terms",title:"Terms & agreements",desc:"Versioned loan agreement template",Icon:FileText,need:"staff.grant_admin"},{id:"organization",title:"Company & support contacts",desc:"Business phone, email, WhatsApp and opening hours",Icon:Building2,need:"organization.write"},{id:"branches",title:"Branches",desc:"Branch directory and status",Icon:Building2,need:"branches.write"},{id:"business-policy",title:"Lending safeguards",desc:"Institution-wide approval and risk limits; loan terms are entered on each file",Icon:SlidersHorizontal,need:"organization.write"},{id:"security",title:"Security",desc:"Password and session controls",Icon:LockKeyhole,need:"security.write"},{id:"customer-access",title:"Customer access",desc:"Onboarding and verification",Icon:Users,need:"staff.grant_admin"}];
 return <div className="bs-link-grid">{items.filter(x=>permissions.includes(x.need)||(["business-policy","products"].includes(x.id)&&permissions.includes("products.approve"))).map(({id,title,desc,Icon})=><a key={id} className="bs-feature-link" href={"/settings?tab="+id}><span className="bs-feature-icon"><Icon size={21}/></span><div><strong>{title}</strong><small>{desc}</small></div><ChevronRight size={19}/></a>)}</div>;
}
export async function downloadControl(path:string,body:unknown,filename:string){
 const response=await fetch("/api/control/"+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
 if(!response.ok){const json=await response.json().catch(()=>null);throw new Error(json?.error||"Download failed.");}
 const url=URL.createObjectURL(await response.blob());const a=document.createElement("a");a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

