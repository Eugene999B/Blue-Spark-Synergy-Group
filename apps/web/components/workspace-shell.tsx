"use client";
import ThemeToggle from "./theme-toggle";
import {useState,type ReactNode} from "react";
import {LayoutDashboard,FileText,Users,ClipboardCheck,ChartNoAxesCombined,BookOpen,Download,MessageSquare,Settings,ShieldCheck,Building2,Wallet,LockKeyhole,Menu,X,LogOut,ChevronRight,SlidersHorizontal,FolderOpen,UserRoundCog} from "lucide-react";
type Viewer={testDataPresent?:boolean;name:string;roleId:string;permissions:readonly string[]};
type Item={id:string;label:string;href:string;icon:typeof Settings;when:boolean};
export function WorkspaceShell({viewer,roleName,title,active,children,onLogout}:{viewer:Viewer;roleName?:string;title:string;active:string;children:ReactNode;onLogout:()=>void}){
 const [open,setOpen]=useState(false);
 const can=(...p:string[])=>p.some(x=>viewer.permissions.includes(x));
 const finance=can("finance.read","reports.all","reports.branch"),loan=can("lending.originate","lending.branch_review","lending.head_office");
 const tab=(id:string)=>"/settings?tab="+id;
 const groups:{title:string;tone:string;items:Item[]}[]=[
  {title:"Workspace",tone:"blue",items:[{id:"overview",label:"Overview",href:"/settings",icon:LayoutDashboard,when:true},{id:"customers",label:"Customers",href:"/workspace/customers",icon:Users,when:can("customers.read","customers.write")},{id:"applications",label:"Loan applications",href:"/operations",icon:FileText,when:loan},{id:"approvals",label:"Approvals",href:"/workspace/approvals",icon:ClipboardCheck,when:can("lending.branch_review","lending.head_office")},{id:"support",label:"Website enquiries",href:tab("support"),icon:MessageSquare,when:can("customers.write","customers.support")},{id:"customer-services",label:"Customer services",href:tab("customer-services"),icon:MessageSquare,when:loan||can("customers.write","customers.support")}]},
  {title:"Finance & records",tone:"teal",items:[{id:"finance",label:"Portfolio reports",href:tab("finance"),icon:ChartNoAxesCombined,when:finance},{id:"accounting",label:"Financial statements",href:tab("accounting"),icon:BookOpen,when:can("finance.read")},{id:"loan-accounts",label:"Loan accounts",href:tab("loan-accounts"),icon:Wallet,when:loan||finance||can("lending.disburse","lending.collect")},{id:"journals",label:"Manual journals",href:tab("journals"),icon:ClipboardCheck,when:can("finance.read")},{id:"documents",label:"Loan documents",href:tab("documents"),icon:FolderOpen,when:loan},{id:"exports",label:"Exports",href:tab("exports"),icon:Download,when:finance||loan||can("staff.write","products.propose","products.approve","audit.read")},{id:"audit",label:"Audit history",href:tab("audit"),icon:ShieldCheck,when:can("scope.all")&&can("audit.read")}]},
  {title:"Administration",tone:"gold",items:[{id:"sms",label:"SMS centre",href:tab("sms"),icon:MessageSquare,when:viewer.roleId==="super"},{id:"staff",label:"Staff & admins",href:tab("staff"),icon:Users,when:can("staff.grant_admin")},{id:"roles",label:"Roles & permissions",href:tab("roles"),icon:UserRoundCog,when:can("roles.write")},{id:"settings",label:"Settings",href:tab("settings"),icon:Settings,when:can("organization.write","branches.write","products.propose","products.approve","security.write")},{id:"account",label:"My account",href:tab("account"),icon:LockKeyhole,when:true}]}
 ];
 const settings=["organization","branches","business-policy","products","security","settings","customer-access","terms"].includes(active);
 const links=groups.flatMap(g=>g.items).filter(x=>x.when);
 const primary=["overview","customers","applications","finance"].map(id=>links.find(x=>x.id===id)).filter((x):x is Item=>!!x).slice(0,4);
 const initials=viewer.name.split(" ").slice(0,2).map(x=>x[0]).join("").toUpperCase();
 return <main className="bs-workspace" data-module={active}>
   <div className="bs-mobile-head"><a className="bs-side-brand" href="/settings"><img src="/logo-official.svg" alt=""/><span>Blue Spark</span></a><button className="bs-icon-button" aria-label={open?"Close navigation":"Open navigation"} aria-expanded={open} onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button></div>
   {open&&<button className="bs-backdrop" aria-label="Close navigation" onClick={()=>setOpen(false)}/>}
   <aside className={"bs-side"+(open?" bs-side-open":"")}>
     <a className="bs-side-brand bs-desktop-brand" href="/settings"><img src="/logo-official.svg" alt=""/><span>Blue Spark<small>SYNERGY GROUP</small></span></a>
     <nav aria-label="Workspace navigation">{groups.map(g=>g.items.some(x=>x.when)&&<div className="bs-nav-group" data-tone={g.tone} key={g.title}><span className="bs-nav-label">{g.title}</span>{g.items.filter(x=>x.when).map(({id,label,href,icon:Icon})=><a key={id} className={active===id||id==="settings"&&settings?"bs-nav-current":""} aria-current={active===id||id==="settings"&&settings?"page":undefined} href={href}><span className="bs-nav-symbol"><Icon size={18}/></span><span>{label}</span></a>)}</div>)}</nav>
     <button className="bs-signout" onClick={onLogout}><LogOut size={19}/> Sign out</button>
   </aside>
   <div className="bs-work-main"><header className="bs-top"><div className="bs-title"><h1>{title}</h1></div><div className="bs-header-tools"><ThemeToggle/><a className="bs-account" href="/settings?tab=account" aria-label="My account"><span className="bs-avatar">{initials}</span><div>{viewer.name}<small>{roleName||"Staff"}</small></div></a></div></header><div className="bs-content">{viewer.testDataPresent&&<div className="bs-test-notice" role="status"><ShieldCheck size={18}/><span>Pre-launch testing · Reports include fictional TEST records. No actual funds or messages were transferred.</span></div>}{children}</div></div>
   <nav className="bs-bottom" aria-label="Quick navigation">{primary.map(({id,label,href,icon:Icon})=><a href={href} key={id} aria-current={active===id?"page":undefined}><Icon size={21}/><span>{id==="applications"?"Loans":id==="finance"?"Reports":label}</span></a>)}<button onClick={()=>setOpen(!open)} aria-expanded={open}><Menu size={21}/><span>Menu</span></button></nav>
 </main>;
}
export function SettingsLinks({permissions}:{permissions:readonly string[]}){
 const items=[{id:"terms",title:"Terms & agreements",desc:"Versioned loan agreement template",Icon:FileText,need:"staff.grant_admin"},{id:"organization",title:"Company & support contacts",desc:"Business phone, email, WhatsApp and opening hours",Icon:Building2,need:"organization.write"},{id:"branches",title:"Branches",desc:"Branch directory and status",Icon:Building2,need:"branches.write"},{id:"business-policy",title:"Business policy",desc:"Institution-wide rates and lending limits",Icon:SlidersHorizontal,need:"organization.write"},{id:"products",title:"Loan products",desc:"Pricing, repayment and approvals",Icon:Wallet,need:"products.propose"},{id:"security",title:"Security",desc:"Password and session controls",Icon:LockKeyhole,need:"security.write"},{id:"customer-access",title:"Customer access",desc:"Onboarding and verification",Icon:Users,need:"staff.grant_admin"}];
 return <div className="bs-link-grid">{items.filter(x=>permissions.includes(x.need)||(["business-policy","products"].includes(x.id)&&permissions.includes("products.approve"))).map(({id,title,desc,Icon})=><a key={id} className="bs-feature-link" href={"/settings?tab="+id}><span className="bs-feature-icon"><Icon size={21}/></span><div><strong>{title}</strong><small>{desc}</small></div><ChevronRight size={19}/></a>)}</div>;
}
export async function downloadControl(path:string,body:unknown,filename:string){
 const response=await fetch("/api/control/"+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
 if(!response.ok){const json=await response.json().catch(()=>null);throw new Error(json?.error||"Download failed.");}
 const url=URL.createObjectURL(await response.blob());const a=document.createElement("a");a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

