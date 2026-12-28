import assert from "node:assert/strict";
import {
  addFirstAdministrator, acceptStaffInvite, acceptStaffRecovery, reserveStaffInvite, reserveStaffRecovery, revokeStaffInvite, finishStaffInvite, finishStaffRecovery, INVITE_LIFETIME_MS, RECOVERY_LIFETIME_MS, inviteStatus, blankProduct, createCustomer, createRole, createStaff, decideApplication, decideProduct, emptyState,
  publishedCompany, saveOrganization, flatInterestPesewas, publicState, mulBps, penaltyPesewas, priceProduct, reviewApplication, saveApplication, saveProduct, setStaffStatus, submitApplication, submitProduct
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

const draft = saveProduct(state, officer.id, { ...blankProduct("WK-01"), name: "Working capital" });
submitProduct(state, officer.id, draft.id);
assert.throws(() => decideProduct(state, officer.id, draft.id, true), /permission/);
decideProduct(state, head.id, draft.id, true);
assert.equal(state.products.find(item => item.id === draft.id)?.status, "approved");
const priced = priceProduct(draft, 100_000, 3, 250_000);
assert.equal(priced.processingFeePesewas, 2_000);
assert.equal(priced.approvalChain.join(","), "Credit Officer,Branch Manager");

assert.throws(() => setStaffStatus(state, admin.id, admin.id, "suspended"), /own account/);
assert.throws(() => setStaffStatus(state, head.id, admin.id, "suspended"), /Super Administrator/);
const second = createStaff(state, admin.id, { name: "Yaw Owusu", phone: "0274000005", roleId: "super", branchId: null, password }, "hash-two-admin");
setStaffStatus(state, admin.id, second.id, "suspended");
assert.equal(second.status, "suspended");
assert.throws(() => setStaffStatus(state, admin.id, admin.id, "suspended"), /own account/);
const customer = createCustomer(state, officer.id, { name: "Akua Mensah", phone: "0244000091", branchId: branch.id });
const application = saveApplication(state, officer.id, { customerId: customer.id, productId: draft.id, principalPesewas: 100_000, termMonths: 3, purpose: "Stock", guarantors: 1, monthlyIncomePesewas: 250_000 });
submitApplication(state, officer.id, application.id);
assert.throws(() => reviewApplication(state, officer.id, application.id, true), /permission|own application/);
const manager = createStaff(state, admin.id, { name: "Kojo Asare", phone: "0504000092", roleId: "manager", branchId: branch.id, password }, "hash-manager");
reviewApplication(state, manager.id, application.id, true);
assert.equal(application.status, "approved");
assert.throws(() => decideApplication(state, head.id, application.id, true), /Head Office only/);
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
const newAdmin=acceptStaffInvite(state,hashA,input.phone,password,"password-hash",now+4);
assert.equal(newAdmin.roleId,"super");assert.equal(newAdmin.mustChangePassword,false);
assert.equal(invite.tokenHash,"");assert.equal(invite.status,"accepted");
assert.throws(()=>acceptStaffInvite(state,hashA,input.phone,password,"password-hash",now+5),/invalid or expired/);
const exp=reserveStaffInvite(state,admin.id,{...input,phone:"0554000022"},hashB,now);
finishStaffInvite(state,exp.id,true,now+1);
assert.equal(inviteStatus(exp,now+INVITE_LIFETIME_MS),"expired");
assert.throws(()=>acceptStaffInvite(state,hashB,exp.phone,password,"new",now+INVITE_LIFETIME_MS),/invalid or expired/);
const rev=reserveStaffInvite(state,admin.id,{...input,phone:"0554000023"},hashC,now);
finishStaffInvite(state,rev.id,true,now+1);revokeStaffInvite(state,admin.id,rev.id);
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
