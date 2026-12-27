import assert from "node:assert/strict";
import {
  addFirstAdministrator, blankProduct, createRole, createStaff, decideProduct, emptyState,
  flatInterestPesewas, mulBps, penaltyPesewas, priceProduct, saveProduct, setStaffStatus, submitProduct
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
console.log("control plane checks passed");
