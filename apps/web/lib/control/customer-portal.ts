import {confirmedPendingBalances} from "./legacy-balance.ts";
import {loanTypes,activeBusinessPolicy,lateTermsLabel} from "./engine.ts";
import {createHmac,randomBytes,randomInt,timingSafeEqual} from "node:crypto";
import type {ControlState, Customer, Staff, Permission} from "./engine";
import {requestCeiling,type RepeatLoanPolicy} from "./credit-history.ts";
import {activePayment,accountMetrics} from "./loan-metrics.ts";
export type PortalAccount={customerId:string;pinHash:string;pinVersion?:2;failed:number;lockedUntil:number;createdAt:number;version:string};
export type Challenge={id:string;phone:string;source:string;issuedAt:number;expiresAt:number;hash:string;attempts:number;status:"sending"|"sent"|"failed"|"verified"|"used";proofHash?:string;intent:"activate"|"reset"};
export type PortalSession={customerId:string;hash:string;expiresAt:number;version:string};
export type LoanRequest={id:string;customerId:string;productId:string;principalPesewas:number;termMonths:number;purpose:string;createdAt:string;status:"new"|"reviewing"|"needs_info"|"declined"|"linked"|"withdrawn";assignedTo?:string;applicationId?:string;note?:string};
export type SupportMessage={id:string;customerId:string;sender:"customer"|"staff";staffId?:string;text:string;at:string;readByCustomer:boolean;readByStaff:boolean};
export type KycCase={customerId:string;requestedAt:string;status:"requested"|"reviewing"|"verified"|"returned";reference?:string;method?:"authorized_biometric";verifiedBy?:string;verifiedAt?:string;directAdministrator?:boolean;note?:string};
export type PortalData={onboardingCommissionedAt?:string;accounts:PortalAccount[];challenges:Challenge[];sessions:PortalSession[];requests:LoanRequest[];messages:SupportMessage[];kyc:KycCase[];allowNew:boolean;enabled:boolean;firstLoanLimitPesewas?:number;repeatLoanPolicy?:RepeatLoanPolicy;rateAttempts:{key:string;at:number}[];recentNonces:{id:string;at:number}[]};
export function portal(state:ControlState):PortalData {
 return state.customerPortal??=( {accounts:[],challenges:[],sessions:[],requests:[],messages:[],kyc:[],allowNew:false,enabled:false,rateAttempts:[],recentNonces:[]} );
}
export const token=()=>randomBytes(32).toString("base64url");
export const otp=()=>String(randomInt(0,1000000)).padStart(6,"0");
export function digest(key:Buffer,value:string){return createHmac("sha256",key).update(value).digest("hex");}
export function equal(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
export const validPin=(p:string)=>/^\d{4}$/.test(p)&&!/^([0-9])\1{3}$/.test(p)&&!["1234","4321","0123","3210","2345","3456","4567","5678","6789","9876","8765","7654","6543","5432","1212","1122","2580","0852","2026","2025"].includes(p);
export const pinSecret=(key:Buffer,pin:string)=>digest(key,"customer-pin-v2:"+pin);
export function accountBound(state:ControlState,c:Customer){return !!(c.portalBindingVerifiedAt||c.portalPhoneConfirmedAt||c.portalMigrationAuthorizedAt||c.createdBy==="self-service"&&c.privacyConsentAt&&portal(state).accounts.some(a=>a.customerId===c.id));}
export function confirmRegisteredPhone(state:ControlState,c:Customer,staffId:string,confirmed:boolean){
 if(!confirmed||!c.active||c.portalBlocked||c.id.startsWith("bs-test-v1-")||!c.privacyConsentAt)throw new Error("Confirm the customer identity, number ownership and customer consent in person.");
 if(c.portalPhoneConfirmedAt||c.portalBindingVerifiedAt)return;
 c.portalPhoneConfirmedAt=new Date().toISOString();c.portalPhoneConfirmedBy=staffId;record(state,staffId,"portal.phone_confirmed",c.id);
}
export function maySelfApply(state:ControlState,c:Customer){
 return c.createdBy==="self-service"&&!c.portalPhoneConfirmedAt&&!state.applications.some(a=>a.customerId===c.id)&&portal(state).allowNew;
}
export function limitPortal(data:PortalData,key:string,now:number,max:number,windowMs:number){
 data.rateAttempts=data.rateAttempts.filter(x=>x.at>now-86400000);
 if(data.rateAttempts.length>=30000||data.rateAttempts.filter(x=>x.key===key&&x.at>now-windowMs).length>=max)return false;
 data.rateAttempts.push({key,at:now});return true;
}
export function reserveOtp(data:PortalData,phone:string,source:string,intent:Challenge["intent"],code:string,key:Buffer,now:number){
 data.challenges=data.challenges.filter(c=>c.issuedAt>now-86400000);
 if(data.challenges.length>=10000||data.challenges.filter(c=>c.phone===phone).length>=5||data.challenges.filter(c=>c.source===source).length>=20||data.challenges.some(c=>c.phone===phone&&now-c.issuedAt<60000))return null;
 const id=token();const challenge:Challenge={id,phone,source,intent,issuedAt:now,expiresAt:now+300000,hash:digest(key,id+":"+code),attempts:0,status:"sending"};
 data.challenges.push(challenge);return challenge;
}
export function finishOtp(data:PortalData,id:string,accepted:boolean,now:number){
 const c=data.challenges.find(c=>c.id===id&&c.status==="sending");if(!c)return false;
 c.status=accepted&&now<c.expiresAt?"sent":"failed";if(c.status==="failed")c.hash="";return c.status==="sent";
}
export function verifyOtp(data:PortalData,id:string,code:string,key:Buffer,now:number){
 const c=data.challenges.find(c=>c.id===id&&c.status==="sent");if(!c||c.expiresAt<=now||c.attempts>=5)return null;
 c.attempts++;if(!equal(c.hash,digest(key,id+":"+code))){if(c.attempts>=5){c.hash="";c.status="failed";}return null;}
 c.status="verified";c.hash="";const proof=token();c.proofHash=digest(key,proof);c.expiresAt=now+600000;return {challenge:c,proof};
}
export function findProof(data:PortalData,id:string,proof:string,key:Buffer,now:number){
 return data.challenges.find(c=>c.id===id&&c.status==="verified"&&c.expiresAt>now&&!!c.proofHash&&equal(c.proofHash,digest(key,proof)));
}
export function newSession(data:PortalData,account:PortalAccount,key:Buffer,now:number){
 data.sessions=data.sessions.filter(s=>s.expiresAt>now&&s.customerId!==account.customerId);
 const raw=token();data.sessions.push({customerId:account.customerId,hash:digest(key,raw),version:account.version,expiresAt:now+30*60000});return raw;
}
export function authenticate(state:ControlState,raw:string,key:Buffer,now:number):Customer|undefined{
 if(!raw||raw.length>100)return;
 const data=portal(state);const hash=digest(key,raw);const session=data.sessions.find(s=>equal(s.hash,hash)&&s.expiresAt>now);
 if(!session||!data.accounts.some(a=>a.customerId===session.customerId&&a.version===session.version))return;
 return state.customers.find(c=>c.id===session.customerId&&c.active&&!c.portalBlocked);
}
export function accountSetup(state:ControlState,challenge:Challenge,pinHash:string,details:{name:string;branchId:string;consent:boolean},now:number){
 const data=portal(state);
 if(challenge.status!=="verified"||challenge.expiresAt<=now||!challenge.proofHash||!data.challenges.includes(challenge))throw new Error("Verification is invalid or expired.");
 const matches=state.customers.filter(c=>c.phone===challenge.phone);
 if(!matches.length&&state.customers.some(c=>c.alternatePhone===challenge.phone))throw Error("Contact Blue Spark to confirm your account.");
 let customer=matches.find(c=>c.active);
 if(matches.length>1||matches.length&&(!customer||customer.portalBlocked))throw new Error("Contact Blue Spark to confirm your account.");
 if(customer){
  // A pre-existing record must be bound to this phone by an authorized staff member using verified evidence.
  if(!accountBound(state,customer))throw new Error("Contact Blue Spark to confirm your identity before activating this account.");
 }else{
  if(challenge.intent!=="activate"||!data.allowNew)throw new Error("New registration is not available.");
  const name=details.name.trim().replace(/\s+/g," ");if(name.length<3||name.length>80||!details.consent)throw new Error("Enter your name and accept the privacy notice.");
  if(!state.branches.some(b=>b.id===details.branchId&&b.active&&!b.id.startsWith("bs-test-v1-")))throw new Error("Choose an active branch.");
  customer={id:crypto.randomUUID(),name,phone:challenge.phone,branchId:details.branchId,active:true,createdBy:"self-service",registeredAt:new Date(now).toISOString(),privacyConsentAt:new Date(now).toISOString()};
  state.customers.push(customer);
 }
 if(!details.consent&&challenge.intent==="activate")throw new Error("Accept the account privacy notice.");
 let account=data.accounts.find(a=>a.customerId===customer!.id);
 if(challenge.intent==="reset"&&!account)throw new Error("No account PIN exists. Use first-time activation.");
 if(account&&challenge.intent!=="reset")throw new Error("An account already has a PIN. Sign in or choose reset PIN.");
 if(!account){if(customer.portalMigrationAuthorizedAt&&details.consent)customer.privacyConsentAt=new Date(now).toISOString();account={customerId:customer.id,pinHash,pinVersion:2,failed:0,lockedUntil:0,createdAt:now,version:token()};data.accounts.push(account);}
 else Object.assign(account,{pinHash,pinVersion:2,failed:0,lockedUntil:0,version:token()});
 challenge.status="used";challenge.proofHash="";record(state,customer.id,"portal.account","Customer PIN established");return account;
}
export function record(state:ControlState,actorId:string,action:string,detail:string){state.audit.unshift({at:new Date().toISOString(),actorId,action,detail});}
export function customerView(state:ControlState,customer:Customer){
 const data=portal(state);const own=state.applications.filter(a=>a.customerId===customer.id);
 const loanAccounts=(state.servicing?.accounts||[]).filter(a=>a.customerId===customer.id&&own.some(f=>f.id===a.applicationId)).map(a=>{const metrics=accountMetrics(a);const dues=a.dues.map(d=>({number:d.number,date:d.date,amount:d.paymentPesewas,paid:d.principalPaid+d.interestPaid,balance:d.paymentPesewas-d.principalPaid-d.interestPaid}));const transactions=(state.servicing?.transactions||[]).filter(t=>t.applicationId===a.applicationId&&t.status==="posted");const terms=own.find(f=>f.id===a.applicationId)?.policy;return {id:a.id,applicationId:a.applicationId,product:terms?.name||"Loan",rate:a.legacy?a.legacy.sourceRate:own.find(f=>f.id===a.applicationId)?.loanTerms?.monthlyFlatRatePercent?own.find(f=>f.id===a.applicationId)!.loanTerms!.monthlyFlatRatePercent+"% per month (flat)":terms?terms.annualRatePercent+"% "+(terms.rateBasis==="ANNUAL"?"per year":"for the entire duration"):null,overdueTerms:terms?lateTermsLabel(terms):null,releaseDate:a.releaseDate,received:a.legacy&&!a.legacy.netReceivedKnown?null:a.receivedPesewas,legacyImported:!!a.legacy,processingFee:a.legacy?.processingFeePesewas??null,priorLoanCredit:a.legacy?.priorLoanCreditPesewas??null,lienExempt:!!a.legacy?.lienExempt,total:a.totalRepaymentPesewas,balance:metrics.totalDue,contractBalance:metrics.balance,lateInterest:metrics.lateInterest,paid:transactions.filter(activePayment).reduce((sum,t)=>sum+t.amountPesewas,0),collateral:a.collateralHeldPesewas-a.collateralReturnedPesewas,dues,nextDue:dues.find(d=>d.balance>0),metrics,payments:transactions.filter(t=>t.kind==="payment"||t.kind==="reversal"&&transactions.some(original=>original.id===t.reversesId&&original.kind==="payment")).map(t=>({id:t.id,date:t.date,amount:t.amountPesewas,lateInterest:t.lateInterestPesewas||0,kind:t.kind,historical:t.source==="legacy_import",reversed:!!t.reversedByTransactionId})),paymentCount:transactions.filter(activePayment).length,documents:(state.caseData?.issued||[]).filter(d=>d.customerId===customer.id&&d.applicationId===a.applicationId&&(d.kind==="statement"||d.kind==="receipt"&&transactions.some(t=>t.id===d.transactionId))).map(d=>({id:d.id,kind:d.kind,issuedAt:d.issuedAt,reversed:d.kind==="receipt"&&transactions.some(t=>t.id===d.transactionId&&!!t.reversedByTransactionId)}))};});
 const pendingConfirmed=confirmedPendingBalances(state).filter(a=>a.customerId===customer.id).map(a=>({id:a.reference,total:a.total,paid:a.paid,balance:a.balance,confirmedAt:a.confirmedAt}));
 const payments=loanAccounts.reduce((n,a)=>n+a.paymentCount,0),eligibility=requestCeiling(state,customer.id),policy=activeBusinessPolicy(state);
 const active=pendingConfirmed.length>0||own.some(a=>["submitted","recommended","approved"].includes(a.status)&&!loanAccounts.some(ac=>ac.applicationId===a.id&&ac.balance===0))||data.requests.some(r=>r.customerId===customer.id&&["new","reviewing","needs_info"].includes(r.status));
 return {customer:{name:customer.name,branch:state.branches.find(b=>b.id===customer.branchId)?.name||"",phone:customer.phone,smsServiceConsent:!!customer.smsServiceConsentAt,kyc:(data.kyc.find(k=>k.customerId===customer.id)?.status==="verified"&&!data.kyc.some(k=>k.customerId===customer.id&&k.method==="authorized_biometric"))?"reviewing":data.kyc.find(k=>k.customerId===customer.id)?.status||"not_started"},
 canSelfApply:maySelfApply(state,customer),firstLoanLimitPesewas:eligibility.ceilingPesewas,eligibility,products:policy?loanTypes(state).map(t=>({id:t.id,name:t.name,minPrincipalPesewas:policy.minPrincipalPesewas,maxPrincipalPesewas:policy.maxPrincipalPesewas,minTermMonths:policy.minTermMonths,maxTermMonths:policy.maxTermMonths})):[],
 requests:data.requests.filter(r=>r.customerId===customer.id).map(({assignedTo,...r})=>r),
 applications:own.filter(a=>a.status!=="draft").map(a=>({id:a.id,status:a.status,principalPesewas:a.principalPesewas,repaymentPesewas:a.repaymentPesewas,receivedPesewas:a.legacyImported?(state.servicing?.accounts.find(ac=>ac.applicationId===a.id)?.legacy?.netReceivedKnown?state.servicing?.accounts.find(ac=>ac.applicationId===a.id)?.receivedPesewas??null:null):a.price?.netBeforeOldLoanPesewas??null,createdAt:a.createdAt,product:a.policy?.name||loanTypes(state).find(t=>t.id===a.productId)?.name||state.products.find(p=>p.id===a.productId)?.name||"Loan",rate:a.policy?a.policy.annualRatePercent+"% "+(a.policy.rateBasis==="ANNUAL"?"per year":"for the entire duration"):null,overdueTerms:a.policy?lateTermsLabel(a.policy):null,schedule:a.price?.schedule||[]})),
 messages:data.messages.filter(m=>m.customerId===customer.id).map(({staffId,...m})=>m),loanAccounts,pendingConfirmed,activeRequest:active,score:{status:payments||pendingConfirmed.length?"recorded_history":"insufficient_history",totalPaidPesewas:loanAccounts.reduce((n,a)=>n+a.paid,0)+pendingConfirmed.reduce((n,a)=>n+a.paid,0),paidInstalments:loanAccounts.reduce((n,a)=>n+a.metrics.paidInstalments,0),overduePesewas:loanAccounts.reduce((n,a)=>n+a.metrics.overdue+a.metrics.lateInterest,0),message:pendingConfirmed.length?"Confirmed historical balance; instalment dates are under review.":payments?payments+" confirmed repayment"+(payments===1?"":"s")+" recorded. Credit eligibility is reviewed by staff.":"Repayment history will be available after verified payments are recorded."},financialPosting:process.env.REAL_CUSTOMER_DATA_ENABLED==="true"&&(process.env.FINANCIAL_POSTING_ENABLED==="true"||process.env.BLUE_SPARK_LOAN_RECORDING_ENABLED==="true")};
}
export function requestLoan(state:ControlState,c:Customer,input:Record<string,unknown>){
 const data=portal(state);if(!maySelfApply(state,c))throw new Error("Your loan officer prepares loan files for registered customers. Contact support to request a new loan.");
 // This is an initial enquiry only; the staff loan submission still requires independent verified identity, complete evidence, and approval.
 if(customerView(state,c).activeRequest)throw new Error("Resolve your current application before applying again.");
 const policy=activeBusinessPolicy(state);
 const type=loanTypes(state).find(t=>t.id===input.productId);
 const product=type&&policy?{...type,minPrincipalPesewas:policy.minPrincipalPesewas,maxPrincipalPesewas:policy.maxPrincipalPesewas,minTermMonths:policy.minTermMonths,maxTermMonths:policy.maxTermMonths}:state.products.find(p=>p.id===input.productId&&p.status==="approved"&&p.pricingVerified&&!p.id.startsWith("bs-test-v1-"));
 const firstLimit=requestCeiling(state,c.id).ceilingPesewas;
 const amount=Number(input.principalPesewas),term=Number(input.termMonths),purpose=String(input.purpose||"").trim();
 if(!Number.isSafeInteger(amount)||amount<=0||!Number.isInteger(term)||term<1||term>120||purpose.length<3||purpose.length>140)throw new Error("Choose a valid requested amount, term and purpose.");
 if(input.productId&&(!product||!policy||!firstLimit||amount<Math.max(product.minPrincipalPesewas,policy.minPrincipalPesewas)||amount>Math.min(product.maxPrincipalPesewas,policy.maxPrincipalPesewas,firstLimit)||term<Math.max(product.minTermMonths,policy.minTermMonths)||term>Math.min(product.maxTermMonths,policy.maxTermMonths)))throw new Error("Choose an eligible loan amount, term and purpose.");
 const r:LoanRequest={id:crypto.randomUUID(),customerId:c.id,productId:product?.id||"",principalPesewas:amount,termMonths:term,purpose,createdAt:new Date().toISOString(),status:"new"};data.requests.push(r);record(state,c.id,"portal.loan_request",r.id);return r;
}
export function requestKyc(state:ControlState,c:Customer){
 const data=portal(state),current=data.kyc.find(k=>k.customerId===c.id);
 if(current&&current.status!=="returned"&&!(current.status==="verified"&&current.method!=="authorized_biometric"))return;
 const k:KycCase={customerId:c.id,requestedAt:new Date().toISOString(),status:"requested"};
 if(current)Object.assign(current,k,{reference:undefined,method:undefined,note:undefined,verifiedBy:undefined,verifiedAt:undefined,directAdministrator:undefined});else data.kyc.push(k);
 record(state,c.id,"portal.kyc_request","Identity verification requested");
}
export function addMessage(state:ControlState,c:Customer,sender:"customer"|"staff",text:string,staffId?:string){
 const body=text.trim();if(body.length<1||body.length>1000)throw new Error("Enter a message of 1–1000 characters.");
 const data=portal(state);if(data.messages.filter(m=>m.customerId===c.id&&m.sender===sender&&Date.parse(m.at)>Date.now()-3600000).length>=30)throw new Error("Too many messages. Try again later.");
 data.messages.push({id:crypto.randomUUID(),customerId:c.id,sender,staffId,text:body,at:new Date().toISOString(),readByCustomer:sender==="customer",readByStaff:sender==="staff"});record(state,staffId||c.id,sender==="staff"?"portal.staff_message":"portal.message",sender==="staff"?c.id:"Customer message received");
}
export function scopedCustomer(state:ControlState,staff:Staff,p:Permission[],id:string){
 if(!p.some(x=>["customers.read","customers.write","customers.support","lending.originate","lending.branch_review","lending.head_office"].includes(x)))throw new Error("Customer access denied.");
 const c=state.customers.find(c=>c.id===id&&(staff.branchId===c.branchId||staff.branchId===null&&p.includes("scope.all")));if(!c)throw new Error("Customer not found.");return c;
}
export function staffPortalView(state:ControlState,staff:Staff,p:Permission[]){
 const data=portal(state),visible=state.customers.filter(c=>{try{return !!scopedCustomer(state,staff,p,c.id);}catch{return false;}});
 const ids=new Set(visible.map(c=>c.id)),canSupport=p.includes("customers.support")||p.includes("customers.write"),canCredit=p.some(x=>["lending.originate","lending.branch_review","lending.head_office"].includes(x));
 return {enabled:data.enabled,allowNew:data.allowNew,firstLoanLimitPesewas:data.firstLoanLimitPesewas??null,repeatLoanPolicy:data.repeatLoanPolicy??null,customers:visible.map(c=>({credit:canCredit?requestCeiling(state,c.id):undefined,id:c.id,name:c.name,active:c.active,portalBlocked:!!c.portalBlocked,hasPin:data.accounts.some(a=>a.customerId===c.id),identityBound:accountBound(state,c),staffManaged:c.createdBy!=="self-service"||!!c.portalPhoneConfirmedAt||state.applications.some(a=>a.customerId===c.id)})),requests:canCredit?data.requests.filter(r=>ids.has(r.customerId)):[],kyc:p.includes("customers.write")||canCredit?data.kyc.filter(k=>ids.has(k.customerId)).map(({reference,...k})=>({...k,status:k.status==="verified"&&k.method!=="authorized_biometric"?"reviewing" as const:k.status})):[],messages:canSupport?data.messages.filter(m=>ids.has(m.customerId)):[]};
}

