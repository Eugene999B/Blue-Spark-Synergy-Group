import {reserveInviteOtp,finishInviteOtp,verifyInviteOtp,inviteProfile} from "../lib/control/staff-invitation.ts";
import assert from "node:assert/strict";
import {portal} from "../lib/control/customer-portal.ts";
import {
  addFirstAdministrator, adminRecoveryEnvironment, emergencyAdminAvailable, recoverAdministrator, proposeBusinessPolicy, decideBusinessPolicy, assertProductPolicy, type BusinessLimits, acceptStaffInvite, acceptStaffRecovery, reserveStaffInvite, reserveStaffRecovery, revokeStaffInvite, finishStaffInvite, finishStaffRecovery, INVITE_LIFETIME_MS, RECOVERY_LIFETIME_MS, inviteStatus, blankProduct, createCustomer, createRole, createStaff, cancelApplication, setupAllowedForEnvironment, decideApplication, decideProduct, emptyState,
  publishedCompany, saveOrganization, flatInterestPesewas, publicState, mulBps, penaltyPesewas, priceProduct, applicationProduct, canOriginate, reviewApplication, recordIdentityReview, setCustomerActive, type CanonicalContract, validateGuarantors, saveApplication, saveProduct, setStaffStatus, submitApplication, submitProduct
} from "../lib/control/engine.ts";

const password = "Correct-Horse-12";
assert.equal(mulBps(1, 5000), 0);
assert.equal(mulBps(3, 5000), 2);
assert.equal(penaltyPesewas(100_000, "12", 2, 12), 329);
assert.equal(flatInterestPesewas(1_000_000, "24", 3), 60_000);

const state = emptyState();
const admin = addFirstAdministrator(state, { name: "Ama Mensah", phone: "0244000001", password }, "hash-admin");
assert.throws(() => addFirstAdministrator(state, { name: "Second Admin", phone: "0244000002", password }, "hash-two"), /already exists/);
assert.throws(() => createRole(state, admin.id, { name: "Shadow Admin", description: "no", permissions: ["staff.grant_admin"] }), /appoint administrators/);

const branch = { id: "branch-1", code: "KSI", name: "Kumasi", active: true };
state.branches.push(branch);
const officer = createStaff(state, admin.id, { name: "Kwame Boateng", phone: "0204000003", roleId: "credit", branchId: branch.id, password }, "hash-officer");
assert.equal(officer.mustChangePassword, true);
const head = createStaff(state, admin.id, { name: "Efua Sarpong", phone: "0554000004", roleId: "head", branchId: null, password }, "hash-head");

const limits:BusinessLimits={minPrincipalPesewas:50000,maxPrincipalPesewas:2000000,minTermMonths:1,maxTermMonths:6,maxAnnualRatePercent:"30",maxTermRatePercent:"25",maxLateAnnualRatePercent:"15",maxProcessingFeePesewas:10000,maxProcessingFeeBps:300,maxCollateralPesewas:20000,maxCollateralBps:1000,maxInstallmentToIncomeBps:4000,minGuarantors:0,maxGuarantors:5,maxBranchApprovalPesewas:500000,minGraceDays:0,maxGraceDays:15};
const fixtureProduct=(code="WK-01")=>({...blankProduct(code,limits),name:"Working capital test fixture",annualRatePercent:"24",lateAnnualRatePercent:"12",lateInterestBasis:"OVERDUE_PRINCIPAL" as const,graceDays:3,processingFeeBps:200,minGuarantors:1,earlySettlement:"CONTRACTUAL_REMAINING" as const,unearnedRebateBps:0});
assert.throws(()=>saveProduct(state,officer.id,fixtureProduct()),/approved institution business policy/);
assert.throws(()=>proposeBusinessPolicy(state,officer.id,limits),/permission/);
const businessPolicy=proposeBusinessPolicy(state,admin.id,limits);
assert.equal(businessPolicy.approvedBy,admin.id);assert.equal(businessPolicy.status,"approved");
assert.throws(()=>decideBusinessPolicy(state,head.id,businessPolicy.id,true),/different authorized/);
assert.equal(businessPolicy.status,"approved");
assert.throws(()=>saveProduct(state,officer.id,{...fixtureProduct("OUT-01"),annualRatePercent:"31"}),/outside institution policy/);
assert.equal(blankProduct("",businessPolicy).annualRatePercent,"");
assert.equal(blankProduct("",businessPolicy).maxInstallmentToIncomeBps,4000);
const draft = saveProduct(state, officer.id, { ...fixtureProduct("WK-01"), name: "Working capital" });
submitProduct(state, officer.id, draft.id);
assert.throws(() => decideProduct(state, officer.id, draft.id, true), /permission/);
assert.throws(()=>decideProduct(state,head.id,draft.id,true),/Validate/);
decideProduct(state, head.id, draft.id, true,true);
assert.equal(state.products.find(item => item.id === draft.id)?.status, "approved");
assert.equal(canOriginate("super",["lending.originate","lending.branch_review","lending.head_office"]),true);
assert.equal(canOriginate("manager",["lending.originate","lending.branch_review"]),false);
assert.throws(()=>applicationProduct(draft,"20","Manual adjustment"),/outside the approved/);
const range={...draft,manualRateMinPercent:"20",manualRateMaxPercent:"28"};
assert.equal(applicationProduct(range,"22","Approved exception").annualRatePercent,"22");
assert.throws(()=>applicationProduct(range,"22"),/Explain/);
assert.throws(()=>assertProductPolicy(state,{...range,manualRateMaxPercent:"31"}),/outside institution policy/);

