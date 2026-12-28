"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import "../settings/settings.css";

type Branch={id:string;name:string;active:boolean};
type Product={id:string;code:string;name:string;status:string;minPrincipalPesewas:number;maxPrincipalPesewas:number;minTermMonths:number;maxTermMonths:number;minGuarantors:number};
type Customer={id:string;name:string;phone:string;branchId:string;active:boolean};
type Application={id:string;customerId:string;productId:string;principalPesewas:number;termMonths:number;purpose:string;status:string;feePesewas:number;repaymentPesewas:number};
type State={viewer:{id:string;name:string;permissions:string[];mustChangePassword?:boolean}|null;branches:Branch[];products:Product[];customers:Customer[];applications:Application[];postingEnabled:boolean;customerOnboardingEnabled?:boolean};
const money=(n:number)=>"GH₵ "+(n/100).toLocaleString("en-GH",{minimumFractionDigits:2,maximumFractionDigits:2});
async function call(path:string,body?:unknown){
  const response=await fetch("/api/control/"+path,{method:body?"POST":"GET",headers:body?{"content-type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined,cache:"no-store"});
  const data=await response.json();
  if(!response.ok)throw new Error(data?.error||"Request failed");
  return data;
}
export default function Desk({module}:{module:string}){
  const [state,setState]=useState<State|null>(null);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  async function reload(){setState(await call("state"));}
  useEffect(()=>{reload().catch(e=>setError(e.message));},[]);
  if(!state)return <main className="st-wrap"><p role={error?"alert":"status"}>{error||"Loading the register…"}</p></main>;
  if(!state.viewer||state.viewer.mustChangePassword)return <main className="st-wrap"><section className="st-work"><h1>Staff sign-in required</h1><p className="st-sub">Sign in with your staff account.</p><Link className="st-primary" href="/settings">Institution settings</Link></section></main>;
  const can=(permission:string)=>state.viewer!.permissions.includes(permission);
  const records=module==="approvals"?state.applications.filter(a=>a.status==="submitted"||a.status==="recommended"):state.applications;
  const customerName=(id:string)=>state.customers.find(item=>item.id===id)?.name||"Customer";
  return <main className="st-wrap">
    <header className="bs-desk-header"><a href="/settings"><img src="/logo-official.svg" alt="Blue Spark"/> <span>Blue Spark</span></a><nav><Link href="/settings">Dashboard</Link><Link href="/operations">Applications</Link><Link href="/workspace/customers">Customers</Link><Link href="/workspace/approvals">Approvals</Link></nav></header><div className="bs-section-head"><div><h1>{title(module)}</h1><p>{state.viewer.name}</p></div><span className="bs-status">Posting disabled</span></div>
    {!state.customerOnboardingEnabled&&<p className="bs-help">Customer onboarding is not enabled.</p>}
    {error&&<p className="calc-error" role="alert">{error}</p>}
    {notice&&<p className="st-feedback" role="status">{notice}</p>}
    {state.customerOnboardingEnabled&&(module==="customers"||module==="applications")&&can("customers.write")&&<CustomerForm state={state} onDone={async message=>{await reload();setNotice(message);}} onError={setError}/>}
    {state.customerOnboardingEnabled&&module==="applications"&&can("lending.originate")&&<ApplicationForm state={state} onDone={async message=>{await reload();setNotice(message);}} onError={setError}/>}
    <div className="st-table-wrap"><table><thead><tr><th>Record</th><th>Detail</th><th>Status</th><th></th></tr></thead><tbody>
      {module==="customers"?state.customers.map(item=><tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.phone}</td><td>{item.active?"Active":"Inactive"}</td><td></td></tr>)
      :records.map(item=><tr key={item.id}><td><strong>{customerName(item.customerId)}</strong><small>{item.purpose}</small></td><td>{money(item.principalPesewas)} · {item.termMonths} months · fee {money(item.feePesewas)}</td><td>{item.status}</td><td>
        {state.customerOnboardingEnabled&&item.status==="draft"&&can("lending.originate")&&<button className="st-primary" type="button" onClick={()=>run(()=>call("applications/submit",{id:item.id}),reload,setNotice,setError,"Application submitted.")}>Submit</button>}
        {state.customerOnboardingEnabled&&item.status==="submitted"&&can("lending.branch_review")&&<><button className="st-primary" type="button" onClick={()=>run(()=>call("applications/review",{id:item.id,recommend:true}),reload,setNotice,setError,"Branch decision recorded.")}>Approve or recommend</button><button type="button" onClick={()=>run(()=>call("applications/review",{id:item.id,recommend:false}),reload,setNotice,setError,"Application declined.")}>Decline</button></>}
        {state.customerOnboardingEnabled&&item.status==="recommended"&&can("lending.head_office")&&<><button className="st-primary" type="button" onClick={()=>run(()=>call("applications/decide",{id:item.id,approve:true}),reload,setNotice,setError,"Head Office approved it. Release stays off.")}>Approve</button><button type="button" onClick={()=>run(()=>call("applications/decide",{id:item.id,approve:false}),reload,setNotice,setError,"Head Office declined it.")}>Decline</button></>}
      </td></tr>)}
      {((module==="customers"&&!state.customers.length)||(module!=="customers"&&!records.length))&&<tr><td colSpan={4}>No records yet.</td></tr>}
    </tbody></table></div>
    {module!=="customers"&&module!=="applications"&&module!=="approvals"&&<p className="st-sub">This register uses the same applications. It does not invent balances, receipts or arrears.</p>}
  </main>;
}
function CustomerForm({state,onDone,onError}:{state:State;onDone:(m:string)=>Promise<void>;onError:(m:string)=>void}){
  const [form,setForm]=useState({name:"",phone:"",branchId:state.branches.find(item=>item.active)?.id||""});
  return <form className="st-fields" onSubmit={async event=>{event.preventDefault();try{await call("customers",form);setForm({...form,name:"",phone:""});await onDone("Customer saved.");}catch(e){onError(e instanceof Error?e.message:"Could not save the customer");}}}>
    <label><span>Customer name</span><input value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
    <label><span>Phone</span><input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="024 000 0000"/></label>
    <label><span>Branch</span><select value={form.branchId} onChange={e=>setForm({...form,branchId:e.target.value})}>{state.branches.filter(item=>item.active).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <button className="st-primary" type="submit">Save customer</button>
  </form>;
}
function ApplicationForm({state,onDone,onError}:{state:State;onDone:(m:string)=>Promise<void>;onError:(m:string)=>void}){
  const products=state.products.filter(item=>item.status==="approved");
  const [form,setForm]=useState({customerId:state.customers[0]?.id||"",productId:products[0]?.id||"",principal:"",term:"",purpose:"",guarantors:"",income:""});
  return <form className="st-fields" onSubmit={async event=>{event.preventDefault();try{await call("applications",{customerId:form.customerId,productId:form.productId,principalPesewas:Math.round(Number(form.principal)*100),termMonths:Number(form.term),purpose:form.purpose,guarantors:Number(form.guarantors),monthlyIncomePesewas:Math.round(Number(form.income)*100)});await onDone("Draft application saved.");}catch(e){onError(e instanceof Error?e.message:"Could not save the application");}}}>
    <label><span>Customer</span><select value={form.customerId} onChange={e=>setForm({...form,customerId:e.target.value})}>{state.customers.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <label><span>Approved product</span><select value={form.productId} onChange={e=>setForm({...form,productId:e.target.value})}>{products.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <label><span>Principal GHS</span><input value={form.principal} onChange={e=>setForm({...form,principal:e.target.value})} inputMode="decimal"/></label>
    <label><span>Months</span><input value={form.term} onChange={e=>setForm({...form,term:e.target.value})} inputMode="numeric"/></label>
    <label><span>Guarantors</span><input value={form.guarantors} onChange={e=>setForm({...form,guarantors:e.target.value})} inputMode="numeric"/></label>
    <label><span>Monthly income GHS</span><input value={form.income} onChange={e=>setForm({...form,income:e.target.value})} inputMode="decimal"/></label>
    <label><span>Purpose</span><input value={form.purpose} onChange={e=>setForm({...form,purpose:e.target.value})}/></label>
    <button className="st-primary" type="submit">Save application</button>
  </form>;
}
function title(module:string){return module.replace(/-/g," ").replace(/\b\w/g,letter=>letter.toUpperCase());}
async function run(action:()=>Promise<unknown>,reload:()=>Promise<void>,setNotice:(m:string)=>void,setError:(m:string)=>void,message:string){
  setError("");try{await action();await reload();setNotice(message);}catch(e){setError(e instanceof Error?e.message:"Request failed");}
}
