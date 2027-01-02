import {isSuperAdministrator,authorizationDetail,type ControlState,type Staff,type Permission} from "./engine.ts";
export type JournalLine={accountId:string;debitPesewas:number;creditPesewas:number};
export type JournalDraft={migrationOpening?:boolean;id:string;branchId:string;date:string;reference:string;description:string;lines:JournalLine[];status:"pending"|"reviewed"|"returned"|"posted";createdBy:string;createdAt:string;decidedBy?:string;decidedAt?:string;reason?:string;postedBy?:string;postedAt?:string;sourceReference?:string;reversesId?:string;reversedById?:string};
export function journalTotals(lines:JournalLine[]){
 const debit=lines.reduce((n,x)=>n+BigInt(x.debitPesewas),BigInt(0)),credit=lines.reduce((n,x)=>n+BigInt(x.creditPesewas),BigInt(0));
 if(debit>BigInt(Number.MAX_SAFE_INTEGER)||credit>BigInt(Number.MAX_SAFE_INTEGER))throw new Error("Journal amount is too large.");
 return {debit:Number(debit),credit:Number(credit)};
}
export function journalScope(viewer:Staff,permissions:readonly string[],id:string){return viewer.branchId!==null?viewer.branchId===id:permissions.includes("scope.all");}
export function journalView(state:ControlState,viewer:Staff,permissions:Permission[]){
 return permissions.includes("finance.read")?(state.journalDrafts||[]).filter(x=>journalScope(viewer,permissions,x.branchId)).map(x=>({...x,createdByName:state.staff.find(s=>s.id===x.createdBy)?.name||"Staff",decidedByName:state.staff.find(s=>s.id===x.decidedBy)?.name||undefined,postedByName:state.staff.find(s=>s.id===x.postedBy)?.name||undefined})).reverse():[];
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
 state.audit.unshift({at:draft.createdAt,actorId:viewer.id,action:"journal.submit",detail:draft.reference+" submitted (unposted)"});
 if(isSuperAdministrator(viewer))decideJournal(state,viewer,permissions,draft.id,true,"");
 return draft;
}
export function decideJournal(state:ControlState,viewer:Staff,permissions:Permission[],id:string,approve:boolean,reason:string){
 const draft=state.journalDrafts?.find(x=>x.id===id);
 if(viewer.status!=="active"||!permissions.includes("finance.review")||!permissions.includes("finance.read")||!draft||!journalScope(viewer,permissions,draft.branchId))throw new Error("Accounting reviewer access required.");
 if(draft.status!=="pending"||draft.createdBy===viewer.id&&!isSuperAdministrator(viewer))throw new Error("A different reviewer must decide a pending journal.");
 const note=reason.trim();if(!approve&&(note.length<5||note.length>160))throw new Error("Provide a return reason (5–160 characters).");
 draft.status=approve?"reviewed":"returned";draft.decidedBy=viewer.id;draft.decidedAt=new Date().toISOString();draft.reason=approve?undefined:note;
 state.audit.unshift({at:draft.decidedAt,actorId:viewer.id,action:approve?"journal.review":"journal.return",detail:authorizationDetail(viewer,draft.id,draft.reference+" — "+(approve?"reviewed, not posted":"returned"))});
}


function controlAccounts(state:ControlState){return new Set([state.servicing?.mapping,...(state.servicing?.accounts||[]).map(a=>a.mapping),...(state.servicing?.plans||[]).map(a=>a.mapping)].flatMap(m=>m?[m.principal,m.interest,m.fee,m.collateral]:[]));}
export function postJournal(state:ControlState,viewer:Staff,p:Permission[],id:string,source:string,attested:boolean,enabled:boolean){
 const rows=state.journalDrafts||[],j=rows.find(j=>j.id===id);
 if(!enabled)throw new Error("Manual financial posting has not been commissioned.");
 if(viewer.status!=="active"||!p.includes("finance.review")||!p.includes("finance.read")||!j||j.status!=="reviewed"||!j.decidedBy||!isSuperAdministrator(viewer)&&(j.createdBy===viewer.id||j.decidedBy===j.createdBy)||!journalScope(viewer,p,j.branchId))throw new Error("An independent finance reviewer must post the reviewed journal.");
 const ref=source.trim().toUpperCase();
 if(!attested||!/^[A-Z0-9][A-Z0-9 /_.-]{3,79}$/.test(ref))throw new Error("Confirm actual supporting evidence and enter its unique reference.");
 if(j.date>new Date().toISOString().slice(0,10)||!state.branches.some(b=>b.id===j.branchId&&b.active))throw new Error("Journal has a future date or inactive branch.");
 if(rows.some(r=>r.id!==j.id&&r.status==="posted"&&r.sourceReference===ref)||state.servicing?.transactions.some(t=>t.status==="posted"&&t.reference===ref))throw new Error("Evidence reference already posted.");
 const blocked=controlAccounts(state);
 if(j.lines.some(l=>blocked.has(l.accountId)||!state.ledgerAccounts?.some(a=>a.id===l.accountId&&a.active)))throw new Error("Loan principal, interest, fees and collateral must be posted through loan servicing.");
 const totals=journalTotals(j.lines);if(totals.debit!==totals.credit||!totals.debit||j.lines.some(l=>!Number.isSafeInteger(l.debitPesewas)||!Number.isSafeInteger(l.creditPesewas)||l.debitPesewas<0||l.creditPesewas<0||(l.debitPesewas>0)===(l.creditPesewas>0)))throw new Error("Invalid journal lines.");
 if(j.reversesId){const original=rows.find(r=>r.id===j.reversesId&&r.status==="posted"&&!r.reversedById&&!r.reversesId);if(!original||original.branchId!==j.branchId||j.date<original.date||JSON.stringify(j.lines)!==JSON.stringify(original.lines.map(l=>({accountId:l.accountId,debitPesewas:l.creditPesewas,creditPesewas:l.debitPesewas}))))throw new Error("Original journal changed or has already been reversed.");original.reversedById=j.id;}
 j.status="posted";j.postedBy=viewer.id;j.postedAt=new Date().toISOString();j.sourceReference=ref;
 state.audit.unshift({at:j.postedAt,actorId:viewer.id,action:"journal.post",detail:authorizationDetail(viewer,j.id)});
}
export function prepareJournalReversal(state:ControlState,viewer:Staff,p:Permission[],id:string,date:string,reference:string,reason:string){
 const original=state.journalDrafts?.find(j=>j.id===id&&j.status==="posted"&&!j.migrationOpening&&!j.reversesId&&!j.reversedById);
 if(!original||!journalScope(viewer,p,original.branchId)||reason.trim().length<8||date<original.date||state.journalDrafts?.some(j=>j.reversesId===id&&j.status!=="returned"))throw new Error("Choose an unreversed journal and a valid correction reason and date.");
 const j=createJournal(state,viewer,p,{branchId:original.branchId,date,reference,description:"Reversal: "+reason.trim(),lines:original.lines.map(l=>({accountId:l.accountId,debitPesewas:l.creditPesewas,creditPesewas:l.debitPesewas}))});j.reversesId=original.id;return j;
}