// Canonical Kotlin fixture: GH₵1,000, 24% annual, 3 months, 12 weekly instalments.
let remaining=100000;
const flatContract:CanonicalContract={quote:{principalPesewas:100000,interestPesewas:6000,repaymentPesewas:106000,netCashPesewas:98000,instalments:12,method:"FLAT"},schedule:Array.from({length:12},(_,i)=>{const payment=8833+(i<4?1:0),principal=payment-500;remaining-=principal;return {number:i+1,principalPesewas:principal,interestPesewas:500,paymentPesewas:payment,principalBalancePesewas:remaining};})};
const priced = priceProduct(draft, 100_000, 3, 250_000,flatContract);
assert.equal(priced.instalmentPesewas,8834);
assert.equal(priced.monthlyCommitmentPesewas,4*8834);
assert.equal(priced.effectiveRateBasis,"CONTRACT_YEAR_EXCLUDING_HELD_COLLATERAL");
assert.equal(priced.schedule.reduce((sum,r)=>sum+r.paymentPesewas,0),priced.repaymentPesewas);
assert.equal(priced.totalCostPesewas,8000);
assert.throws(()=>priceProduct(draft,100000,3,250000,{...flatContract,schedule:flatContract.schedule.slice(1)}),/inconsistent/);
assert.equal(priced.processingFeePesewas, 2_000);
assert.equal(priced.approvalChain.join(","), "Credit Officer,Branch Manager");

