import "server-only";
import {PDFDocument,StandardFonts,rgb} from "pdf-lib";
import type {ControlState,Staff,Permission} from "./engine";
import {scopeFor,statusNames} from "./reporting";

export async function applicationDocument(state:ControlState,viewer:Staff,permissions:Permission[],id:string,kind:string){
 if(!permissions.some(p=>["lending.originate","lending.branch_review","lending.head_office"].includes(p)))throw new Error("Loan file access required.");
 const a=state.applications.find(x=>x.id===id&&scopeFor(viewer,permissions)(x.branchId)&&(!permissions.includes("lending.originate")||permissions.includes("lending.branch_review")||permissions.includes("lending.head_office")||x.originatedBy===viewer.id));
 if(!a||!["acknowledgement","schedule"].includes(kind))throw new Error("Document unavailable.");
 if(kind==="schedule"&&!a.price?.schedule?.length)throw new Error("A verified repayment schedule is required.");
 const doc=await PDFDocument.create(), normal=await doc.embedFont(StandardFonts.Helvetica), bold=await doc.embedFont(StandardFonts.HelveticaBold);
 const navy=rgb(.05,.16,.29),muted=rgb(.31,.38,.46),gold=rgb(.77,.57,.18);
 const clean=(s:unknown)=>String(s??"").replace(/[^\x20-\x7e]/g," ").slice(0,130);
 const cash=(n:number|undefined)=>n===undefined?"Not recorded":"GHS "+(n/100).toFixed(2);
 let page=doc.addPage([595,842]),y=0;
 function line(value:string,size=11,strong=false){page.drawText(clean(value),{x:42,y,size,font:strong?bold:normal,color:navy,maxWidth:511});y-=size+10;}
 function header(){
  page.drawRectangle({x:0,y:765,width:595,height:77,color:navy});
  page.drawText("BLUE SPARK SYNERGY GROUP",{x:42,y:800,font:bold,size:17,color:rgb(1,1,1)});
  page.drawRectangle({x:42,y:779,width:85,height:3,color:gold});
  y=736;line(kind==="schedule"?"Repayment schedule":"Application acknowledgement",21,true);
  line("File: "+a!.id,10);line("Status: "+statusNames[a!.status],11,true);
  line("NOT a payment receipt. Funds have not been released.",10,true);y-=10;
 }
 header();
 line("Customer: "+(state.customers.find(c=>c.id===a.customerId)?.name||"Customer"));
 line("Branch: "+(state.branches.find(b=>b.id===a.branchId)?.name||"Branch"));
 line("Product: "+(a.policy?.name||state.products.find(p=>p.id===a.productId)?.name||"Loan product"));
 line("Principal: "+cash(a.principalPesewas));line("Interest: "+cash(a.interestPesewas));line("Processing fee: "+cash(a.feePesewas));
 line("Refundable collateral held: "+cash(a.price?.collateralPesewas));line("Net cash to customer: "+cash(a.price?.netBeforeOldLoanPesewas));line("Total repayment: "+cash(a.repaymentPesewas),13,true);
 if(kind==="schedule") {
  const headings=()=>{page.drawRectangle({x:42,y:y-8,width:511,height:28,color:rgb(.91,.94,.97)});["No.","Principal","Interest","Payment","Balance"].forEach((x,i)=>page.drawText(x,{x:47+i*100,y,font:bold,size:10,color:navy}));y-=32;};
  headings();
  for(const row of a.price!.schedule){if(y<72){page=doc.addPage([595,842]);header();headings();}const vals=[String(row.number),cash(row.principalPesewas),cash(row.interestPesewas),cash(row.paymentPesewas),cash(row.principalBalancePesewas)];vals.forEach((x,i)=>page.drawText(x,{x:47+i*100,y,font:normal,size:9,color:navy}));y-=19;}
 }
 doc.getPages().forEach((p,i)=>p.drawText("Generated "+new Date().toISOString().slice(0,10)+" | Page "+(i+1)+" of "+doc.getPageCount(),{x:42,y:30,size:9,font:normal,color:muted}));
 return doc.save();
}
