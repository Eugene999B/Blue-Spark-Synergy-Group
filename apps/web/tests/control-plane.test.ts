import assert from "node:assert/strict";
import {
  addFirstAdministrator, blankProduct, createCustomer, createRole, createStaff, decideApplication, decideProduct, emptyState,
  flatInterestPesewas, publicState, mulBps, penaltyPesewas, priceProduct, reviewApplication, saveApplication, saveProduct, setStaffStatus, submitApplication, submitProduct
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