assert.throws(() => setStaffStatus(state, admin.id, admin.id, "suspended"), /own account/);
assert.throws(() => setStaffStatus(state, head.id, admin.id, "suspended"), /Super Administrator/);
const second = createStaff(state, admin.id, { name: "Yaw Owusu", phone: "0274000005", roleId: "super", branchId: null, password }, "hash-two-admin");
setStaffStatus(state, admin.id, second.id, "suspended");
assert.equal(second.status, "suspended");
assert.throws(() => setStaffStatus(state, admin.id, admin.id, "suspended"), /own account/);
const customer = createCustomer(state, officer.id, { name: "Akua Mensah", phone: "0244000091", branchId: branch.id });
const manager = createStaff(state, admin.id, { name: "Kojo Asare", phone: "0504000092", roleId: "manager", branchId: branch.id, password }, "hash-manager");
assert.throws(()=>recordIdentityReview(state,officer.id,customer.id,"REF-001"),/Independent/);
recordIdentityReview(state,head.id,customer.id,"REF-001");
const inputLoan={customerId:customer.id,productId:draft.id,principalPesewas:100000,termMonths:3,purpose:"Stock",guarantors:1,monthlyIncomePesewas:250000,externalDebtPesewas:0,incomeEvidenceRef:"INCOME-001",guarantorEvidence:[{name:"Test Guarantor",phone:"0554000132",relationship:"Friend",residentialArea:"Madina, Accra",occupation:"Trader",identityRef:"FILE-001",consentConfirmed:true,consentRef:"CONSENT-001",liabilityPesewas:100000}]};
assert.throws(()=>saveApplication(state,manager.id,inputLoan,flatContract),/permission/);
const application=saveApplication(state,officer.id,inputLoan,flatContract);
assert.equal(application.guarantorEvidence?.[0].relationship,"Friend");
assert.equal(application.guarantorEvidence?.[0].residentialArea,"Madina, Accra");
assert.equal(application.guarantorEvidence?.[0].occupation,"Trader");
assert.equal(application.guarantorEvidence?.[0].identityRef,"FILE-001");
assert.equal(application.guarantorEvidence?.[0].consentConfirmed,true);
const masked=publicState(state,officer).applications.find(a=>a.id===application.id)!.guarantorEvidence![0].phone;
assert.ok(masked.includes("****"));
assert.notEqual(masked,application.guarantorEvidence![0].phone);
const retained=saveApplication(state,officer.id,{...inputLoan,id:application.id,guarantorEvidence:[{...inputLoan.guarantorEvidence[0],phone:masked,retainPhoneAt:0,occupation:"Shop owner"}]},flatContract);
assert.equal(retained.guarantorEvidence?.[0].phone,"+233554000132");
assert.equal(retained.guarantorEvidence?.[0].occupation,"Shop owner");
assert.ok(!("retainPhoneAt" in retained.guarantorEvidence![0]));
assert.throws(()=>saveApplication(state,officer.id,{...inputLoan,guarantorEvidence:[{...inputLoan.guarantorEvidence[0],phone:masked,retainPhoneAt:0}]},flatContract),/Existing number changed/);
assert.throws(()=>saveApplication(state,officer.id,{...inputLoan,id:application.id,guarantorEvidence:[{...inputLoan.guarantorEvidence[0],phone:masked,retainPhoneAt:2}]},flatContract),/Existing number changed/);
for(const [patch,pattern] of [[{relationship:""},/Relationship/],[{residentialArea:""},/Town/],[{consentConfirmed:false},/Confirm/],[{liabilityPesewas:100001},/liability/],[{phone:customer.phone},/distinct/]] as const)assert.throws(()=>saveApplication(state,officer.id,{...inputLoan,guarantorEvidence:[{...inputLoan.guarantorEvidence[0],...patch}]},flatContract),pattern);
assert.throws(()=>validateGuarantors([inputLoan.guarantorEvidence[0],inputLoan.guarantorEvidence[0]],customer.phone,100000,1,2),/distinct/);

