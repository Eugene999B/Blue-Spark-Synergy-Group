import type {ControlState,Staff} from "./engine";
import {financialReport} from "./financial-statements.ts";
export type Position={staffId:string;bps:number;capitalPesewas:number;reference:string;updatedAt:string};
export type ShareChange={id:string;staffId:string;beforeBps:number;afterBps:number;capitalPesewas:number;reference:string;at:string;actorId:string};
export type Distribution={id:string;title:string;reference:string;date:string;totalPesewas:number;recordedAt:string;recordedBy:string;status:"pending"|"confirmed"|"returned";reviewedBy?:string;reviewedAt?:string;allocations:{staffId:string;bps:number;amountPesewas:number;paidPesewas:number;payments:{id:string;amountPesewas:number;reference:string;date:string;recordedBy:string}[]}[]};
export type ShareData={positions:Position[];changes:ShareChange[];distributions:Distribution[]};
const blank=():ShareData=>({positions:[],changes:[],distributions:[]});
const synthetic=(id:string|null|undefined)=>!!id?.startsWith("bs-test-v1-");
const data=(s:ControlState)=>s.shares??=blank();
const existing=(s:ControlState)=>s.shares||blank();
export const hasShareholding=(s:ControlState,id:string)=>existing(s).positions.some(p=>p.staffId===id&&p.bps>0)&&!synthetic(id);
const admin=(a:Staff)=>a.roleId==="super"&&a.branchId===null&&a.status==="active"&&!a.mustChangePassword;
const authorize=(a:Staff)=>{if(!admin(a))throw Error("Super Administrator access required.");};
export function percentageBps(value:unknown){const raw=String(value??"").trim();if(!/^\d{1,3}(\.\d{1,2})?$/.test(raw))throw Error("Enter a percentage with up to two decimal places.");const [whole,fraction=""]=raw.split(".");const n=Number(whole)*100+Number(fraction.padEnd(2,"0"));if(n<0||n>10000)throw Error("Ownership must be between 0 and 100%.");return n;}
function amount(value:unknown,positive=false){const n=Number(value);if(!Number.isSafeInteger(n)||n<0||n>100_000_000_000||positive&&n===0)throw Error("Enter a valid Ghana cedi amount.");return n;}
const clean=(v:unknown,min=3,max=140)=>{const s=String(v??"").trim().replace(/\s+/g," ");if(s.length<min||s.length>max)throw Error("Enter a valid description or supporting reference.");return s;};
export function allocatedBps(s:ControlState,now:number,excludeStaff="",excludeInvite=""){return existing(s).positions.filter(p=>p.staffId!==excludeStaff&&!synthetic(p.staffId)).reduce((n,p)=>n+p.bps,0)+s.invites.filter(i=>i.id!==excludeInvite&&i.expiresAt>now&&["sent","sending"].includes(i.status)).reduce((n,i)=>n+(i.shareBps||0),0);}
export function assertShareAllocation(s:ControlState,bps:number,now:number,excludeStaff="",excludeInvite=""){if(!Number.isInteger(bps)||bps<0||bps>10000||allocatedBps(s,now,excludeStaff,excludeInvite)+bps>10000)throw Error("Total allocated and reserved ownership cannot exceed 100%.");}
export function recordSharePosition(s:ControlState,actor:Staff,staffId:string,bps:number,capital:unknown,reference:unknown,now:number,inviteId=""){
 authorize(actor);const target=s.staff.find(t=>t.id===staffId&&!synthetic(t.id));if(!target)throw Error("Choose a real account.");
 assertShareAllocation(s,bps,now,staffId,inviteId);const d=data(s),old=d.positions.find(p=>p.staffId===staffId),capitalPesewas=amount(capital),ref=clean(reference),at=new Date(now).toISOString();
 if(!old&&bps===0)throw Error("Assign a positive ownership percentage.");if(old&&old.bps===bps&&old.capitalPesewas===capitalPesewas&&old.reference===ref)return;
 const beforeBps=old?.bps||0;const p={staffId,bps,capitalPesewas,reference:ref,updatedAt:at};if(old)Object.assign(old,p);else d.positions.push(p);
 d.changes.unshift({id:crypto.randomUUID(),staffId,beforeBps,afterBps:bps,capitalPesewas,reference:ref,at,actorId:actor.id});
 s.audit.unshift({at,actorId:actor.id,action:"shares.position",detail:staffId});
}
function rounded(n:number,bps:number){const x=BigInt(n)*BigInt(bps);return Number((x+(x<BigInt(0)?BigInt(-5000):BigInt(5000)))/BigInt(10000));}
function date(value:unknown,now:number){const d=String(value||"");if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d||d>new Date(now).toISOString().slice(0,10))throw Error("Choose a valid date no later than today.");return d;}
export function prepareDistribution(s:ControlState,actor:Staff,input:Record<string,unknown>,now:number){
 authorize(actor);const d=data(s),title=clean(input.title),reference=clean(input.reference),totalPesewas=amount(input.totalPesewas,true),day=date(input.date,now);if(d.distributions.some(x=>x.reference.toLowerCase()===reference.toLowerCase()))throw Error("Distribution reference already exists.");
 const holders=d.positions.filter(p=>p.bps>0&&!synthetic(p.staffId));if(!holders.length||holders.reduce((n,p)=>n+p.bps,0)!==10000)throw Error("Record 100% of the ownership register before allocating a distribution.");
 // Integer largest-remainder method: allocations always total exactly the declared amount.
 const rows=holders.map(p=>{const raw=BigInt(totalPesewas)*BigInt(p.bps);return {staffId:p.staffId,bps:p.bps,amountPesewas:Number(raw/BigInt(10000)),remainder:Number(raw%BigInt(10000)),paidPesewas:0,payments:[] as Distribution["allocations"][number]["payments"]};}).sort((a,b)=>b.remainder-a.remainder||a.staffId.localeCompare(b.staffId));
 let extra=totalPesewas-rows.reduce((n,r)=>n+r.amountPesewas,0);for(let i=0;i<extra;i++)rows[i].amountPesewas++;
 const row:Distribution={id:crypto.randomUUID(),title,reference,date:day,totalPesewas,recordedAt:new Date(now).toISOString(),recordedBy:actor.id,status:"pending",allocations:rows.map(({remainder,...r})=>r)};d.distributions.unshift(row);s.audit.unshift({at:row.recordedAt,actorId:actor.id,action:"shares.distribution_prepare",detail:row.id});reviewDistribution(s,actor,row.id,true,now);return row;
}
export function reviewDistribution(s:ControlState,actor:Staff,id:string,approve:boolean,now:number){authorize(actor);const d=data(s).distributions.find(x=>x.id===id&&x.status==="pending");if(!d)throw Error("Choose a pending distribution.");d.status=approve?"confirmed":"returned";d.reviewedBy=actor.id;d.reviewedAt=new Date(now).toISOString();s.audit.unshift({at:d.reviewedAt,actorId:actor.id,action:approve?"shares.distribution_confirm":"shares.distribution_return",detail:d.id+" · Super Administrator direct authorization"});}
export function recordDistributionPayment(s:ControlState,actor:Staff,input:Record<string,unknown>,now:number){authorize(actor);const d=data(s).distributions.find(x=>x.id===input.id&&x.status==="confirmed"),row=d?.allocations.find(x=>x.staffId===input.staffId);if(!d||!row)throw Error("Choose a confirmed shareholder allocation.");const paid=amount(input.amountPesewas,true),reference=clean(input.reference),day=date(input.date,now);if(day<d.date||paid>row.amountPesewas-row.paidPesewas)throw Error("Amount or date falls outside the confirmed distribution.");if(data(s).distributions.some(x=>x.allocations.some(a=>a.payments.some(p=>p.reference.toLowerCase()===reference.toLowerCase()))))throw Error("Payment reference is already recorded.");row.payments.push({id:crypto.randomUUID(),amountPesewas:paid,reference,date:day,recordedBy:actor.id});row.paidPesewas+=paid;s.audit.unshift({at:new Date(now).toISOString(),actorId:actor.id,action:"shares.distribution_payment",detail:row.staffId});}
function realFinancials(s:ControlState,actor:Staff,from:string,to:string){
 const realBranch=(id:string)=>!synthetic(id)&&s.branches.some(b=>b.id===id);
 const realApp=(id:string)=>s.applications.some(a=>a.id===id&&!synthetic(a.id)&&!synthetic(a.customerId)&&realBranch(a.branchId));
 const safe={...s,ledgerAccounts:(s.ledgerAccounts||[]).filter(l=>!synthetic(l.id)),journalDrafts:(s.journalDrafts||[]).filter(j=>!synthetic(j.id)&&realBranch(j.branchId)),servicing:s.servicing?{...s.servicing,transactions:s.servicing.transactions.filter(t=>!synthetic(t.id)&&realBranch(t.branchId)&&realApp(t.applicationId))}:undefined};
 const f=financialReport(safe,{...actor,branchId:null},["finance.read","scope.all"],from,to);
 const equity=f.equity+f.cumulativeEarnings;if(!Number.isSafeInteger(equity))throw Error("Net assets cannot be represented precisely.");
 return {from,to,assets:f.assets,liabilities:f.liabilities,equity,income:f.income,expense:f.expense,surplus:f.surplus,postedCount:f.postedCount};
}
export function shareholderView(s:ControlState,actor:Staff,from:string,to:string,now:number){
 if(actor.status!=="active"||actor.mustChangePassword)throw Error("Sign in again.");
 const d=existing(s),isAdmin=admin(actor),own=d.positions.find(p=>p.staffId===actor.id),owner=!!own&&own.bps>0&&!synthetic(actor.id);
 if(!isAdmin&&!own&&actor.roleId!=="shareholder")throw Error("Shareholder access required.");
 let financials:ReturnType<typeof realFinancials>|null=null,financialError="";
 if(owner||isAdmin)try{financials=realFinancials(s,actor,from,to);}catch{financialError="Recorded statements are not available for this period. Contact finance for reconciliation.";}
 const ownDistribution=d.distributions.filter(x=>x.status==="confirmed"&&x.allocations.some(a=>a.staffId===actor.id)).map(x=>{const a=x.allocations.find(a=>a.staffId===actor.id)!;return {id:x.id,title:x.title,date:x.date,reference:x.reference,bps:a.bps,amountPesewas:a.amountPesewas,paidPesewas:a.paidPesewas,payments:a.payments.map(({recordedBy,...p})=>p)};});
 const names=new Map(s.staff.map(x=>[x.id,x.name]));
 return {isAdmin,owner,own:own||null,financials,financialError,estimatedEquity:owner&&financials?rounded(financials.equity,own!.bps):null,indicativeSurplus:owner&&financials?rounded(financials.surplus,own!.bps):null,ownDistribution,history:d.changes.filter(x=>x.staffId===actor.id).map(({actorId,...c})=>c),syntheticExcluded:!!s.syntheticTestData,
 ...(isAdmin?{allocatedBps:d.positions.reduce((n,p)=>n+p.bps,0),reservedBps:allocatedBps(s,now)-d.positions.reduce((n,p)=>n+p.bps,0),positions:d.positions.map(p=>({...p,name:names.get(p.staffId)||"Account"})),changes:d.changes.map(c=>({...c,name:names.get(c.staffId)||"Account",actor:names.get(c.actorId)||"Administrator"})),distributions:d.distributions.map(x=>({...x,allocations:x.allocations.map(a=>({...a,name:names.get(a.staffId)||"Account"}))})),directory:s.staff.filter(x=>!synthetic(x.id)).map(x=>({id:x.id,name:x.name,roleId:x.roleId,status:x.status}))}:{} )};
}
