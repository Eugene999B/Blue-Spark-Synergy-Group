"use client";
import {useMemo,useState} from "react";
import {Activity,ArrowDownRight,ArrowLeft,ArrowRight,BarChart3,Building2,CalendarClock,
 Check,CheckCircle2,ChevronRight,CircleDollarSign,ClipboardCheck,ClipboardList,Clock3,
 Download,FileBadge,FileCheck2,FileText,HandCoins,History,Info,Landmark,Layers3,
 LockKeyhole,Menu,MoreHorizontal,Plus,RefreshCcw,Search,ShieldCheck,ShieldHalf,
 Sparkles,UserCheck,UserRoundCheck,Users,Wallet,X,AlertCircle} from "lucide-react";
import "./studio.css";
type State="DRAFT"|"SUBMITTED"|"BRANCH_RECOMMENDED"|"APPROVED"|"REJECTED"|"DISBURSED"|"CLOSED";
type Role="ORIGINATOR"|"BRANCH_MANAGER"|"HEAD_OFFICE"|"CASHIER"|"TREASURY";
type Row={id:string;name:string;business:string;branch:string;initial:string;principal:number;repayment:number;state:State;collateral:number;paid:number;
  term:number;stageBy:string[];history:{action:string;role:Role;at:string}[];disbursement?:string};
const branchList=["Kumasi Central","Adum","Tafo","Sunyani"];
const roles:{id:Role;name:string;short:string}[]=[
 {id:"ORIGINATOR",name:"Branch officer",short:"Application preparation"},
 {id:"BRANCH_MANAGER",name:"Branch Manager",short:"Review & recommendation"},
 {id:"HEAD_OFFICE",name:"Head Office",short:"Independent final approval"},
 {id:"CASHIER",name:"Cashier",short:"Disbursement & receipts"},
 {id:"TREASURY",name:"Treasury",short:"Cheque and settlement controls"}
];
const original:Row[]=[
 {id:"BS-DEMO-5012",name:"Demo Customer 001",business:"Retail & provisions",branch:"Kumasi Central",initial:"D1",principal:1000000,repayment:1060000,paid:0,collateral:0,term:3,state:"DRAFT",stageBy:[],history:[]},
 {id:"BS-DEMO-5013",name:"Demo Customer 002",business:"Transportation",branch:"Adum",initial:"D2",principal:850000,repayment:901000,paid:0,collateral:0,term:2,state:"SUBMITTED",stageBy:["ORIGINATOR"],history:[{action:"Submitted for branch review",role:"ORIGINATOR",at:"Sample event"}]},
 {id:"BS-DEMO-5014",name:"Demo Customer 003",business:"Food services",branch:"Tafo",initial:"D3",principal:1500000,repayment:1635000,paid:0,collateral:0,term:4,state:"BRANCH_RECOMMENDED",stageBy:["ORIGINATOR","BRANCH_MANAGER"],history:[{action:"Branch Manager recommendation",role:"BRANCH_MANAGER",at:"Sample event"}]},
 {id:"BS-DEMO-5015",name:"Demo Customer 004",business:"Agriculture",branch:"Kumasi Central",initial:"D4",principal:650000,repayment:689000,paid:0,collateral:0,term:3,state:"APPROVED",stageBy:["ORIGINATOR","BRANCH_MANAGER","HEAD_OFFICE"],history:[{action:"Final approval granted",role:"HEAD_OFFICE",at:"Sample event"}]},
 {id:"BS-DEMO-5016",name:"Demo Customer 005",business:"Trading",branch:"Sunyani",initial:"D5",principal:1200000,repayment:1260000,paid:315000,collateral:0,term:3,state:"DISBURSED",stageBy:["ORIGINATOR","BRANCH_MANAGER","HEAD_OFFICE","CASHIER"],history:[{action:"Simulated repayment received",role:"CASHIER",at:"Sample event"}],disbursement:"DEMO-DIS-5016"},
 {id:"BS-DEMO-5017",name:"Demo Customer 006",business:"Services",branch:"Adum",initial:"D6",principal:500000,repayment:545000,paid:0,collateral:0,term:2,state:"REJECTED",stageBy:["ORIGINATOR","BRANCH_MANAGER","HEAD_OFFICE"],history:[{action:"Final decision: rejected",role:"HEAD_OFFICE",at:"Sample event"}]}
];
const stateNames:Record<State,string>={DRAFT:"Draft",SUBMITTED:"Branch review",BRANCH_RECOMMENDED:"Head Office review",APPROVED:"Approved",REJECTED:"Rejected",DISBURSED:"Active loan",CLOSED:"Closed"};
const format=(n:number)=>"GH₵ "+(n/100).toLocaleString("en-GH",{minimumFractionDigits:2,maximumFractionDigits:2});
const actor=(r:Role)=>roles.find(x=>x.id===r)?.name||r;
const pipeline:{key:string;title:string}[]=[{key:"DRAFT",title:"Prepare"},{key:"SUBMITTED",title:"Submit"},{key:"BRANCH_RECOMMENDED",title:"Branch review"},{key:"APPROVED",title:"HO approval"},{key:"DISBURSED",title:"Disburse"},{key:"CLOSED",title:"Close"}];
const completed=(state:State)=>({DRAFT:0,SUBMITTED:1,BRANCH_RECOMMENDED:2,APPROVED:3,REJECTED:2,DISBURSED:4,CLOSED:5})[state];
function terms(loan:Row){const weeks=loan.term*4;const each=Math.floor(loan.repayment/weeks),remainder=loan.repayment%weeks;
  return Array.from({length:weeks},(_,i)=>({week:i+1,due:new Date(Date.UTC(2027,0,4+i*7)).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"}),
    amount:each+(i<remainder?1:0)}));}