assert.throws(()=>submitApplication(state,officer.id,application.id,flatContract),/Verified customer identity/);
portal(state).kyc.push({customerId:customer.id,requestedAt:new Date().toISOString(),status:"verified",method:"authorized_biometric",reference:"AUTHORIZED-FIXTURE",verifiedBy:head.id,verifiedAt:new Date().toISOString()});
recordIdentityReview(state,manager.id,customer.id,"REF-LEGACY");
submitApplication(state,officer.id,application.id,flatContract);
assert.equal(application.identityReviewedBy,head.id);
assert.throws(()=>reviewApplication(state,officer.id,application.id,true),/permission/);
reviewApplication(state,manager.id,application.id,false,"Verify purpose",true);
assert.equal(application.status,"draft");
submitApplication(state,officer.id,application.id,flatContract);
reviewApplication(state,manager.id,application.id,true);
assert.equal(application.status,"approved");
assert.equal(application.price?.schedule.length,12);
assert.equal(application.policy?.rateBasis,"ANNUAL");
assert.throws(()=>setCustomerActive(state,officer.id,customer.id,false),/Resolve/);
assert.throws(()=>decideApplication(state,head.id,application.id,true),/Head Office only/);
assert.throws(()=>cancelApplication(state,manager.id,application.id,"Cancel approved loan"),/different approver/);
cancelApplication(state,head.id,application.id,"Customer withdrew before release");assert.equal(application.status,"cancelled");
recordIdentityReview(state,manager.id,customer.id,"REF-002");
// Legacy text references cannot overwrite the authoritative verified reviewer.
assert.equal(portal(state).kyc[0].verifiedBy,head.id);
portal(state).kyc[0].verifiedBy=manager.id;
const escalated=saveApplication(state,officer.id,inputLoan,flatContract);submitApplication(state,officer.id,escalated.id,flatContract);reviewApplication(state,manager.id,escalated.id,true);assert.equal(escalated.status,"recommended");decideApplication(state,head.id,escalated.id,true);assert.equal(escalated.status,"approved");cancelApplication(state,manager.id,escalated.id,"Customer withdrew before release");assert.equal(escalated.status,"cancelled");
const support=createStaff(state,admin.id,{name:"Support Agent",phone:"0554000133",roleId:"support",branchId:branch.id,password},"hash-support");
assert.equal(publicState(state,support).applications.length,0);
assert.ok(!JSON.stringify(publicState(state,admin)).includes("hash-admin"));
assert.throws(()=>saveProduct(state,officer.id,{...fixtureProduct("RD-00"),method:"REDUCING",rateBasis:"FOR_THE_TERM",annualRatePercent:"20"}),/annual rate/);
const reducing=saveProduct(state,officer.id,{...fixtureProduct("RD-01"),method:"REDUCING",frequency:"MONTHLY",minTermMonths:1,maxTermMonths:1});
submitProduct(state,officer.id,reducing.id);decideProduct(state,head.id,reducing.id,true,true);
const reducingContract:CanonicalContract={quote:{principalPesewas:100000,interestPesewas:2000,repaymentPesewas:102000,netCashPesewas:98000,instalments:1,method:"REDUCING"},schedule:[{number:1,principalPesewas:100000,interestPesewas:2000,paymentPesewas:102000,principalBalancePesewas:0}]};
const ra=saveApplication(state,officer.id,{...inputLoan,productId:reducing.id,termMonths:1,monthlyIncomePesewas:500000},reducingContract);
assert.equal(ra.interestPesewas,2000);assert.equal(ra.price?.repaymentPesewas,102000);
assert.throws(()=>priceProduct(reducing,100000,1,500000,{quote:{...reducingContract.quote,interestPesewas:0,repaymentPesewas:100000},schedule:[{...reducingContract.schedule[0],interestPesewas:0,paymentPesewas:100000}]}),/rounds to zero/);
console.log("control plane checks passed");

const otherBranch = createStaff(state, admin.id, {name:"Other Officer",phone:"0244000011", roleId:"credit",branchId:branch.id,password},"hash-other");
state.branches.push({id:"other-branch",code:"OTH",name:"Other",active:true});
otherBranch.branchId = "other-branch";
assert.equal(publicState(state,otherBranch).customers.length,0);
assert.equal(publicState(state,otherBranch).applications.length,0);
assert.equal(publicState(state,otherBranch).staff.length,0);
assert.equal(publicState(state,admin).customers.length,1);
assert.throws(()=>createStaff(state,manager.id,{name:"Unsafe role",phone:"0244000022",roleId:"credit",branchId:branch.id,password},"hash-x"),/Super Administrator/);

