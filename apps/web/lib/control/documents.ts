import {lateTermsLabel} from "./engine.ts";
import "server-only";
import {PDFDocument,StandardFonts,rgb,type PDFImage,type PDFFont} from "pdf-lib";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {qrcodegen} from "../vendor/qrcodegen";
import type {ControlState,Staff,Permission,Customer} from "./engine";
import {statusNames} from "./reporting";
import {loanScope,type Profile,type IssuedDocument,type TermsVersion,type completeness} from "./case-files";
import {servicingScope,datedSchedule,accountFor,outstanding,type Transaction,type ReleasePlan} from "./servicing";
import {contractualBalance,lateInterestDue} from "./late-interest";
import {activePayment} from "./loan-metrics";
import {STAFF_ORIGIN} from "../portal-origins";
const navy=rgb(.055,.15,.26), muted=rgb(.29,.37,.45), gold=rgb(.78,.56,.17), soft=rgb(.94,.96,.98), white=rgb(1,1,1);
const clean=(s:unknown)=>String(s??"").replace(/[^\x20-\x7e\n]/g," ").trim();
const cash=(n:number|undefined)=>n===undefined?"Not recorded":"GHS "+(n/100).toLocaleString("en-GH",{minimumFractionDigits:2,maximumFractionDigits:2});
const maskId=(s:string)=>s.slice(0,4)+"********"+s.slice(-3);
type Photo={mime:string;bytes:Buffer}|null;
async function brand(doc:PDFDocument){
 try{const svg=await readFile(join(process.cwd(),"public","logo-official.svg"),"utf8"),m=svg.match(/data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)/);if(m)return m[1]==="png"?await doc.embedPng(Buffer.from(m[2],"base64")):await doc.embedJpg(Buffer.from(m[2],"base64"));}catch{} return null;
}
async function image(doc:PDFDocument,photo:Photo){if(!photo)return null;try{return photo.mime==="image/png"?await doc.embedPng(photo.bytes):await doc.embedJpg(photo.bytes);}catch{return null;}}
function wrapped(text:string,font:PDFFont,size:number,width:number){
 const rows:string[]=[];for(const para of clean(text).split("\n")){let row="";for(const word of para.split(/\s+/)){let w=word;while(font.widthOfTextAtSize(w,size)>width){let i=1;while(i<w.length&&font.widthOfTextAtSize(w.slice(0,i+1),size)<=width)i++;if(row){rows.push(row);row="";}rows.push(w.slice(0,i));w=w.slice(i);}if(row&&font.widthOfTextAtSize(row+" "+w,size)>width){rows.push(row);row=w;}else row+=(row?" ":"")+w;}rows.push(row);}return rows;
}
async function layout(state:ControlState,title:string,reference:string,subtitle:string,qr?:string){
 const doc=await PDFDocument.create(),normal=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold),logo=await brand(doc);let page=doc.addPage([595,842]),y=0;
 const write=(value:string,x:number,yy:number,size=10,strong=false,color=navy)=>page.drawText(clean(value).replace(/\n/g," "),{x,y:yy,size,font:strong?bold:normal,color});
 const drawImage=(img:PDFImage,x:number,yy:number,w:number,h:number)=>{const scale=Math.min(w/img.width,h/img.height);page.drawImage(img,{x:x+(w-img.width*scale)/2,y:yy+(h-img.height*scale)/2,width:img.width*scale,height:img.height*scale});};
 function header(first:boolean){
  page.drawRectangle({x:0,y:752,width:595,height:90,color:navy});page.drawRectangle({x:0,y:749,width:595,height:3,color:gold});
  if(logo)drawImage(logo,32,768,65,58);
  const x=logo?111:36;const name=clean(state.organization.legalName||"Blue Spark Synergy Group");write(name.slice(0,60),x,804,15,true,white);write("BLUE SPARK  /  CREDIT SERVICES",x,786,8,false,white);write(reference,36,730,9,true,muted);
  if(first&&qr){const code=qrcodegen.QrCode.encodeText(qr,qrcodegen.QrCode.Ecc.MEDIUM),size=82,unit=size/(code.size+8),xx=476,yy=646;page.drawRectangle({x:xx,y:yy,width:size,height:size,color:white});for(let r=0;r<code.size;r++)for(let c=0;c<code.size;c++)if(code.getModule(c,r))page.drawRectangle({x:xx+(c+4)*unit,y:yy+(code.size+3-r)*unit,width:unit+.025,height:unit+.025,color:navy});write("Scan to verify",484,635,8,false,muted);}
  y=704;write(title,36,y,23,true);y-=20;for(const row of wrapped(subtitle,normal,10,first&&qr?425:520)){write(row,36,y,10,false,muted);y-=14;}y=Math.min(y-10,first&&qr?620:y-10);
 }
 header(true);
 function ensure(height:number){if(y-height<60){page=doc.addPage([595,842]);header(false);}}
 function section(t:string){ensure(36);y-=8;page.drawRectangle({x:36,y:y-6,width:523,height:23,color:soft});write(t,45,y+2,10,true);y-=29;}
 function line(t:string,strong=false){const f=strong?bold:normal;for(const row of wrapped(t,f,10,523)){ensure(16);write(row,36,y,10,strong);y-=15;}}
 function pair(label:string,val:string){const rows=wrapped(val,normal,10,335);ensure(Math.max(20,rows.length*15));write(label,36,y,9,true,muted);rows.forEach((r,i)=>write(r,204,y-i*15,10));y-=Math.max(19,rows.length*15+3);}
 function photoBlock(img:PDFImage|null,name:string,details:string[]){ensure(102);if(img){page.drawRectangle({x:36,y:y-81,width:77,height:86,color:soft});drawImage(img,40,y-77,69,78);}const x=img?126:36;write(name.slice(0,70),x,y,14,true);y-=18;for(const d of details){for(const r of wrapped(d,normal,10,559-x)){write(r,x,y,10,false,muted);y-=14;}}y-=img?Math.max(10,85-(18+details.length*14)):8;}
 function schedule(rows:{number:number;principalPesewas:number;interestPesewas:number;paymentPesewas:number;principalBalancePesewas:number}[],dates?:string[]){
  section(dates?"DATED REPAYMENT SCHEDULE":"REPAYMENT SCHEDULE  /  DATES TO BE SET ON RELEASE");
  const heads=()=>{ensure(27);page.drawRectangle({x:36,y:y-6,width:523,height:23,color:navy});[dates?"Due date":"No.","Principal","Interest","Payment","Balance"].forEach((h,i)=>write(h,[43,103,213,325,444][i],y+1,9,true,white));y-=25;};heads();
  for(const r of rows){if(y<79){ensure(36);heads();}if(r.number%2===0)page.drawRectangle({x:36,y:y-5,width:523,height:19,color:soft});[dates?.[r.number-1]||String(r.number),cash(r.principalPesewas),cash(r.interestPesewas),cash(r.paymentPesewas),cash(r.principalBalancePesewas)].forEach((v,i)=>write(v,[43,103,213,325,444][i],y,8.5,i===3));y-=19;}
 }
 function signature(dated=false){ensure(93);section("ACKNOWLEDGEMENT & SIGNATURES");line(dated?"Confirm the dated schedule, actual disclosure and all terms before signing.":"Unsigned proposal. Sign only after final disclosure and dates are confirmed.");y-=28;page.drawLine({start:{x:36,y},end:{x:276,y},thickness:.7,color:muted});page.drawLine({start:{x:318,y},end:{x:559,y},thickness:.7,color:muted});write("Borrower / date",36,y-15,9);write("Authorized company officer / date",318,y-15,9);y-=35;}
 async function finish(){doc.getPages().forEach((p,i)=>{p.drawLine({start:{x:36,y:50},end:{x:559,y:50},thickness:.6,color:gold});p.drawText(clean(reference+" | "+(i+1)+" / "+doc.getPageCount()),{x:36,y:35,size:8,font:normal,color:muted});});return doc.save();}
 return {doc,section,line,pair,photoBlock,schedule,signature,finish};
}
export async function applicationDocument(state:ControlState,viewer:Staff,permissions:Permission[],id:string,kind:string,issued:IssuedDocument,profile:Profile|null,photo:Photo,terms?:TermsVersion,plan?:ReleasePlan){
 const a=(kind==="dated-agreement"||kind==="disclosure"?servicingScope:loanScope)(state,viewer,permissions,id),customer=state.customers.find(c=>c.id===a.customerId);
 const title=({acknowledgement:"Application acknowledgement",schedule:"Repayment schedule",disclosure:"Pre-agreement disclosure",agreement:"Proposed loan agreement","dated-agreement":"Dated loan agreement"} as Record<string,string>)[kind];
 if(!title||kind!=="acknowledgement"&&!a.price?.schedule?.length)throw new Error("Verified schedule required.");
 const l=await layout(state,title,issued.id,"Generated "+issued.issuedAt.slice(0,10)+"  |  "+statusNames[a.status]+"  |  NOT A PAYMENT RECEIPT",STAFF_ORIGIN+"/verify/"+issued.token);
 l.photoBlock(await image(l.doc,photo),customer?.name||"Customer",[customer?"Mobile: "+customer.phone.slice(0,6)+"****"+customer.phone.slice(-3):"",profile?"Ghana Card: "+maskId(profile.ghanaCard):"Identity details pending","Branch: "+(state.branches.find(b=>b.id===a.branchId)?.name||"Branch")]);
 if(plan){l.pair("Planned release date",plan.releaseDate);l.pair("Release plan",plan.id);}
 l.section("CREDIT SUMMARY");l.pair("Loan file",a.id);l.pair("Product",a.policy?.name||"Loan product");l.pair("Purpose",a.purpose);l.pair("Term / frequency",a.termMonths+" months / "+(a.policy?.frequency||"Unrecorded"));l.pair("Principal",cash(a.principalPesewas));l.pair("Interest",cash(a.interestPesewas));l.pair("Interest method / rate",a.policy?[a.policy.method,a.policy.annualRatePercent+"%",a.policy.rateBasis==="ANNUAL"?"per year":"for term"].join(" / "):"Unavailable");l.pair("Processing fee",cash(a.feePesewas));l.pair("Refundable collateral",cash(a.price?.collateralPesewas));l.pair("Risk charge",cash(a.price?.riskPremiumPesewas));l.pair("Proposed net proceeds",cash(a.price?.netBeforeOldLoanPesewas));l.pair("Total contractual repayment",cash(a.repaymentPesewas));l.pair("Maximum instalment",cash(a.price?.instalmentPesewas));l.pair("Total interest and fees",cash(a.price?.totalCostPesewas));l.pair("Illustrative annual cash-flow cost",a.price?.effectiveAnnualRatePercent==null?"Not available":a.price.effectiveAnnualRatePercent+"% (not regulated APR)");
 if(a.policy){l.section("LOAN CONDITIONS");l.pair("Grace period",a.policy.graceDays+" days");l.pair("Overdue terms",lateTermsLabel(a.policy));if(a.policy.lateInterestBasis==="OVERDUE_PRINCIPAL"&&Number(a.policy.lateAnnualRatePercent)>0)l.line(a.policy.lateMode==="ONCE"?"One charge on the unpaid principal of each overdue instalment on the first day after grace. No compounding.":a.policy.lateMode==="RECURRING"?"A charge on unpaid overdue principal after each full repeat period beyond grace. No compounding.":"After grace: unpaid overdue principal x annual late rate x elapsed days / 365. No compounding.",true);l.pair("Partial payments",a.policy.allowPartial?"Allowed":"Full instalments required");l.pair("Allocation",a.policy.allocationOrder.join(" / "));l.pair("Early settlement",a.policy.earlySettlement.replace(/_/g," "));l.pair("Surplus handling",a.policy.surplus.replace(/_/g," "));}
 l.section("RESPONSIBILITY");l.pair("Prepared by",state.staff.find(s=>s.id===a.originatedBy)?.name||"Staff");l.pair("Reviewed by",state.staff.find(s=>s.id===a.reviewedBy)?.name||"Pending");l.pair("Decided by",state.staff.find(s=>s.id===a.decidedBy)?.name||"Pending");l.line(plan?"The schedule is based on the planned release date. If this date changes, issue and sign a new agreement. This agreement alone does not confirm payment.":"The figures are the stored loan-file quotation. This document does not confirm release or payment. Final dated schedule and regulated disclosures must be confirmed before execution.",true);
 if(kind!=="acknowledgement"&&a.price)l.schedule(a.price.schedule,plan?datedSchedule(a,plan.releaseDate,plan.firstDueDate).map(r=>r.date):undefined);
 if(["disclosure","agreement","dated-agreement"].includes(kind)&&terms){l.section("AGREEMENT TERMS  /  VERSION "+terms.version);l.line(terms.title,true);for(const para of terms.text.split("\n\n")){l.line(para);l.line(" ");}l.signature(!!plan);}
 return l.finish();
}
export async function customerKycDocument(state:ControlState,c:Customer,p:Profile,photo:Photo,complete:ReturnType<typeof completeness>,staff:Staff){
 const l=await layout(state,"Customer KYC record","KYC-"+c.id.slice(0,12).toUpperCase(),"PRIVATE / AUTHORIZED STAFF ONLY  |  "+new Date().toISOString().slice(0,10));
 l.photoBlock(await image(l.doc,photo),c.name,["Mobile: "+c.phone,"Branch: "+(state.branches.find(b=>b.id===c.branchId)?.name||"")]);l.section("IDENTITY & CONTACT");l.pair("Date of birth",p.dateOfBirth);l.pair("Ghana Card (masked)",maskId(p.ghanaCard));l.pair("Residential address",p.address);l.pair("Digital address",p.digitalAddress||"Not supplied");l.pair("Evidence status",state.customerPortal?.kyc.some(k=>k.customerId===c.id&&k.status==="verified"&&k.method==="authorized_biometric")?"Authorized biometric reference recorded":"Pending authorized biometric verification");l.section("EMPLOYMENT & DECLARED FINANCES");l.pair("Employment",p.employment);l.pair("Business / employer",p.employer||"Not supplied");l.pair("Occupation / income source",p.occupation);l.pair("Monthly income",cash(p.monthlyIncomePesewas));l.pair("Monthly debt",cash(p.monthlyDebtPesewas));l.pair("Monthly living expenses",cash(p.monthlyExpensesPesewas));l.pair("Next of kin",p.nextOfKinName||"Not supplied");l.pair("Next of kin phone",p.nextOfKinPhone||"Not supplied");l.section("EVIDENCE REGISTER");for(const r of complete.required)l.pair(r.label,r.ready?"Collected":"Outstanding");for(const file of complete.files)l.line(file.kind+" | "+file.createdAt.slice(0,10)+" | "+Math.ceil(file.size/1024)+" KB");l.line("Evidence collection is not Ghana Card or facial authentication. Printed by "+staff.name+".",true);return l.finish();
}

