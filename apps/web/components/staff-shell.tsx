"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {useState,useEffect} from "react";
import {
 Activity,Archive,ArrowLeftRight,BadgeCheck,Bell,BookOpenCheck,BriefcaseBusiness,Building2,
 CalendarClock,ChartNoAxesCombined,ChevronDown,ChevronLeft,ChevronRight,ClipboardCheck,
 Coins,FileCheck2,FileSpreadsheet,FileText,Handshake,House,KeyRound,Landmark,LayoutDashboard,
 LockKeyhole,Menu,MessageSquareText,PanelLeftClose,PanelLeftOpen,Search,Settings2,
 ShieldCheck,Users,Wallet,X
} from "lucide-react";
import "./staff-shell.css";
type NavigationItem={label:string;href:string;icon:typeof House;tip?:string};
const groups:{name:string;items:NavigationItem[]}[]=[
 {name:"COMMAND",items:[
  {label:"Executive dashboard",href:"/staff/demo",icon:LayoutDashboard},
  {label:"Loan operations",href:"/operations",icon:ClipboardCheck},
  {label:"Approvals",href:"/workspace/approvals",icon:BadgeCheck},
  {label:"Customers & KYC",href:"/workspace/customers",icon:Users},
  {label:"Guarantors",href:"/workspace/guarantors",icon:Handshake}
 ]},
 {name:"CREDIT & FINANCE",items:[
  {label:"Loan applications",href:"/workspace/applications",icon:FileText},
  {label:"Loan accounts",href:"/workspace/loans",icon:Wallet},
  {label:"Disbursements",href:"/workspace/disbursements",icon:Coins},
  {label:"Repayments",href:"/workspace/collections",icon:ArrowLeftRight},
  {label:"Arrears & recovery",href:"/workspace/arrears",icon:CalendarClock},
  {label:"Collateral",href:"/workspace/collateral",icon:Landmark},
  {label:"Reconciliation",href:"/workspace/reconciliation",icon:ShieldCheck}
 ]},
 {name:"INTELLIGENCE",items:[
  {label:"Reporting center",href:"/exports",icon:FileSpreadsheet},
  {label:"Analytics",href:"/workspace/analytics",icon:ChartNoAxesCombined},
  {label:"Documents",href:"/workspace/documents",icon:FileCheck2},
  {label:"Audit & controls",href:"/workspace/audit",icon:BookOpenCheck}
 ]},
 {name:"ADMINISTRATION",items:[
  {label:"Staff & invitations",href:"/settings?tab=users",icon:Users},
  {label:"Branches & roles",href:"/settings?tab=branches",icon:Building2},
  {label:"SMS communications",href:"/settings?tab=sms",icon:MessageSquareText},
  {label:"Penalty policies",href:"/policies",icon:ShieldCheck},
  {label:"System settings",href:"/settings",icon:Settings2}
 ]}
];
const all=groups.flatMap(g=>g.items);
export default function StaffShell({children}:{children:React.ReactNode}){
 const path=usePathname()||"/";
 const isPublic=path==="/"||path==="/staff/login"||path.startsWith("/customer")||path==="/setup"||path==="/staff/activate";
 const [open,setOpen]=useState(false),[compact,setCompact]=useState(false),[filter,setFilter]=useState("");
 useEffect(()=>{setOpen(false);},[path]);
 if(isPublic)return <>{children}</>;
 const title=all.find(x=>x.href.split("?")[0]===path)?.label||"Financial command center";
 const selected=(item:NavigationItem)=>item.href.split("?")[0]===path;
 return <div className={"bs-layout "+(compact?"bs-compact":"")}>
  <div className={"bs-mobile-screen "+(open?"bs-mobile-show":"")} onClick={()=>setOpen(false)} aria-hidden="true"/>
  <aside className={"bs-side "+(open?"bs-side-open":"")} aria-label="Staff workspace navigation">
   <div className="bs-side-header"><Link href="/staff/demo" className="bs-logo"><img src="/logo-official.svg" alt="" style={{width:48,height:36,objectFit:"contain"}}/><span className="bs-logo-wordmark"><strong>BLUE SPARK</strong><small>SYNERGY GROUP</small></span></Link>
    <button className="bs-side-close" aria-label="Close navigation" onClick={()=>setOpen(false)}><X size={20}/></button>
    <button className="bs-side-collapse" aria-label={compact?"Expand sidebar":"Collapse sidebar"} onClick={()=>setCompact(x=>!x)}>{compact?<PanelLeftOpen size={18}/>:<PanelLeftClose size={18}/>}</button>
   </div>
   <div className="bs-workspace-chip"><span><Building2 size={18}/></span><div><strong>Blue Spark HQ</strong><small>Staff development workspace</small></div><ChevronDown size={15}/></div>
   <label className="bs-nav-search"><Search size={16}/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Find a page..." aria-label="Search navigation"/></label>
   <div className="bs-nav-scroll"><nav aria-label="Main menu">{groups.map(g=>{
    const shown=g.items.filter(i=>(i.label+" "+g.name).toLowerCase().includes(filter.toLowerCase()));
    return shown.length?<section className="bs-nav-group" key={g.name}><div className="bs-group-title">{g.name}</div>{shown.map(item=><Link key={item.label} href={item.href} title={compact?item.label:undefined} className={"bs-nav-item "+(selected(item)?"bs-nav-current":"")} aria-current={selected(item)?"page":undefined}><item.icon size={18}/><span>{item.label}</span>{selected(item)&&<span className="bs-current-dot"/>}</Link>)}</section>:null;
   })}</nav></div>
   <div className="bs-sidebar-bottom"><div className="bs-sidebar-shield"><LockKeyhole size={18}/></div><div><strong>Protected demo mode</strong><small>No live customer data</small></div><Link href="/staff/login" className="bs-login-link" title="View staff sign-in"><KeyRound size={18}/></Link></div>
  </aside>
  <div className="bs-frame">
   <header className="bs-top"><button className="bs-hamburger" aria-label="Open navigation" onClick={()=>setOpen(true)}><Menu size={23}/></button>
    <div className="bs-breadcrumb"><span>Blue Spark</span><ChevronRight size={15}/><strong>{title}</strong></div>
    <div className="bs-top-actions"><span className="bs-demo-label"><span/> DEMONSTRATION</span><Link href="/settings?tab=sms" aria-label="SMS settings"><MessageSquareText size={19}/></Link><Link href="/settings" aria-label="System settings"><Settings2 size={19}/></Link><span className="bs-avatar">BS</span></div>
   </header>
   <div className="bs-page">{children}</div>
  </div>
  <nav className="bs-mobile-tabs" aria-label="Mobile quick navigation">
   {[{href:"/staff/demo",label:"Home",icon:House},{href:"/workspace/customers",label:"Customers",icon:Users},{href:"/operations",label:"Loans",icon:ClipboardCheck},{href:"/exports",label:"Exports",icon:FileSpreadsheet},{href:"/settings",label:"Settings",icon:Settings2}].map(i=><Link key={i.href} href={i.href} className={path===i.href?"bs-tab-active":""}><i.icon size={20}/><span>{i.label}</span></Link>)}
  </nav>
 </div>;
}