// Invitation is not an account until its accepted, one-time token is redeemed.
const now=Date.now();
const hashA="a".repeat(64),hashB="b".repeat(64),hashC="c".repeat(64),hashD="d".repeat(64);
const before=state.staff.length;
const input={name:"Invited Administrator",phone:"0554000021",roleId:"super",branchId:null};
assert.throws(()=>reserveStaffInvite(state,officer.id,input,hashA,now),/permission|Administrator/);
const invite=reserveStaffInvite(state,admin.id,input,hashA,now);
assert.equal(invite.expiresAt-now,INVITE_LIFETIME_MS);
assert.equal(state.staff.length,before);
assert.throws(()=>acceptStaffInvite(state,hashA,input.phone,password,"password-hash",now),/invalid or expired/);
finishStaffInvite(state,invite.id,true,now+1);
assert.throws(()=>acceptStaffInvite(state,hashA,"0554000022",password,"password-hash",now+2),/invalid or expired/);
assert.throws(()=>reserveStaffInvite(state,admin.id,input,hashB,now+3),/unexpired/);
const inviteDetails=inviteProfile({name:"Invited Administrator",dateOfBirth:"1990-02-04",email:"test@example.com"},now),otpKey=Buffer.alloc(32,9);
assert.throws(()=>acceptStaffInvite(state,hashA,input.phone,password,"password-hash",now+3,inviteDetails),/Verify your mobile/);
const otpChallenge=reserveInviteOtp(state,hashA,input.phone,inviteDetails,password,"123456",otpKey,now+3);
assert.equal(finishInviteOtp(state,invite.id,otpChallenge.id,true,now+4),true);
assert.equal(verifyInviteOtp(state,hashA,input.phone,inviteDetails,password,otpChallenge.id,"123456",otpKey,now+5),true);
const newAdmin=acceptStaffInvite(state,hashA,input.phone,password,"password-hash",now+6,inviteDetails);
assert.equal(newAdmin.dateOfBirth,"1990-02-04");assert.equal(newAdmin.email,"test@example.com");
assert.equal(newAdmin.roleId,"super");assert.equal(newAdmin.mustChangePassword,false);
assert.equal(invite.tokenHash,"");assert.equal(invite.status,"accepted");
assert.throws(()=>acceptStaffInvite(state,hashA,input.phone,password,"password-hash",now+5),/invalid or expired/);
const exp=reserveStaffInvite(state,admin.id,{...input,phone:"0554000022"},hashB,now);
finishStaffInvite(state,exp.id,true,now+1);
assert.equal(inviteStatus(exp,now+INVITE_LIFETIME_MS),"expired");
assert.throws(()=>acceptStaffInvite(state,hashB,exp.phone,password,"new",now+INVITE_LIFETIME_MS),/invalid or expired/);
const rev=reserveStaffInvite(state,admin.id,{...input,phone:"0554000023"},hashC,now);
revokeStaffInvite(state,admin.id,rev.id);assert.equal(finishStaffInvite(state,rev.id,true,now+1),false);
assert.throws(()=>acceptStaffInvite(state,hashC,rev.phone,password,"new",now+2),/invalid or expired/);
const recovery=reserveStaffRecovery(state,newAdmin.phone,hashD,now)!;assert.equal(recovery.expiresAt-now,RECOVERY_LIFETIME_MS);
finishStaffRecovery(state,recovery.id,true,now+1);acceptStaffRecovery(state,hashD,newAdmin.phone,password,"new-hash",now+2);
assert.equal(newAdmin.passwordHash,"new-hash");assert.ok(newAdmin.sessionVersion);
assert.throws(()=>acceptStaffRecovery(state,hashD,newAdmin.phone,password,"new-hash",now+3),/invalid or expired/);
assert.ok(publicState(state,admin).invites.every(i=>!("tokenHash" in i)));
assert.equal(publicState(state,officer).invites.length,0);
console.log("Invitation, expiry, revocation, password recovery and credential isolation passed.");

// Public profile must never expose a saved contact until expressly approved.
const org={legalName:"Blue Spark Synergy Group",city:"Kumasi",address:"Business address",phone:"0244000100",registrationNumber:"PRIVATE-REGISTRATION",publicEmail:"business@example.invalid",publishContact:false};
saveOrganization(state,admin.id,org);
assert.equal(publishedCompany(state).contact,null);
assert.throws(()=>saveOrganization(state,admin.id,{...org,publicEmail:"invalid-email"}),/valid company email/);
saveOrganization(state,admin.id,{...org,publishContact:true});
assert.equal(publishedCompany(state).contact?.email,org.publicEmail);
assert.ok(!JSON.stringify(publishedCompany(state)).includes(org.registrationNumber));
saveOrganization(state,admin.id,{...org,publishContact:false});
assert.equal(publishedCompany(state).contact,null);

