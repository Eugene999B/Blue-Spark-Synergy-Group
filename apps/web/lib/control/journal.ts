import type {ControlState,Staff,Permission} from "./engine";
export type JournalLine={accountId:string;debitPesewas:number;creditPesewas:number};
export type JournalDraft={id:string;branchId:string;date:string;reference:string;description:string;lines:JournalLine[];status:"pending"|"reviewed"|"returned";createdBy:string;createdAt:string;decidedBy?:string;decidedAt?:string;reason?:string};
export function journalTotals(lines:JournalLine[]){
 const debit=lines.reduce((n,x)=>n+BigInt(x.debitPesewas),BigInt(0)),credit=lines.reduce((n,x)=>n+BigInt(x.creditPesewas),BigInt(0));
 if(debit>BigInt(Number.MAX_SAFE_INTEGER)||credit>BigInt(Number.MAX_SAFE_INTEGER))throw new Error("Journal amount is too large.");
 return {debit:Number(debit),credit:Number(credit)};
}
export function journalScope(viewer:Staff,permissions:readonly string[],id:string){return viewer.branchId!==null?viewer.branchId===id:permissions.includes("scope.all");}
export function journalView(state:ControlState,viewer:Staff,permissions:Permission[]){
 return permissions.includes("finance.read")?(state.journalDrafts||[]).filter(x=>journalScope(viewer,permissions,x.branchId)).map(x=>({...x,createdByName:state.staff.find(s=>s.id===x.createdBy)?.name||"Staff",decidedByName:state.staff.find(s=>s.id===x.decidedBy)?.name||undefined})).reverse():[];
}
export function validateJournal(state:ControlState,input:{branchId:string;date:string;reference:string;description:string;lines:JournalLine[]}){
 const branch=state.branches.find(b=>b.id===input.branchId&&b.active);if(!branch)throw new Error("Choose an active branch.");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(input.date)||!Number.isFinite(Date.parse(input.date))||new Date(input.date).toISOString().slice(0,10)!==input.date)throw new Error("Choose a valid accounting date.");
 const reference=input.reference.trim().toUpperCase(),description=input.description.trim();
 if(!/^[A-Z0-9][A-Z0-9 /_.-]{2,39}$/.test(reference)||description.length<3||description.length>160)throw new Error("Enter a reference and a short journal description.");
 if((state.journalDrafts||[]).some(x=>x.branchId===input.branchId&&x.reference===reference))throw new Error("That reference already exists in this branch.");
 if(!Array.isArray(input.lines)||input.lines.length<2||input.lines.length>30)throw new Error("Enter 2 to 30 journal lines.");
 const lines=input.lines.map(x=>{
  if(!state.ledgerAccounts?.some(a=>a.id===x.accountId&&a.active))throw new Error("Select an active accounting account.");
  if(!Number.isSafeInteger(x.debitPesewas)||!Number.isSafeInteger(x.creditPesewas)||x.debitPesewas<0||x.creditPesewas<0||((x.debitPesewas>0)===(x.creditPesewas>0)))throw new Error("Each line needs either a debit or a credit, in whole pesewas.");
  return {accountId:x.accountId,debitPesewas:x.debitPesewas,creditPesewas:x.creditPesewas};
 });
 if(new Set(lines.map(x=>x.accountId)).size<2)throw new Error("Use at least two different accounts.");
 const total=journalTotals(lines);if(total.debit!==total.credit||total.debit===0)throw new Error("Debits and credits must balance exactly.");
 return {branchId:branch.id,date:input.date,reference,description,lines};
}

export function createJournal(state:ControlState,viewer:Staff,permissions:Permission[],input:Parameters<typeof validateJournal>[1]){
 if(viewer.status!=="active"||!permissions.includes("finance.read")||!permissions.includes("finance.reconcile")||!journalScope(viewer,permissions,input.branchId))throw new Error("Accounting preparation access required.");
 const data=validateJournal(state,input);const draft:JournalDraft={...data,id:crypto.randomUUID(),status:"pending",createdBy:viewer.id,createdAt:new Date().toISOString()};
 state.journalDrafts??=[];state.journalDrafts.push(draft);
 state.audit.unshift({at:draft.createdAt,actorId:viewer.id,action:"journal.submit",detail:draft.reference+" submitted for review (unposted)"});
 return draft;
}
export function decideJournal(state:ControlState,viewer:Staff,permissions:Permission[],id:string,approve:boolean,reason:string){
 const draft=state.journalDrafts?.find(x=>x.id===id);
 if(viewer.status!=="active"||!permissions.includes("finance.review")||!permissions.includes("finance.read")||!draft||!journalScope(viewer,permissions,draft.branchId))throw new Error("Accounting reviewer access required.");
 if(draft.status!=="pending"||draft.createdBy===viewer.id)throw new Error("A different reviewer must decide a pending journal.");
 const note=reason.trim();if(!approve&&(note.length<5||note.length>160))throw new Error("Provide a return reason (5–160 characters).");
 draft.status=approve?"reviewed":"returned";draft.decidedBy=viewer.id;draft.decidedAt=new Date().toISOString();draft.reason=approve?undefined:note;
 state.audit.unshift({at:draft.decidedAt,actorId:viewer.id,action:approve?"journal.review":"journal.return",detail:draft.reference+" — "+(approve?"reviewed, not posted":"returned")});
}