export default function WorkflowStudio(){
 const [loans,setLoans]=useState<Row[]>(original);
 const [selected,setSelected]=useState(original[0].id);
 const [role,setRole]=useState<Role>("ORIGINATOR");
 const [branch,setBranch]=useState("Kumasi Central");
 const [tab,setTab]=useState<"summary"|"schedule"|"history">("summary");
 const [search,setSearch]=useState("");
 const [amount,setAmount]=useState("500.00");
 const [alert,setAlert]=useState("");
 const [filter,setFilter]=useState("ALL");
 const [mobileOpen,setMobileOpen]=useState(false);
 const active=loans.find(l=>l.id===selected)||loans[0];
 const rows=loans.filter(l=>(role==="HEAD_OFFICE"||l.branch===branch)&&
   (filter==="ALL"||l.state===filter)&&[l.id,l.name,l.business,l.branch].join(" ").toLowerCase().includes(search.toLowerCase()));
 const canAct=role==="HEAD_OFFICE"||active.branch===branch;
 const progress=completed(active.state);
 const stats=useMemo(()=>({
  applications:loans.length,portfolio:loans.reduce((x,y)=>x+y.principal,0),
  approved:loans.filter(x=>["APPROVED","DISBURSED","CLOSED"].includes(x.state)).length,
  needsReview:loans.filter(x=>["SUBMITTED","BRANCH_RECOMMENDED"].includes(x.state)).length
 }),[loans]);
 function perform(next:State,description:string,allowed:Role,additional?:Partial<Row>){
   if(!canAct||role!==allowed){setAlert("This demonstration role or branch cannot perform the selected action.");return;}
   setLoans(prev=>prev.map(l=>l.id===active.id?{...l,...additional,state:next,stageBy:[...l.stageBy,role],
     history:[...l.history,{action:description,role,at:new Date().toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"})}]}:l));
   setAlert("Demonstration recorded locally. No customer records, accounts, or funds were changed.");
 }
 function approve(){
  const choices:Record<string,{role:Role;next:State;label:string}> = {
   DRAFT:{role:"ORIGINATOR",next:"SUBMITTED",label:"Submitted for Branch Manager review"},
   SUBMITTED:{role:"BRANCH_MANAGER",next:"BRANCH_RECOMMENDED",label:"Branch Manager review recommended"},
   BRANCH_RECOMMENDED:{role:"HEAD_OFFICE",next:"APPROVED",label:"Independent Head Office approval"},
   APPROVED:{role:"CASHIER",next:"DISBURSED",label:"Disbursement reference recorded (simulation)"}
  };
  const action=choices[active.state];if(!action){setAlert("No advance action is available for this case.");return;}
  perform(action.next,action.label,action.role,action.next==="DISBURSED"?{disbursement:"DEMO-DIS-"+active.id.slice(-4)}:undefined);
 }
 function collect(){
   if(active.state!=="DISBURSED"){setAlert("Collections are only available on simulated disbursed loans.");return;}
   if(role!=="CASHIER"||!canAct){setAlert("A cashier in the matching branch is required.");return;}
   if(!/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(amount)) {setAlert("Enter a valid nonnegative GHS amount.");return;}
   const minor=Math.round(Number(amount)*100),outstanding=active.repayment-active.paid;
   if(!Number.isSafeInteger(minor)||minor<=0||minor>outstanding){setAlert("Amount must be positive and no greater than the simulated outstanding balance.");return;}
   perform(active.state,"Simulated collection "+format(minor),"CASHIER",{paid:active.paid+minor});
 }
 function reset(){setLoans(original);setSelected(original[0].id);setRole("ORIGINATOR");setBranch("Kumasi Central");setAlert("Sample workflows reset. No saved records were affected.");}
 const step=active.state==="DRAFT"?"Submit application":active.state==="SUBMITTED"?"Recommend for Head Office":active.state==="BRANCH_RECOMMENDED"?"Approve application":active.state==="APPROVED"?"Record disbursement":null;
 const stepRole=active.state==="DRAFT"?"ORIGINATOR":active.state==="SUBMITTED"?"BRANCH_MANAGER":active.state==="BRANCH_RECOMMENDED"?"HEAD_OFFICE":active.state==="APPROVED"?"CASHIER":null;
 return <div className="wf-shell">
 <header className="wf-topbar"><div className="wf-breadcrumb"><a href="/"><ArrowLeft size={17}/> Command center</a><ChevronRight size={15}/><span>Loan Operations Lab</span></div><div className="wf-brand"><span>✦</span><b>BLUE SPARK</b></div>
 <span className="wf-version"><span/> SIMULATOR / V0.4</span></header>
 <main className="wf-content">
 <section className="wf-hero"><div className="wf-hero-text"><p className="wf-kicker">LENDING OPERATIONS / CONTROL CENTER</p>
 <h1>Every application.<br/><em>Every decision accountable.</em></h1>
 <p>A premium preview of Blue Spark's full lending journey—from preparation to independent approvals, collection and closure.</p>
 <div className="wf-hero-actions"><button onClick={reset}><RefreshCcw size={15}/> Reset simulation</button><a href="/exports"><FileText size={15}/> Export & intelligence <ArrowRight size={15}/></a></div></div>
 <div className="wf-hero-art" aria-hidden="true"><div className="wf-art-circle"><ShieldCheck size={85}/><span>BS / SECURE LENDING</span></div></div></section>
 <div className="wf-caution"><LockKeyhole size={19}/><div><b>Interactive workflow demonstration only</b><p>Role switching here is for interface testing—not authentication. These are fictional clients and browser-only state changes. No customer data, approval, disbursement or repayment is saved or posted.</p></div></div>
 <section className="wf-stats"><article><span><FileText size={19}/></span><small>Demo applications</small><strong>{stats.applications}</strong><p>Illustrative company portfolio</p></article>
 <article><span><Wallet size={19}/></span><small>Requested principal</small><strong>{format(stats.portfolio)}</strong><p>Sample amounts only</p></article>
 <article><span><UserRoundCheck size={19}/></span><small>Approved / in service</small><strong>{stats.approved}</strong><p>Illustrative progress</p></article>
 <article><span><Clock3 size={19}/></span><small>Reviews to complete</small><strong>{stats.needsReview}</strong><p>Branch and Head Office</p></article></section>
 <section className="wf-workspace"><div className="wf-workspace-header"><div><span>OPERATIONS WORKSPACE</span><h2>Applications & authorizations</h2><p>Use the role simulator to explore how every decision should be controlled.</p></div><button onClick={reset}><RefreshCcw size={16}/> Reset demo</button></div>
 <div className="wf-rolebar"><div><label htmlFor="wf-role">SIMULATED STAFF ROLE</label><select id="wf-role" value={role} onChange={e=>{setRole(e.target.value as Role);setAlert("");}}>{roles.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
 <div><label htmlFor="wf-branch">SIMULATED BRANCH</label><select id="wf-branch" value={branch} onChange={e=>{setBranch(e.target.value);setAlert("");}}>{branchList.map(x=><option key={x} value={x}>{x}</option>)}</select></div>
 <p><Info size={18}/>{role==="HEAD_OFFICE"?"Head Office can view all branches in this simulated interface.":"Branch users see only their selected demonstration branch."} Actual permissions will require signed-in staff identity and server-side enforcement.</p></div>
 <div className="wf-grid">
 <section className="wf-list"><div className="wf-list-tools"><label><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find demo loan..." aria-label="Search demo loan"/></label>
 <select value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Status filter"><option value="ALL">All statuses</option>{Object.entries(stateNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
 <div className="wf-list-head"><span>LOAN FILES</span><b>{rows.length} matches</b></div>
 <div className="wf-loan-scroll">{rows.map((loan,i)=><button key={loan.id} onClick={()=>{setSelected(loan.id);setTab("summary");setAlert("");}} className={"wf-loan "+(loan.id===active.id?"active":"")}>
 <div className="wf-loan-row"><span className={"wf-avatar wf-avatar-"+(i%5)}>{loan.initial}</span><div><b>{loan.name}</b><small>{loan.id} · {loan.business}</small></div><ChevronRight size={17}/></div>
 <div className="wf-loan-bottom"><span>{loan.branch}</span><strong>{format(loan.principal)}</strong></div><span className={"wf-status wf-status-"+loan.state.toLowerCase()}>{stateNames[loan.state]}</span></button>)}
 {!rows.length&&<div className="wf-empty">No demonstration applications match this role, branch or search.</div>}</div>
 </section>
 <section className="wf-detail"><div className="wf-detail-head"><div><span>APPLICATION RECORD / {active.id}</span><h2>{active.name}</h2><p>{active.business} · {active.branch}</p></div><span className={"wf-status wf-status-"+active.state.toLowerCase()}>{stateNames[active.state]}</span></div>
 <div className="wf-progress"><div className="wf-progress-line" style={{width:Math.min(100,progress*20)+"%"}}/>{pipeline.map((s,i)=><div key={s.key} className={"wf-step "+(i<=progress?"done":"")}><span>{i<progress?<Check size={14}/>:String(i+1)}</span><small>{s.title}</small></div>)}</div>
 <div className="wf-detail-tabs"><button className={tab==="summary"?"active":""} onClick={()=>setTab("summary")}>Loan summary</button><button className={tab==="schedule"?"active":""} onClick={()=>setTab("schedule")}>Schedule</button><button className={tab==="history"?"active":""} onClick={()=>setTab("history")}>Activity trail</button></div>
 {tab==="summary"&&<><div className="wf-finance"><div><span>PRINCIPAL</span><b>{format(active.principal)}</b></div><div><span>CONTRACTED OBLIGATION</span><b>{format(active.repayment)}</b></div><div><span>SIMULATED RECEIVED</span><b>{format(active.paid)}</b></div><div><span>OUTSTANDING</span><b>{format(active.repayment-active.paid)}</b></div></div>
 <div className="wf-snapshot"><h3>Approval control snapshot</h3>{[["Application prepared","ORIGINATOR"],["Branch Manager recommendation","BRANCH_MANAGER"],["Head Office final approval","HEAD_OFFICE"],["Disbursement reference","CASHIER"]].map(([label,needed],i)=>
 <div key={label}><span className={progress>i?"wf-check":"wf-pending"}>{progress>i?<CheckCircle2 size={18}/>:<Clock3 size={18}/>}</span><div><b>{label}</b><small>{progress>i?"Marked complete in demo workflow":"Awaiting this stage"}</small></div><span>{actor(needed as Role)}</span></div>)}</div>
 <div className="wf-snapshot-note"><ShieldHalf size={18}/>No external transfers occur. Real disbursements require authenticated Head Office authorization, a unique payment reference and posted ledger entries.</div></>}
 {tab==="schedule"&&<div className="wf-schedule"><div className="wf-schedule-summary"><b>{active.term*4} weekly instalments</b><span>Four weeks per contractual month / DEMO</span></div><div className="wf-table-scroll"><table><thead><tr><th>Week</th><th>Due date</th><th>Instalment</th></tr></thead><tbody>{terms(active).map(x=><tr key={x.week}><td>{String(x.week).padStart(2,"0")}</td><td>{x.due}</td><td>{format(x.amount)}</td></tr>)}</tbody></table></div><p>Illustrative instalment split. Production schedules must be produced by the approved Kotlin financial engine.</p></div>}
 {tab==="history"&&<div className="wf-history"><h3>Demonstration decision trail</h3>{active.history.length?active.history.map((e,i)=><div key={i}><span className="wf-history-node"><History size={15}/></span><div><b>{e.action}</b><small>{actor(e.role)} · {e.at}</small></div></div>):<p>No actions recorded yet for this demonstration loan.</p>}</div>}
 <div className="wf-action"><div><span>AUTHORIZED NEXT STEP</span><b>{step|| (active.state==="DISBURSED"?"Repayments and settlement":active.state==="CLOSED"?"Loan is closed":"No further approval actions")}</b>
 <small>Required: {stepRole?actor(stepRole as Role):"As appropriate"}</small></div>
 {step&&<button className="wf-action-primary" disabled={role!==stepRole||!canAct} onClick={approve}><Check size={17}/>{step}<ArrowRight size={16}/></button>}
 {active.state==="DISBURSED"&&<div className="wf-payment-actions"><label><span>Simulated collection (GHS)</span><input value={amount} onChange={e=>setAmount(e.target.value)} inputMode="decimal"/></label><button disabled={role!=="CASHIER"||!canAct||active.paid===active.repayment} onClick={collect}><HandCoins size={16}/> Add demo payment</button>
 <button disabled={role!=="TREASURY"||!canAct||active.paid!==active.repayment||active.collateral!==0} onClick={()=>perform("CLOSED","Settlement verified and loan closed","TREASURY")}><FileCheck2 size={16}/> Close loan</button></div>}
 {active.state==="BRANCH_RECOMMENDED"&&role==="HEAD_OFFICE"&&<button className="wf-action-reject" onClick={()=>perform("REJECTED","Head Office rejection (simulation)","HEAD_OFFICE")}><X size={15}/> Reject (demo)</button>}
 </div>
 {alert&&<div className="wf-inline-alert" role="status"><Info size={17}/>{alert}</div>}
 </section></div></section>
 <section className="wf-next"><div><ShieldCheck size={26}/><b>Permission-first workflow</b><p>Distinct staff duties, branch isolation and independent approvals are enforced in the Kotlin domain tests. The visible role switch is only a simulation.</p></div>
 <div><Layers3 size={26}/><b>Financial lifecycle</b><p>Versions, collections, uncleared cheques, reversals and settlement validations are being built before real financial posting is activated.</p></div>
 <div><Activity size={26}/><b>Export-ready records</b><p>A versioned operations schema is designed to support audit-linked, reconciled financial reports and branch-filtered business exports.</p></div></section>
 <footer className="wf-footer">BLUE SPARK SYNERGY GROUP <span>Internal software preview / No operational lending</span></footer>
 </main>
 </div>;
}