const setupEnv={RAILWAY_SERVICE_NAME:"blue-spark-staff",BLUE_SPARK_DATABASE_URL:"postgresql://db.railway.internal:5432/db",BLUE_SPARK_CONTROL_KEY:Buffer.alloc(32).toString("base64"),BLUE_SPARK_SETUP_TOKEN:"a".repeat(64),BLUE_SPARK_SETUP_PHONE:"0244000001"};
assert.equal(setupAllowedForEnvironment(setupEnv),true);
assert.equal(setupAllowedForEnvironment({...setupEnv,RAILWAY_SERVICE_NAME:"blue-spark-web"}),false);
assert.equal(setupAllowedForEnvironment({...setupEnv,BLUE_SPARK_DATABASE_URL:"postgresql://public.example/db"}),false);
assert.equal(setupAllowedForEnvironment({...setupEnv,BLUE_SPARK_SETUP_TOKEN:""}),false);

const tighter=proposeBusinessPolicy(state,admin.id,{...limits,maxAnnualRatePercent:"20",maxInstallmentToIncomeBps:3000});
assert.equal(tighter.approvedBy,admin.id);
assert.equal(businessPolicy.status,"retired");assert.equal(tighter.version,2);
assert.throws(()=>assertProductPolicy(state,draft),/outside institution policy v2/);
assert.throws(()=>saveApplication(state,officer.id,inputLoan,flatContract),/outside institution policy v2/);
assert.equal(application.businessPolicyVersion,1);assert.equal(application.policy?.annualRatePercent,"24");assert.equal(application.repaymentPesewas,106000);
assert.equal(blankProduct("",tighter).maxInstallmentToIncomeBps,3000);
console.log("Business policy maker-checker, institution ceilings, versioned contract snapshot and no default interest passed.");

const recoveryNow=Date.now(),recoveryDigest="f".repeat(64);
const emergencyEnv={RAILWAY_SERVICE_NAME:"blue-spark-staff",BLUE_SPARK_DATABASE_URL:"postgresql://db.railway.internal:5432/db",BLUE_SPARK_CONTROL_KEY:Buffer.alloc(32).toString("base64"),BLUE_SPARK_ADMIN_RECOVERY_TOKEN:"c".repeat(64),BLUE_SPARK_ADMIN_RECOVERY_PHONE:admin.phone,BLUE_SPARK_ADMIN_RECOVERY_EXPIRES_AT:String(recoveryNow+60_000)};
assert.equal(adminRecoveryEnvironment(emergencyEnv,recoveryNow)?.phone,admin.phone);
assert.equal(adminRecoveryEnvironment({...emergencyEnv,RAILWAY_SERVICE_NAME:"blue-spark-web"},recoveryNow),null);
assert.equal(adminRecoveryEnvironment({...emergencyEnv,BLUE_SPARK_ADMIN_RECOVERY_TOKEN:"anything"},recoveryNow),null);
assert.equal(adminRecoveryEnvironment(emergencyEnv,recoveryNow+60_000),null);
assert.equal(adminRecoveryEnvironment({...emergencyEnv,BLUE_SPARK_ADMIN_RECOVERY_EXPIRES_AT:String(recoveryNow+5*60*60_000)},recoveryNow),null);
assert.equal(emergencyAdminAvailable(state,officer.phone,recoveryDigest),false);
assert.equal(emergencyAdminAvailable(state,second.phone,recoveryDigest),false);
assert.equal(emergencyAdminAvailable(state,admin.phone,recoveryDigest),true);
assert.throws(()=>recoverAdministrator(state,admin.phone,recoveryDigest,"short","hash"),/password/i);
assert.equal(emergencyAdminAvailable(state,admin.phone,recoveryDigest),true);
const versionBefore=admin.sessionVersion;
const recovered=recoverAdministrator(state,admin.phone,recoveryDigest,"Permanent-Password-77","new-permanent-hash");
assert.equal(recovered.passwordHash,"new-permanent-hash");assert.notEqual(recovered.sessionVersion,versionBefore);assert.equal(recovered.mustChangePassword,false);
assert.equal(emergencyAdminAvailable(state,admin.phone,recoveryDigest),false);
assert.throws(()=>recoverAdministrator(state,admin.phone,recoveryDigest,"Another-Password-88","other-hash"),/invalid, expired or already used/);
assert.ok(!JSON.stringify(publicState(state,admin)).includes(recoveryDigest));
console.log("Administrator emergency recovery: role restriction, time bound, permanent password, one-time consumption, invalidation passed.");