export async function transactionReceipt(state:ControlState,t:Transaction,issued:IssuedDocument){
 if(t.status!=="posted"||!t.reviewedAt||!t.reviewedBy||(!t.lines?.length&&t.source!=="legacy_import"))throw new Error("Only confirmed transactions have records.");
 const a=accountFor(state,t.applicationId);if(!a)throw new Error("Loan account unavailable.");
 const c=state.customers.find(c=>c.id===a.customerId);
 const title=t.source==="legacy_import"?"Historical payment record":t.kind==="payment"?"Payment receipt":t.kind==="release"?"Disbursement acknowledgement":t.kind==="reversal"?"Transaction reversal voucher":"Collateral refund receipt";
 const l=await layout(state,title,issued.id,(t.source==="legacy_import"?"Imported payment history | ":"Confirmed external transaction | ")+t.date,STAFF_ORIGIN+"/verify/"+issued.token);
 l.section("TRANSACTION DETAILS");l.pair("Customer",c?.name||"Customer");l.pair("Branch",state.branches.find(b=>b.id===a.branchId)?.name||"Branch");l.pair("Loan reference",a.id);l.pair("Transaction reference",t.id);l.pair(t.source==="legacy_import"?"Migration reference":"External reference",t.reference);l.pair("Method",t.source==="legacy_import"?"Not recorded in source":t.method.toUpperCase());l.pair("Date",t.date);l.pair("Confirmed amount",cash(t.amountPesewas));
 if(t.kind==="reversal"){l.pair("Original transaction",t.reversesId||"");l.pair("Correction reason",t.correctionReason||"");}
 if(t.reversedByTransactionId)l.line("This transaction was subsequently reversed. See correction "+t.reversedByTransactionId+".",true);
 if(t.kind==="payment"){l.pair("Principal allocated",cash(t.principalPesewas));l.pair("Interest allocated",cash(t.interestPesewas));l.pair("Late interest allocated",cash(t.lateInterestPesewas||0));}
 if(t.kind==="release"){l.pair("Contract principal",cash(a.principalPesewas));l.pair("Collateral held",cash(a.collateralHeldPesewas));}
 l.pair("Total balance after transaction",cash(t.balanceAfterPesewas));l.section("AUTHORIZATION");l.pair("Recorded by",state.staff.find(s=>s.id===t.createdBy)?.name||"Staff");l.pair("Confirmed by",state.staff.find(s=>s.id===t.reviewedBy)?.name||"Staff");l.pair("Confirmed on",t.reviewedAt.slice(0,10));l.line(t.source==="legacy_import"?"This record reproduces historical payment data supplied by the institution. It is not an original cash or bank receipt.": "This document records a confirmed external transaction. Verify its QR code and original PDF fingerprint.",true);
 return l.finish();
}
export async function accountStatement(state:ControlState,applicationId:string,issued:IssuedDocument){
 const a=accountFor(state,applicationId);if(!a)throw new Error("Loan account unavailable.");
 const c=state.customers.find(c=>c.id===a.customerId),l=await layout(state,"Loan account statement",issued.id,"Statement as at "+issued.issuedAt.slice(0,10),STAFF_ORIGIN+"/verify/"+issued.token);
 l.section("ACCOUNT SUMMARY");l.pair("Customer",c?.name||"Customer");l.pair("Loan reference",a.id);l.pair("Release date",a.releaseDate);l.pair("Net proceeds",a.legacy&&!a.legacy.netReceivedKnown?"Not verified":cash(a.receivedPesewas));if(a.legacy){l.pair("Source contract rate",a.legacy.sourceRate);l.pair("Record type","Imported historical loan");l.pair("Processing fee",a.legacy.processingFeePesewas==null?"Not recorded":cash(a.legacy.processingFeePesewas));l.pair("Previous-loan credit",a.legacy.priorLoanCreditPesewas==null?"Not recorded":cash(a.legacy.priorLoanCreditPesewas));if(a.legacy.lienExempt)l.pair("Cash collateral","Exempted");}l.pair("Contract repayment",cash(a.totalRepaymentPesewas));l.pair("Repayments received",cash((state.servicing?.transactions||[]).filter(t=>t.applicationId===applicationId&&activePayment(t)).reduce((n,t)=>n+t.amountPesewas,0)));l.pair("Remaining contract balance",cash(contractualBalance(a)));l.pair("Late interest due",cash(lateInterestDue(a)));l.pair("Total remaining balance",cash(outstanding(a)));l.pair("Collateral remaining",cash(a.collateralHeldPesewas-a.collateralReturnedPesewas));l.pair("Balance less held collateral (reference only)",cash(Math.max(0,outstanding(a)-(a.collateralHeldPesewas-a.collateralReturnedPesewas))));
 l.section("PAYMENT HISTORY");for(const t of state.servicing?.transactions.filter(t=>t.applicationId===applicationId&&t.status==="posted")||[]){l.line(t.date+" | "+t.kind.replace(/_/g," ")+(t.source==="legacy_import"?" (historical)":"")+(t.reversedByTransactionId?" (reversed)":"")+" | "+cash(t.amountPesewas)+" | "+t.reference);l.line("Balance after: "+cash(t.balanceAfterPesewas)+(t.reversesId?" | Reverses "+t.reversesId:""));}
 l.section("INSTALMENTS");for(const r of a.dues)l.pair(r.date+" | #"+r.number,cash(r.paymentPesewas)+" due / "+cash(r.principalPaid+r.interestPaid)+" paid / "+cash(r.paymentPesewas-r.principalPaid-r.interestPaid)+" remaining");l.line("Only confirmed transactions are included. Pending items are excluded.");return l.finish();
}

