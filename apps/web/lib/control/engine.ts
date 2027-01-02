import {assertShareAllocation,recordSharePosition,percentageBps,type ShareData} from "./shares.ts";
import {totalDue} from "./late-interest.ts";
import type {ServicingData} from "./servicing";
import type {CaseData} from "./case-files";
import type {SmsCentreData} from "./sms-centre";
import type {PortalData} from "./customer-portal";
import type {JournalDraft} from "./journal";
import type {LedgerAccount,SmsPolicy} from "./reporting";
/**
 * Institution control plane. Configures products, fees, penalties and roles.
 * It does not disburse, collect or send SMS.
 */
export const PERMISSIONS = [
  "organization.write","security.write","branches.write","products.propose","products.approve",
  "roles.write","staff.write","staff.grant_admin","scope.all","lending.quote","lending.originate",
  "lending.branch_review","lending.head_office","lending.disburse","lending.collect","lending.reverse",
  "lending.write_off","finance.read","finance.reconcile","finance.review","reports.branch","reports.all","audit.read",
  "customers.read","customers.write","customers.support"
] as const;
export type Permission = typeof PERMISSIONS[number];

export const isSuperAdministrator=(staff:Pick<Staff,"roleId"|"branchId"|"status"|"mustChangePassword"|"id">)=>staff.roleId==="super"&&staff.branchId===null&&staff.status==="active"&&!staff.mustChangePassword&&!staff.id.startsWith("bs-test-v1-");
export const OWNER_MIGRATION_ACTOR="system:owner-legacy-import";
export const actorDisplayName=(state:ControlState,id:string|undefined)=>id===OWNER_MIGRATION_ACTOR?"Owner-authorized historical migration":state.staff.find(x=>x.id===id)?.name;
export const authorizationDetail=(staff:Staff,id:string,detail="")=>id+(staff.id===OWNER_MIGRATION_ACTOR?" · Owner-authorized historical migration":isSuperAdministrator(staff)?" · Super Administrator direct authorization":"")+(detail?" · "+detail:"");
export type ProductStatus = "draft" | "pending" | "approved" | "retired";
export type StaffStatus = "active" | "suspended";
const PHONE = /^\+233[235][0-9]{8}$/;
const CODE = /^[A-Z0-9][A-Z0-9-]{1,15}$/;

export interface Role { id: string; name: string; system: boolean; description: string; permissions: Permission[] }
export interface Branch { id: string; code: string; name: string; active: boolean }
export interface Staff {
  id: string; name: string; phone: string; roleId: string; branchId: string | null;
  status: StaffStatus; passwordHash: string; failedAttempts: number; lockedUntil: number | null;
  mustChangePassword: boolean; createdBy: string | null; sessionVersion?: string; dateOfBirth?:string; email?:string; phoneVerifiedAt?:string;
}
export interface Organization { legalName: string; city: string; address: string; phone: string; registrationNumber: string; publicEmail?: string; supportPhone?:string; supportEmail?:string; whatsapp?:string; supportHours?:string; publishContact?: boolean }
export interface SecurityPolicy {
  sessionMinutes: number; passwordMinLength: number; lockoutAttempts: number; lockoutMinutes: number;
  mfaRequiredForStaff: boolean; quietHourStart: number; quietHourEnd: number;
}
export interface BusinessLimits {
  minPrincipalPesewas:number; maxPrincipalPesewas:number; minTermMonths:number; maxTermMonths:number;
  maxAnnualRatePercent:string; maxTermRatePercent:string; maxLateAnnualRatePercent:string;
  maxProcessingFeePesewas:number; maxProcessingFeeBps:number; maxCollateralPesewas:number; maxCollateralBps:number;
  maxInstallmentToIncomeBps:number; minGuarantors:number; maxGuarantors:number;
  maxBranchApprovalPesewas:number; minGraceDays:number; maxGraceDays:number;
}
export interface BusinessPolicy extends BusinessLimits {
  id:string; version:number; status:"pending"|"approved"|"retired"|"declined"; proposedBy:string; approvedBy?:string; createdAt:string; decidedAt?:string;
}
export type LateMode="NONE"|"ANNUAL_DAILY"|"ONCE"|"RECURRING";
export interface LoanType {id:string;name:string;code:string}
export interface LoanTerms {monthlyFlatRatePercent?:string;ratePercent:string;rateBasis:"ANNUAL"|"FOR_THE_TERM";method:"FLAT"|"REDUCING";frequency:"WEEKLY"|"MONTHLY";lateMode:LateMode;lateRatePercent:string;lateIntervalDays:number;graceDays:number;processingFeeBps:number;processingFeePesewas:number;collateralBps:number;collateralFixedPesewas:number;allowPartial:boolean}
export const defaultLoanTypes:readonly LoanType[]=[{id:"loan-type-business",code:"BUSINESS",name:"Business Loan"},{id:"loan-type-salary",code:"SALARY",name:"Salary Loan"}];
export function loanTypes(state:Pick<ControlState,"loanTypes">):LoanType[]{return [...defaultLoanTypes,...(state.loanTypes||[])];}
export function createLoanType(state:ControlState,actorId:string,name:string):LoanType{
 const staff=requirePermission(state,actorId,"products.propose");if(staff.branchId!==null||!permissionsOf(state,staff).includes("scope.all"))throw Error("Institution-wide product management permission required.");
 const clean=typeof name==="string"?name.trim().replace(/\s+/g," "):"";if(clean.length<3||clean.length>80||/[\u0000-\u001f]/.test(clean))throw Error("Enter a loan type name of 3–80 characters.");
 if(loanTypes(state).some(t=>t.name.toLowerCase()===clean.toLowerCase()))throw Error("A loan type with that name already exists.");
 if((state.loanTypes||[]).length>=100)throw Error("The loan type limit has been reached.");
 const id="loan-type-"+crypto.randomUUID(),type={id,code:"TYPE-"+id.slice(-8).toUpperCase(),name:clean};(state.loanTypes??=[]).push(type);audit(state,actorId,"loan_type.create",type.code);return type;
}
export interface Product {
  id: string; code: string; version: number; name: string; status: ProductStatus;
  method: "FLAT" | "REDUCING"; frequency: "WEEKLY" | "MONTHLY";
  annualRatePercent: string; manualRateMinPercent?:string; manualRateMaxPercent?:string; rateBasis: "ANNUAL" | "FOR_THE_TERM"; pricingVerified?: boolean; minTermMonths: number; maxTermMonths: number;
  minPrincipalPesewas: number; maxPrincipalPesewas: number;
  processingFeePesewas: number; processingFeeBps: number; processingFeeCapPesewas: number | null;
  collateralFixedPesewas: number; collateralBps: number; riskPremiumBps: number;
  lateAnnualRatePercent: string; lateMode?:LateMode;lateIntervalDays?:number; lateInterestBasis?:"OVERDUE_PRINCIPAL"; graceDays: number;
  allocationOrder: ["PENALTY","INTEREST","PRINCIPAL"];
  surplus: "REJECT" | "HOLD_SUSPENSE";
  earlySettlement: "CONTRACTUAL_REMAINING" | "REBATE_UNEARNED_INTEREST" | "REDUCING_ACCRUED";
  unearnedRebateBps: number; allowPartial: boolean; allowTopUp: boolean; allowRefinance: boolean;
  maxInstallmentToIncomeBps: number; minGuarantors: number;
  branchApprovalLimitPesewas: number; proposedBy: string | null; approvedBy: string | null;
}
export interface AuditEvent { at: string; actorId: string; action: string; detail: string }
export type ApplicationStatus = "draft" | "submitted" | "recommended" | "approved" | "declined" | "cancelled";
export interface Customer { location?:string;alternatePhone?:string;portalMigrationAuthorizedAt?:string;id: string; name: string; phone: string; branchId: string; createdBy: string; active: boolean; identityReviewRef?:string; identityReviewedBy?:string; createdByViewer?:boolean; portalBlocked?:boolean; portalBindingVerifiedAt?:string; portalPhoneConfirmedAt?:string; portalPhoneConfirmedBy?:string; registeredAt?:string; privacyConsentAt?:string; smsServiceConsentAt?:string }
export const guarantorRelationships=["Family member","Spouse / partner","Friend","Employer","Work colleague","Business associate","Other"] as const;
export interface GuarantorEvidence {name:string;phone:string;consentRef:string;liabilityPesewas:number;relationship?:string;residentialArea?:string;occupation?:string;identityRef?:string;consentConfirmed?:boolean}
export type GuarantorInput=GuarantorEvidence&{retainPhoneAt?:number};
export interface Application {
  legacyImported?:boolean;
  legacyFinancial?:{actualNetReceivedPesewas:number|null;processingFeePesewas:number|null;priorLoanCreditPesewas:number|null;sourceRate:string;lienExempt:boolean};
  loanTerms?:LoanTerms; manualRatePercent?:string; manualRateReason?:string; termsVersion?:number; createdAt?:string; updatedAt?:string; id: string; customerId: string; productId: string; branchId: string; principalPesewas: number; termMonths: number;
  purpose: string; guarantors: number; monthlyIncomePesewas: number; status: ApplicationStatus; originatedBy: string; reviewedBy: string | null; decidedBy: string | null;
  feePesewas: number; interestPesewas: number; repaymentPesewas: number;
  price?: PriceResult; policy?: Product; businessPolicyVersion?:number; identityReviewedBy?:string; cancelledBy?:string; cancelledAt?:string; decisionReason?: string; externalDebtPesewas?:number; incomeEvidenceRef?:string;
  guarantorEvidence?:GuarantorEvidence[];
}
export type InviteStatus = "sending" | "sent" | "failed" | "revoked" | "accepted" | "expired";
export interface StaffInvite { id:string; name:string; phone:string; roleId:string; branchId:string|null; issuedBy:string; issuedAt:number; expiresAt:number; tokenHash:string; status:InviteStatus; shareBps?:number; shareReference?:string; otp?:import("./staff-invitation.ts").InviteOtp; otpHistory?:import("./staff-invitation.ts").InviteOtpDelivery[] }
export interface StaffRecovery { id:string; staffId:string; issuedAt:number; expiresAt:number; tokenHash:string; status:InviteStatus }
export interface ControlState {
  legacyDrafts?:import("./legacy-import").LegacyDraft[];
  ownerLegacyMigration?:import("./owner-legacy-migration").OwnerMigrationState;
  loanTypes?:LoanType[];
  shares?:ShareData;
  staffInviteQuota?:import("./staff-invite-privacy").StaffInviteQuota;
  publicSupport?:import("./public-support").PublicTicket[];
  syntheticTestData?:{version:number;seededAt:string};
  organization: Organization; security: SecurityPolicy; branches: Branch[]; roles: Role[];
  staff: Staff[]; products: Product[]; businessPolicies: BusinessPolicy[]; customers: Customer[]; applications: Application[]; audit: AuditEvent[]; invites: StaffInvite[]; recoveries: StaffRecovery[]; usedAdminRecoveryHashes: string[]; ledgerAccounts?:LedgerAccount[]; smsPolicy?:SmsPolicy; journalDrafts?:JournalDraft[]; customerPortal?:PortalData; smsCentre?:SmsCentreData; smsAlerts?:import("./sms-alerts").AlertData; caseData?:CaseData; servicing?:ServicingData;
}
export interface ContractRow { number:number; principalPesewas:number; interestPesewas:number; paymentPesewas:number; principalBalancePesewas:number }
export interface CanonicalContract { quote:{principalPesewas:number;interestPesewas:number;repaymentPesewas:number;netCashPesewas:number;instalments:number;method:string}; schedule:ContractRow[] }
export interface PriceResult {
  processingFeePesewas: number; collateralPesewas: number; riskPremiumPesewas: number;
  interestPesewas: number; repaymentPesewas: number; instalments: number; instalmentPesewas: number;
  netBeforeOldLoanPesewas: number; totalCostPesewas:number; effectiveAnnualRatePercent:number|null; effectiveRateBasis?:"CONTRACT_YEAR_EXCLUDING_HELD_COLLATERAL"; schedule:ContractRow[]; monthlyCommitmentPesewas:number; eligible: boolean; reasons: string[];
  approvalChain: string[];
}

const ALL = [...PERMISSIONS];
function role(id: string, name: string, description: string, permissions: Permission[]): Role {
  return { id, name, system: true, description, permissions };
}
export function emptyState(): ControlState {
  return {
    organization: { legalName: "Blue Spark Synergy Group", city: "", address: "", phone: "", registrationNumber: "", publicEmail:"", publishContact:false },
    security: { sessionMinutes: 30, passwordMinLength: 12, lockoutAttempts: 5, lockoutMinutes: 15, mfaRequiredForStaff: false, quietHourStart: 20, quietHourEnd: 7 },
    branches: [],
    roles: [
      role("super", "Super Administrator", "Full institutional authority; direct decisions with an audit trail.", ALL),
      role("head", "Head Office", "Final credit decisions, policy approval and institution reports.", ["products.approve","lending.head_office","lending.reverse","lending.write_off","reports.all","staff.write","branches.write","customers.read","audit.read","finance.read","finance.review","scope.all"]),
      role("manager", "Branch Manager", "Branch review, local staff and branch reports.", ["lending.branch_review","staff.write","customers.read","customers.write","reports.branch"]),
      role("credit", "Credit Officer", "Registers customers and proposes applications and products.", ["lending.originate","lending.quote","customers.read","customers.write","products.propose"]),
      role("accountant", "Accountant", "Reads the books and prepares reconciliation.", ["finance.read","finance.reconcile","reports.branch","audit.read"]),
      role("cashier", "Cashier / Teller", "Records externally completed releases and receipts for independent confirmation.", ["lending.disburse","lending.collect","lending.quote"]),
      role("collections", "Collections Officer", "Follows due and overdue instalments.", ["lending.collect","customers.read","customers.support","reports.branch"]),
      role("auditor", "Auditor", "Read-only evidence across branches.", ["audit.read","finance.read","reports.all","customers.read","scope.all"]),
      role("support", "Customer Support", "Profile and notice support. No credit approval.", ["customers.read","customers.support"]),
      role("shareholder", "Shareholder only", "Read-only ownership and aggregate financial workspace; no operational access.", [])
    ],
    staff: [], products: [], businessPolicies: [], customers: [], applications: [], audit: [], invites: [], recoveries: [], usedAdminRecoveryHashes: []
  };
}

export function normalizePhone(raw: string): string {
  const s = raw.trim().replace(/[ -]/g, "");
  const p = s.startsWith("0") ? "+233" + s.slice(1) : s.startsWith("233") ? "+" + s : s;
  if (!PHONE.test(p)) throw new Error("Use a Ghana mobile number.");
  return p;
}
export function checkPassword(password: string, min: number): void {
  if (password.length < min || password.length > 200) throw new Error("Password must be " + min + "–200 characters.");
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) throw new Error("Password needs upper case, lower case and a digit.");
}

export function mulBps(amount: number, bps: number): number {
  if (!Number.isSafeInteger(amount) || amount < 0 || !Number.isSafeInteger(bps) || bps < 0) throw new Error("Invalid percentage amount.");
  const product = BigInt(amount) * BigInt(bps);
  return Number(divHalfEven(product, BigInt(10000)));
}
export function divHalfEven(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= BigInt(0)) throw new Error("Invalid divisor.");
  const negative = numerator < BigInt(0);
  const value = negative ? -numerator : numerator;
  let q = value / denominator;
  const r = value % denominator;
  const twice = r * BigInt(2);
  if (twice > denominator || (twice === denominator && q % BigInt(2) === BigInt(1))) q += BigInt(1);
  return negative ? -q : q;
}
export function percentMillionths(value: string): number {
  if (!/^(0|[1-9]\d?|100)(\.\d{1,4})?$/.test(value)) throw new Error("Enter a percentage from 0 to 100 with up to four decimals.");
  const [whole, fraction = ""] = value.split(".");
  const millionths = Number(whole) * 1_000_000 + Number(fraction.padEnd(6, "0"));
  if (millionths > 100_000_000) throw new Error("Percentage cannot exceed 100.");
  return millionths;
}
export function penaltyPesewas(unpaid: number, annualRatePercent: string, graceDays: number, daysLate: number): number {
  if (!Number.isSafeInteger(unpaid) || unpaid < 0 || graceDays < 0 || daysLate < 0) throw new Error("Invalid penalty input.");
  const chargeDays = Math.max(0, daysLate - graceDays);
  if (unpaid === 0 || chargeDays === 0) return 0;
  const numerator = BigInt(unpaid) * BigInt(percentMillionths(annualRatePercent)) * BigInt(chargeDays);
  return Number(divHalfEven(numerator, BigInt("36500000000")));
}
export function flatInterestPesewas(principal: number, annualRatePercent: string, months: number): number {
  const numerator = BigInt(principal) * BigInt(percentMillionths(annualRatePercent)) * BigInt(months);
  return Number(divHalfEven(numerator, BigInt("1200000000")));
}

function audit(state: ControlState, actorId: string, action: string, detail: string): void {
  state.audit.unshift({ at: new Date().toISOString(), actorId, action, detail: detail.slice(0, 240) });
  // The persistence layer appends new events to the separate audit table.
}
function actorOf(state: ControlState, actorId: string): Staff {
  const actor = state.staff.find(s => s.id === actorId);
  if (!actor || actor.status !== "active") throw new Error("Your account cannot perform this action.");
  return actor;
}
export function validStaffAssignment(state:ControlState,staff:Staff):boolean{
  const role=state.roles.find(r=>r.id===staff.roleId);
  return !!role&&staff.status==="active"&&(staff.branchId===null)===(role.id==="shareholder"||role.permissions.includes("scope.all"))&&(staff.branchId===null||state.branches.some(b=>b.id===staff.branchId&&b.active));
}
export function permissionsOf(state: ControlState, staff: Staff): Permission[] {
  // A stale assignment must never turn a branch-limited role into institution-wide authority.
  if(!validStaffAssignment(state,staff))return [];
  const p=state.roles.find(r=>r.id===staff.roleId)!.permissions;
  return p.filter(permission=>(permission!=="roles.write"||staff.roleId==="super")&&(staff.branchId===null||!["organization.write","security.write","branches.write","products.approve","lending.head_office","reports.all"].includes(permission)));
}
function requirePermission(state: ControlState, actorId: string, permission: Permission): Staff {
  const actor = actorOf(state, actorId);
  if (!permissionsOf(state, actor).includes(permission)) throw new Error("You do not have permission for this action.");
  return actor;
}
function branchOk(state: ControlState, actor: Staff, branchId: string | null, needsAll: boolean): void {
  const all=actor.branchId===null&&permissionsOf(state,actor).includes("scope.all");
  if(needsAll&&!all)throw new Error("This action is limited to an all-branch role.");
  if(!all&&(actor.branchId===null||actor.branchId!==branchId))throw new Error("You can only manage your own branch.");
}

export function addFirstAdministrator(state: ControlState, input: { name: string; phone: string; password: string }, passwordHash: string): Staff {
  if (state.staff.length !== 0) throw new Error("An administrator already exists.");
  const phone = normalizePhone(input.phone);
  checkPassword(input.password, state.security.passwordMinLength);
  if (input.password.includes(phone.slice(-9))) throw new Error("Password must not contain the phone number.");
  const name = cleanName(input.name);
  const staff: Staff = { id: crypto.randomUUID(), name, phone, roleId: "super", branchId: null, status: "active", passwordHash, failedAttempts: 0, lockedUntil: null, mustChangePassword: false, createdBy: null };
  state.staff.push(staff);
  audit(state, staff.id, "control.setup", "First administrator created");
  return staff;
}

export function createBranch(state: ControlState, actorId: string, input: { code: string; name: string }): Branch {
  requirePermission(state, actorId, "branches.write");
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  if (!CODE.test(code)) throw new Error("Branch code must be 2–16 letters or digits.");
  if (name.length < 3 || name.length > 80) throw new Error("Branch name must be 3–80 characters.");
  if (state.branches.some(b => b.code === code)) throw new Error("That branch code already exists.");
  const branch = { id: crypto.randomUUID(), code, name, active: true };
  state.branches.push(branch);
  audit(state, actorId, "branch.create", code);
  return branch;
}
export function setBranchActive(state: ControlState, actorId: string, branchId: string, active: boolean): void {
  requirePermission(state, actorId, "branches.write");
  const branch = state.branches.find(b => b.id === branchId);
  if (!branch) throw new Error("Branch not found.");
  if (!active && state.staff.some(s => s.branchId === branchId && s.status === "active")) throw new Error("Move active staff before closing this branch.");
  if(!active&&(state.customers.some(c=>c.branchId===branchId&&c.active)||state.applications.some(a=>a.branchId===branchId&&["draft","submitted","recommended","approved"].includes(a.status)&&!state.servicing?.accounts.some(ac=>ac.applicationId===a.id&&totalDue(ac)===0&&ac.collateralHeldPesewas===ac.collateralReturnedPesewas))||state.servicing?.transactions.some(t=>t.branchId===branchId&&t.status==="pending")||state.journalDrafts?.some(j=>j.branchId===branchId&&["pending","reviewed"].includes(j.status))||state.publicSupport?.some(t=>t.branchId===branchId&&t.status!=="resolved")))throw new Error("Resolve active customers, loans, unconfirmed transactions, journals and support enquiries before closing this branch.");
  branch.active = active;
  audit(state, actorId, active ? "branch.reopen" : "branch.close", branch.code);
}

export function createRole(state: ControlState, actorId: string, input: { name: string; description: string; permissions: Permission[] }): Role {
  const actor = requirePermission(state, actorId, "roles.write");
  if(actor.roleId!=="super"||actor.branchId!==null)throw new Error("Only a Super Administrator can configure roles.");
  const held = new Set(permissionsOf(state, actor));
  const name = input.name.trim();
  if (name.length < 3 || name.length > 60) throw new Error("Role name must be 3–60 characters.");
  if (state.roles.some(r => r.name.toLowerCase() === name.toLowerCase())) throw new Error("A role with that name already exists.");
  const permissions = uniquePermissions(input.permissions);
  if (permissions.includes("lending.originate")&&(permissions.includes("lending.branch_review")||permissions.includes("lending.head_office")))throw new Error("Originators cannot approve applications.");
  if (permissions.includes("staff.grant_admin")) throw new Error("Only the built-in Super Administrator can appoint administrators.");
  if (permissions.some(p => !held.has(p))) throw new Error("You cannot grant a permission you do not hold.");
  const created: Role = { id: crypto.randomUUID(), name, system: false, description: input.description.trim().slice(0, 180), permissions };
  state.roles.push(created);
  audit(state, actorId, "role.create", name);
  return created;
}
export function updateRole(state: ControlState, actorId: string, roleId: string, permissions: Permission[]): void {
  const actor = requirePermission(state, actorId, "roles.write");
  if(actor.roleId!=="super"||actor.branchId!==null)throw new Error("Only a Super Administrator can configure roles.");
  const target = state.roles.find(r => r.id === roleId);
  if (!target) throw new Error("Role not found.");
  if (target.system) throw new Error("Built-in roles stay fixed so duties cannot be silently widened.");
  const held = new Set(permissionsOf(state, actor));
  const next = uniquePermissions(permissions);
  if(next.includes("lending.originate")&&(next.includes("lending.branch_review")||next.includes("lending.head_office")))throw new Error("Originators cannot approve applications.");
  if (next.includes("staff.grant_admin") || next.some(p => !held.has(p))) throw new Error("That permission set is not allowed.");
  if(next.includes("scope.all")!==target.permissions.includes("scope.all")&&(
    state.staff.some(s=>s.roleId===roleId)||state.invites.some(i=>i.roleId===roleId&&["sent","sending"].includes(inviteStatus(i,Date.now())))
  ))throw new Error("Reassign staff and revoke outstanding invitations before changing this role’s branch scope.");
  target.permissions = next;
  // Reauthentication is necessary when a permission set changes.
  for(const staff of state.staff.filter(s=>s.roleId===roleId))staff.sessionVersion=crypto.randomUUID();
  audit(state, actorId, "role.update", target.name);
}

export function createStaff(state: ControlState, actorId: string, input: { name: string; phone: string; roleId: string; branchId: string | null; password: string }, passwordHash: string): Staff {
  const actor = requirePermission(state, actorId, "staff.write");
  const role = state.roles.find(r => r.id === input.roleId);
  if (!role) throw new Error("Choose a role.");
  if (actor.roleId !== "super") throw new Error("Only a Super Administrator can appoint staff.");
  const grantingAdmin = role.id === "super" || role.permissions.includes("staff.grant_admin");
  if (grantingAdmin && !permissionsOf(state, actor).includes("staff.grant_admin")) throw new Error("Only a Super Administrator can appoint another administrator.");
  const needsAll = role.permissions.includes("scope.all") || role.id === "super" || role.id==="shareholder";
  const branchId = needsAll ? null : input.branchId;
  if (!needsAll) {
    if (!branchId || !state.branches.some(b => b.id === branchId && b.active)) throw new Error("Choose an active branch.");
  }
  branchOk(state, actor, branchId, needsAll && role.id === "super");
  if (actor.branchId && needsAll) throw new Error("A branch-limited officer cannot appoint an all-branch role.");
  const phone = normalizePhone(input.phone);
  if (state.staff.some(s => s.phone === phone)) throw new Error("That phone number is already on the staff list.");
  checkPassword(input.password, state.security.passwordMinLength);
  if (input.password.includes(phone.slice(-9))) throw new Error("Password must not contain the phone number.");
  const staff: Staff = { id: crypto.randomUUID(), name: cleanName(input.name), phone, roleId: role.id, branchId, status: "active", passwordHash, failedAttempts: 0, lockedUntil: null, mustChangePassword: true, createdBy: actorId };
  state.staff.push(staff);
  audit(state, actorId, "staff.create", role.name);
  return staff;
}
export function setStaffStatus(state: ControlState, actorId: string, staffId: string, status: StaffStatus): void {
  const actor = requirePermission(state, actorId, "staff.write");
  const target = state.staff.find(s => s.id === staffId);
  if (!target) throw new Error("Staff member not found.");
  if (target.id === actor.id && status === "suspended") throw new Error("You cannot suspend your own account.");
  const targetRole = state.roles.find(r => r.id === target.roleId);
  if (targetRole?.id === "super" && !permissionsOf(state, actor).includes("staff.grant_admin")) throw new Error("Only a Super Administrator can change an administrator.");
  if (status === "suspended" && target.roleId === "super" && target.status === "active") {
    const remaining = state.staff.filter(s => s.roleId === "super" && s.status === "active" && s.id !== target.id).length;
    if (remaining < 1) throw new Error("Keep at least one active Super Administrator.");
  }
  branchOk(state, actor, target.branchId, false);
  if (actor.roleId !== "super") throw new Error("Only a Super Administrator can change staff access.");
  target.sessionVersion = crypto.randomUUID();
  target.status = status;
  if (status === "suspended") { target.failedAttempts = 0; target.lockedUntil = null; }
  audit(state, actorId, status === "active" ? "staff.restore" : "staff.suspend", target.roleId);
}
export function changeStaffAssignment(state:ControlState,actorId:string,staffId:string,roleId:string,branchId:string|null){
  const actor=actorOf(state,actorId);if(actor.roleId!=="super"||actor.id===staffId)throw new Error("Another Super Administrator must change your role.");
  const target=state.staff.find(s=>s.id===staffId),role=state.roles.find(r=>r.id===roleId);
  if(!target||!role)throw new Error("Choose a staff member and role.");
  const all=role.id==="shareholder"||role.permissions.includes("scope.all");if(all?branchId!==null:!state.branches.some(b=>b.id===branchId&&b.active))throw new Error(all?"Use all-branch access for this role.":"Choose an active branch.");
  if(target.roleId==="super"&&target.status==="active"&&roleId!=="super"&&!state.staff.some(s=>s.id!==staffId&&s.roleId==="super"&&s.status==="active"))throw new Error("Keep at least one active Super Administrator.");
  // Existing open assignments must be handed over before changing branch.
  if(target.branchId!==branchId&&state.applications.some(a=>["draft","submitted","recommended"].includes(a.status)&&(a.originatedBy===target.id||a.reviewedBy===target.id)))throw new Error("Resolve open loan files before moving this staff member.");
  target.roleId=roleId;target.branchId=branchId;target.sessionVersion=crypto.randomUUID();audit(state,actorId,"staff.assignment",target.id+" → "+role.name);
}
export function changePassword(state: ControlState, staffId: string, nextPassword: string, passwordHash: string): void {
  const staff = actorOf(state, staffId);
  checkPassword(nextPassword, state.security.passwordMinLength);
  if (nextPassword.includes(staff.phone.slice(-9))) throw new Error("Password must not contain the phone number.");
  staff.sessionVersion = crypto.randomUUID();
  staff.passwordHash = passwordHash;
  staff.mustChangePassword = false;
  staff.failedAttempts = 0;
  staff.lockedUntil = null;
  audit(state, staffId, "staff.password", "Password changed");
}

export function recordFailure(state: ControlState, phone: string, now: number): void {
  const staff = state.staff.find(s => s.phone === phone);
  if (!staff || staff.status !== "active") return;
  staff.failedAttempts += 1;
  if (staff.failedAttempts >= state.security.lockoutAttempts) {
    staff.lockedUntil = now + state.security.lockoutMinutes * 60_000;
    staff.failedAttempts = 0;
    audit(state, staff.id, "staff.lockout", "Too many attempts");
  }
}
export function assertCanSignIn(staff: Staff, now: number): void {
  if (staff.status !== "active" || (staff.lockedUntil && staff.lockedUntil > now)) throw new Error("Sign-in failed.");
}
export function recordSuccess(staff: Staff): void {
  staff.failedAttempts = 0;
  staff.lockedUntil = null;
}

export function saveOrganization(state: ControlState, actorId: string, input: Organization): void {
  requirePermission(state, actorId, "organization.write");
  const legalName = input.legalName.trim();
  if (legalName.length < 3 || legalName.length > 120) throw new Error("Enter the registered company name.");
  const phone = input.phone.trim() ? normalizePhone(input.phone) : "";
  const publicEmail=(input.publicEmail||"").trim().toLowerCase();
  const supportEmail=(input.supportEmail||"").trim().toLowerCase(),supportPhone=input.supportPhone?.trim()?normalizePhone(input.supportPhone):"",whatsapp=input.whatsapp?.trim()?normalizePhone(input.whatsapp):"",supportHours=(input.supportHours||"").trim().slice(0,120);
  if(supportEmail&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)||supportEmail.length>120))throw new Error("Enter a valid support email.");
  if(publicEmail&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(publicEmail)||publicEmail.length>120))throw new Error("Enter a valid company email.");
  if(input.publishContact&&!phone&&!publicEmail&&!supportPhone&&!supportEmail&&!whatsapp&&!input.address.trim())throw new Error("Enter at least one company contact before publishing.");
  state.organization = {
    legalName, city: input.city.trim().slice(0, 80), address: input.address.trim().slice(0, 180),
    phone, registrationNumber: input.registrationNumber.trim().slice(0, 40), publicEmail,supportPhone,supportEmail,whatsapp,supportHours, publishContact:input.publishContact===true
  };
  audit(state, actorId, "organization.update", legalName);
}
/** Explicitly published business details only. No personal or institutional records. */
export function publishedCompany(state:Pick<ControlState,"organization">) {
  const org=state.organization;
  return {name:org.legalName,contact:org.publishContact===true?{city:org.city,address:org.address,phone:org.phone,email:org.publicEmail||"",supportPhone:org.supportPhone||"",supportEmail:org.supportEmail||"",whatsapp:org.whatsapp||"",supportHours:org.supportHours||""}:null};
}
export function saveSecurity(state: ControlState, actorId: string, input: SecurityPolicy): void {
  requirePermission(state, actorId, "security.write");
  if (!Number.isInteger(input.sessionMinutes) || input.sessionMinutes < 5 || input.sessionMinutes > 240) throw new Error("Session length must be 5–240 minutes.");
  if (!Number.isInteger(input.passwordMinLength) || input.passwordMinLength < 12 || input.passwordMinLength > 64) throw new Error("Minimum password length must be 12–64.");
  if (!Number.isInteger(input.lockoutAttempts) || input.lockoutAttempts < 3 || input.lockoutAttempts > 10) throw new Error("Lockout attempts must be 3–10.");
  if (!Number.isInteger(input.lockoutMinutes) || input.lockoutMinutes < 5 || input.lockoutMinutes > 1440) throw new Error("Lockout must be 5–1440 minutes.");
  if (!Number.isInteger(input.quietHourStart) || !Number.isInteger(input.quietHourEnd) || input.quietHourStart < 0 || input.quietHourStart > 23 || input.quietHourEnd < 0 || input.quietHourEnd > 23) throw new Error("Quiet hours must be hours of the day.");
  state.security = { ...input, mfaRequiredForStaff: false };
  audit(state, actorId, "security.update", "Security policy saved");
}

function money(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0 || value > 10_000_000_000) throw new Error(label + " is out of range.");
  return value;
}
export function activeBusinessPolicy(state:ControlState):BusinessPolicy|undefined{
  return state.businessPolicies.find(p=>p.status==="approved");
}
export function validateBusinessLimits(input:BusinessLimits):BusinessLimits{
  if(!input||typeof input!=="object")throw new Error("Enter the institution policy.");
  const integer=(n:number,min:number,max:number,label:string)=>{if(!Number.isInteger(n)||n<min||n>max)throw new Error(label+" is outside the supported range.");return n;};
  const rate=(v:string)=>{if(typeof v!=="string"||!v.trim())throw new Error("Enter all rate ceilings.");percentMillionths(v);return v;};
  const minPrincipal=money(input.minPrincipalPesewas,"Minimum principal"),maxPrincipal=money(input.maxPrincipalPesewas,"Maximum principal");
  const minTerm=integer(input.minTermMonths,1,60,"Minimum term"),maxTerm=integer(input.maxTermMonths,1,60,"Maximum term");
  const minGuarantors=integer(input.minGuarantors,0,5,"Minimum guarantors"),maxGuarantors=integer(input.maxGuarantors,0,5,"Maximum guarantors");
  const minGrace=integer(input.minGraceDays,0,90,"Minimum grace days"),maxGrace=integer(input.maxGraceDays,0,90,"Maximum grace days");
  const branch=money(input.maxBranchApprovalPesewas,"Branch approval ceiling");
  if(minPrincipal<100||maxPrincipal<minPrincipal||maxTerm<minTerm||maxGuarantors<minGuarantors||maxGrace<minGrace||branch>maxPrincipal)throw new Error("Check minimum, maximum and approval limits.");
  return {minPrincipalPesewas:minPrincipal,maxPrincipalPesewas:maxPrincipal,minTermMonths:minTerm,maxTermMonths:maxTerm,
    maxAnnualRatePercent:rate(input.maxAnnualRatePercent),maxTermRatePercent:rate(input.maxTermRatePercent),maxLateAnnualRatePercent:rate(input.maxLateAnnualRatePercent),
    maxProcessingFeePesewas:money(input.maxProcessingFeePesewas,"Fixed processing fee ceiling"),maxProcessingFeeBps:integer(input.maxProcessingFeeBps,0,10000,"Processing fee percentage ceiling"),
    maxCollateralPesewas:money(input.maxCollateralPesewas,"Fixed collateral ceiling"),maxCollateralBps:integer(input.maxCollateralBps,0,10000,"Collateral percentage ceiling"),
    maxInstallmentToIncomeBps:integer(input.maxInstallmentToIncomeBps,1,10000,"Affordability ceiling"),minGuarantors,maxGuarantors,maxBranchApprovalPesewas:branch,minGraceDays:minGrace,maxGraceDays:maxGrace};
}
export function proposeBusinessPolicy(state:ControlState,actorId:string,input:BusinessLimits):BusinessPolicy{
  const actor=requirePermission(state,actorId,"organization.write");
  if(actor.branchId||!permissionsOf(state,actor).includes("scope.all"))throw new Error("Institution-wide authority is required.");
  if(state.businessPolicies.some(p=>p.status==="pending"))throw new Error("Resolve the pending policy first.");
  const limits=validateBusinessLimits(input);
  const policy:BusinessPolicy={...limits,id:crypto.randomUUID(),version:Math.max(0,...state.businessPolicies.map(p=>p.version))+1,status:"pending",proposedBy:actorId,createdAt:new Date().toISOString()};
  state.businessPolicies.push(policy);audit(state,actorId,"business_policy.propose",policy.id+" · Version "+policy.version);if(isSuperAdministrator(actor))decideBusinessPolicy(state,actorId,policy.id,true);return policy;
}
export function decideBusinessPolicy(state:ControlState,actorId:string,id:string,approve:boolean):void{
  const actor=requirePermission(state,actorId,"products.approve");
  if(actor.branchId||!permissionsOf(state,actor).includes("scope.all"))throw new Error("Institution-wide authority is required.");
  const p=state.businessPolicies.find(p=>p.id===id&&p.status==="pending");
  if(!p||p.proposedBy===actorId&&!isSuperAdministrator(actor))throw new Error("A different authorized officer must decide the policy.");
  if(approve){validateBusinessLimits(p);for(const old of state.businessPolicies)if(old.status==="approved")old.status="retired";}
  p.status=approve?"approved":"declined";p.approvedBy=actorId;p.decidedAt=new Date().toISOString();
  audit(state,actorId,approve?"business_policy.approve":"business_policy.decline",authorizationDetail(actor,p.id,"Version "+p.version));
}
export function assertProductPolicy(state:ControlState,product:Product):BusinessPolicy{
  const p=activeBusinessPolicy(state);
  if(!p)throw new Error("An approved institution business policy is required. Open Business policy in Settings.");
  validateProductAgainstPolicy(product,p);
  return p;
}
export function productMatchesPolicy(product:Product,p:BusinessPolicy|undefined):boolean {if(!p)return false;try{validateProductAgainstPolicy(product,p);return true;}catch{return false;}}
/** Optional independently approved range; legacy products retain their fixed interest rate. */
export function productRateRange(product:Product){
 const base=percentMillionths(product.annualRatePercent);
 if(product.manualRateMinPercent===undefined&&product.manualRateMaxPercent===undefined)return {min:base,max:base};
 if(typeof product.manualRateMinPercent!=="string"||typeof product.manualRateMaxPercent!=="string")throw new Error("Enter both minimum and maximum manual interest rates.");
 const min=percentMillionths(product.manualRateMinPercent),max=percentMillionths(product.manualRateMaxPercent);
 if(min>base||max<base||min>max)throw new Error("The default interest must be within the approved manual range.");
 return {min,max};
}
export function applicationProduct(product:Product,rate?:string,reason?:string):Product{
 const range=productRateRange(product),chosen=rate===undefined?product.annualRatePercent:rate,value=percentMillionths(chosen);
 if(value<range.min||value>range.max)throw new Error("Interest is outside the approved product range.");
 if((reason!==undefined&&reason.trim().length>180)||value!==percentMillionths(product.annualRatePercent)&&(typeof reason!=="string"||reason.trim().length<5))throw new Error("Explain the interest adjustment (5–180 characters).");
 return {...product,annualRatePercent:chosen};
}
/** Per-file financial terms. The category has no preconfigured price. Institution
 * ceilings and maker/checker remain authoritative; the snapshot is immutable after approval. */
export function resolveApplicationProduct(state:ControlState,target:Pick<ApplicationInput,"productId"|"loanTerms"|"manualRatePercent"|"manualRateReason">&{termMonths?:number}):{product:Product;businessPolicy:BusinessPolicy}{
 const terms=target.loanTerms;
 if(!terms){
  const legacy=state.products.find(p=>p.id===target.productId&&p.status==="approved"&&p.pricingVerified&&!p.id.startsWith("bs-test-v1-"));if(!legacy)throw Error("Choose a loan type and enter its terms.");
  const businessPolicy=assertProductPolicy(state,legacy);
  if(!servicingPolicyReady(legacy))throw Error("Legacy product is not ready for servicing. Choose a loan type.");
  return {product:applicationProduct(legacy,target.manualRatePercent,target.manualRateReason),businessPolicy};
 }
 const type=loanTypes(state).find(t=>t.id===target.productId);if(!type)throw Error("Choose a valid loan type.");
 const businessPolicy=activeBusinessPolicy(state);if(!businessPolicy)throw Error("An approved institution lending policy is required before preparing loans.");
 if(typeof terms!=="object"||!["FLAT","REDUCING"].includes(terms.method)||!["ANNUAL","FOR_THE_TERM"].includes(terms.rateBasis)||!["WEEKLY","MONTHLY"].includes(terms.frequency)||!["NONE","ANNUAL_DAILY","ONCE","RECURRING"].includes(terms.lateMode)||typeof terms.ratePercent!=="string"||typeof terms.lateRatePercent!=="string"||typeof terms.allowPartial!=="boolean")throw Error("Enter all loan terms.");
 const rate=percentMillionths(terms.ratePercent),late=percentMillionths(terms.lateRatePercent);
 if(terms.monthlyFlatRatePercent!==undefined){const monthly=percentMillionths(terms.monthlyFlatRatePercent);if(terms.rateBasis!=="FOR_THE_TERM"||terms.method!=="FLAT"||monthly<100000||!Number.isInteger(target.termMonths)||Number(target.termMonths)<1||monthly*Number(target.termMonths)!==rate)throw Error("Monthly flat interest must equal the rate for the entire loan duration.");}
 if(rate<100000)throw Error("Interest must be at least 0.1%.");
 if(terms.method==="REDUCING"&&terms.rateBasis!=="ANNUAL")throw Error("Reducing balance requires a yearly interest rate.");
 if(terms.lateMode==="NONE"?late!==0:late===0)throw Error("Enter a positive overdue percentage or choose no overdue charge.");
 if(terms.lateMode==="RECURRING"&&(!Number.isInteger(terms.lateIntervalDays)||terms.lateIntervalDays<1||terms.lateIntervalDays>365))throw Error("Choose a repeat period of 1–365 days.");
 if(terms.lateMode!=="RECURRING"&&terms.lateIntervalDays!==0)throw Error("Repeat period is only applicable to recurring charges.");
 if(!Number.isInteger(terms.graceDays)||terms.graceDays<0||terms.graceDays>90)throw Error("Enter a grace period of 0–90 days.");
 for(const n of [terms.processingFeeBps,terms.collateralBps])if(!Number.isInteger(n)||n<0||n>10000)throw Error("Fee and collateral percentages must be between 0 and 100.");
 money(terms.processingFeePesewas,"Processing fee");money(terms.collateralFixedPesewas,"Refundable collateral");
 const maxRate=terms.rateBasis==="ANNUAL"?businessPolicy.maxAnnualRatePercent:businessPolicy.maxTermRatePercent;if(rate>percentMillionths(maxRate))throw Error("The approved institution ceiling for this interest basis is "+maxRate+"%.");
 const ceiling=percentMillionths(businessPolicy.maxLateAnnualRatePercent);if(late>ceiling)throw Error("The approved overdue-rate ceiling is "+businessPolicy.maxLateAnnualRatePercent+"%.");
 // Recurring percentages are limited by a conservative 365-day equivalent;
 // the annual policy ceiling cannot be bypassed by a shorter charge period.
 if(terms.lateMode==="RECURRING"&&late*Math.ceil(365/terms.lateIntervalDays)>ceiling)throw Error("Recurring overdue charges exceed the approved annual late-interest ceiling. Use a lower percentage or longer repeat period.");
 const product:Product={...blankProduct(type.code,businessPolicy),id:type.id,name:type.name,version:1,status:"draft",pricingVerified:true,method:terms.method,rateBasis:terms.rateBasis,frequency:terms.frequency,annualRatePercent:terms.ratePercent,lateAnnualRatePercent:terms.lateRatePercent,lateMode:terms.lateMode,lateIntervalDays:terms.lateIntervalDays,lateInterestBasis:"OVERDUE_PRINCIPAL",graceDays:terms.graceDays,processingFeeBps:terms.processingFeeBps,processingFeePesewas:terms.processingFeePesewas,collateralBps:terms.collateralBps,collateralFixedPesewas:terms.collateralFixedPesewas,allowPartial:terms.allowPartial};
 validateProductAgainstPolicy(product,businessPolicy);return {product,businessPolicy};
}
export function lateTermsLabel(p:Pick<Product,"lateAnnualRatePercent"|"lateMode"|"lateIntervalDays"|"graceDays">):string{
 if(Number(p.lateAnnualRatePercent)===0||p.lateMode==="NONE")return "No overdue charge";
 const prefix=p.lateAnnualRatePercent+"% ";
 const time=p.lateMode==="ONCE"?"once per overdue instalment":p.lateMode==="RECURRING"?"every "+p.lateIntervalDays+" days overdue":"per year, accrued daily";
 return prefix+time+" on unpaid overdue principal, after "+p.graceDays+" grace days";
}
export function servicingPolicyReady(product:Product){
 return (Number(product.lateAnnualRatePercent)===0||product.lateInterestBasis==="OVERDUE_PRINCIPAL")&&product.earlySettlement==="CONTRACTUAL_REMAINING"&&!product.allowTopUp&&!product.allowRefinance&&product.surplus==="REJECT";
}
export function canOriginate(roleId:string,permissions:readonly string[]){return permissions.includes("lending.originate")&&(roleId==="super"||!permissions.some(p=>p==="lending.branch_review"||p==="lending.head_office"));}
export function validateProductAgainstPolicy(product:Product,p:BusinessLimits&{version?:number}):void {
  const rate=percentMillionths(product.annualRatePercent),late=percentMillionths(product.lateAnnualRatePercent);
  const ceiling=percentMillionths(product.rateBasis==="FOR_THE_TERM"?p.maxTermRatePercent:p.maxAnnualRatePercent);
  const range=productRateRange(product);
  if(range.max>ceiling)throw new Error("Product is outside institution policy v"+p.version+". Interest range exceeds the rate limit.");
  if(product.minPrincipalPesewas<p.minPrincipalPesewas||product.maxPrincipalPesewas>p.maxPrincipalPesewas||product.minTermMonths<p.minTermMonths||product.maxTermMonths>p.maxTermMonths||
    rate>ceiling||late>percentMillionths(p.maxLateAnnualRatePercent)||product.processingFeePesewas>p.maxProcessingFeePesewas||product.processingFeeBps>p.maxProcessingFeeBps||
    product.collateralFixedPesewas>p.maxCollateralPesewas||product.collateralBps>p.maxCollateralBps||product.maxInstallmentToIncomeBps>p.maxInstallmentToIncomeBps||
    product.minGuarantors<p.minGuarantors||product.minGuarantors>p.maxGuarantors||product.branchApprovalLimitPesewas>p.maxBranchApprovalPesewas||product.graceDays<p.minGraceDays||product.graceDays>p.maxGraceDays)
    throw new Error("Product is outside institution policy v"+p.version+". Revise the product before proceeding.");
}
export function saveProduct(state: ControlState, actorId: string, input: Product): Product {
  requirePermission(state, actorId, "products.propose");
  const code = input.code.trim().toUpperCase();
  if (!CODE.test(code)) throw new Error("Product code must be 2–16 letters or digits.");
  const name = input.name.trim();
  if (name.length < 3 || name.length > 80) throw new Error("Product name must be 3–80 characters.");
  if(input.method==="REDUCING"&&input.rateBasis==="FOR_THE_TERM")throw new Error("Reducing balance requires an annual rate until term-rate policy is confirmed.");
  if(!["ANNUAL","FOR_THE_TERM"].includes(input.rateBasis))throw new Error("Choose the interest rate basis explicitly.");
  if(!["FLAT","REDUCING"].includes(input.method)||!["WEEKLY","MONTHLY"].includes(input.frequency))throw new Error("Choose a valid interest method and frequency.");
  if(input.lateMode!==undefined||input.lateIntervalDays!==undefined)throw Error("Set overdue terms on the individual loan instead.");
  if(input.riskPremiumBps!==0)throw new Error("Risk charges are not supported. Set risk charge to zero.");
  percentMillionths(input.annualRatePercent);
  percentMillionths(input.lateAnnualRatePercent);
  if(Number(input.lateAnnualRatePercent)>0&&input.lateInterestBasis!=="OVERDUE_PRINCIPAL")throw new Error("Confirm the late interest calculation basis before saving.");
  if (!Number.isInteger(input.minTermMonths) || !Number.isInteger(input.maxTermMonths) || !Number.isInteger(input.graceDays) || !Number.isInteger(input.minGuarantors) || !Number.isInteger(input.processingFeeBps) || !Number.isInteger(input.collateralBps) || !Number.isInteger(input.riskPremiumBps) || !Number.isInteger(input.unearnedRebateBps) || !Number.isInteger(input.maxInstallmentToIncomeBps)) throw new Error("Terms, days and percentages must be whole numbers.");
  if (input.minTermMonths < 1 || input.maxTermMonths > 60 || input.minTermMonths > input.maxTermMonths) throw new Error("Term must sit inside 1–60 months.");
  const minPrincipal = money(input.minPrincipalPesewas, "Minimum principal");
  const maxPrincipal = money(input.maxPrincipalPesewas, "Maximum principal");
  if (minPrincipal < 100 || minPrincipal > maxPrincipal) throw new Error("Principal limits are invalid.");
  if (input.graceDays < 0 || input.graceDays > 90) throw new Error("Grace days must be 0–90.");
  if (input.processingFeeBps < 0 || input.collateralBps < 0 || input.unearnedRebateBps < 0 || input.processingFeeBps > 10_000 || input.collateralBps > 10_000 || input.riskPremiumBps > 5_000 || input.unearnedRebateBps > 10_000 || input.maxInstallmentToIncomeBps < 1 || input.maxInstallmentToIncomeBps > 10_000) throw new Error("A percentage is outside the allowed range.");
  if (input.minGuarantors < 0 || input.minGuarantors > 5) throw new Error("Guarantors must be 0–5.");
  const branchLimit = money(input.branchApprovalLimitPesewas, "Branch approval limit");
  if (branchLimit > maxPrincipal) throw new Error("Branch approval limit cannot exceed the product maximum.");
  if (input.earlySettlement === "CONTRACTUAL_REMAINING" && input.unearnedRebateBps !== 0) throw new Error("Full contractual settlement cannot hide a rebate.");
  if (input.earlySettlement === "REDUCING_ACCRUED" && input.unearnedRebateBps !== 10_000) throw new Error("Reducing settlement waives unearned scheduled interest in full.");
  if (input.allocationOrder.join(",") !== "PENALTY,INTEREST,PRINCIPAL") throw new Error("Receipts must clear penalty, then interest, then principal.");
  assertProductPolicy(state,input);
  const versions = state.products.filter(p => p.code === code);
  const version = versions.reduce((m, p) => Math.max(m, p.version), 0) + 1;
  const product: Product = {
    ...input, id: crypto.randomUUID(), code, version, name, status: "draft",
    processingFeePesewas: money(input.processingFeePesewas, "Processing fee"),
    processingFeeCapPesewas: input.processingFeeCapPesewas == null ? null : money(input.processingFeeCapPesewas, "Fee cap"),
    collateralFixedPesewas: money(input.collateralFixedPesewas, "Collateral"),
    proposedBy: actorId, approvedBy: null, pricingVerified:false, allocationOrder: ["PENALTY", "INTEREST", "PRINCIPAL"]
  };
  state.products.push(product);
  audit(state, actorId, "product.draft", code + " v" + version);
  return product;
}
export function submitProduct(state: ControlState, actorId: string, productId: string): void {
  requirePermission(state, actorId, "products.propose");
  const product = state.products.find(p => p.id === productId);
  if (!product || product.status !== "draft") throw new Error("Only a draft product can be submitted.");
  assertProductPolicy(state,product);
  product.status = "pending";
  audit(state, actorId, "product.submit", product.code + " v" + product.version);
}
export function decideProduct(state: ControlState, actorId: string, productId: string, approve: boolean, validated = false): void {
  const actor = requirePermission(state, actorId, "products.approve");
  const product = state.products.find(p => p.id === productId);
  if (!product || product.status !== "pending") throw new Error("This product is not waiting for approval.");
  if (product.proposedBy === actor.id&&!isSuperAdministrator(actor)) throw new Error("You cannot approve a product you proposed.");
  if (!approve) {
    product.status = "draft";
    audit(state, actorId, "product.return", product.code);
    return;
  }
  if (!validated) throw new Error("Validate the canonical repayment schedule before approval.");
  assertProductPolicy(state,product);
  product.pricingVerified=true;
  for (const other of state.products) {
    if (other.code === product.code && other.status === "approved") other.status = "retired";
  }
  product.status = "approved";
  product.approvedBy = actor.id;
  audit(state, actorId, "product.approve", authorizationDetail(actor,product.id,product.code+" v"+product.version));
}

/** Fees are product rules; all repayment/interest amounts come from Kotlin. */
export function contractInput(product:Product, principalPesewas:number, termMonths:number){
  money(principalPesewas,"Principal");
  if(!Number.isInteger(termMonths)||termMonths<1||termMonths>60||termMonths<product.minTermMonths||termMonths>product.maxTermMonths||principalPesewas<product.minPrincipalPesewas||principalPesewas>product.maxPrincipalPesewas)throw new Error("Amount or term is outside the product.");
  percentMillionths(product.annualRatePercent);
  if(product.method==="REDUCING"&&product.rateBasis==="FOR_THE_TERM")throw new Error("Reducing balance requires an annual rate until term-rate policy is confirmed.");
  if(!["ANNUAL","FOR_THE_TERM"].includes(product.rateBasis))throw new Error("Confirm the rate basis.");
  if(product.riskPremiumBps!==0)throw new Error("Risk charge is unsupported; revise the product.");
  let fee=money(product.processingFeePesewas,"Fee")+mulBps(principalPesewas,product.processingFeeBps);
  if(product.processingFeeCapPesewas!=null)fee=Math.min(fee,money(product.processingFeeCapPesewas,"Fee cap"));
  const collateral=money(product.collateralFixedPesewas,"Collateral")+mulBps(principalPesewas,product.collateralBps);
  if(fee+collateral>=principalPesewas)throw new Error("Fees and held collateral must leave positive customer cash.");
  return {principalPesewas,termMonths,annualRatePercent:product.annualRatePercent,rateBasis:product.rateBasis,method:product.method,frequency:product.frequency,processingFeePesewas:fee,newCollateralPesewas:collateral};
}
function effectiveRate(cash:number,schedule:ContractRow[],frequency:Product["frequency"]):number|null{
  // Informational cash-flow yield, excluding refundable collateral from the financing cost.
  const npv=(r:number)=>schedule.reduce((sum,row,i)=>sum+row.paymentPesewas/Math.pow(1+r,i+1),0)-cash;
  if(npv(0)<=0)return 0;let high=1;while(high<1e8&&npv(high)>0)high*=2;if(npv(high)>0)return null;
  let low=0;for(let i=0;i<100;i++){const mid=(low+high)/2;if(npv(mid)>0)low=mid;else high=mid;}
  const annual=Math.expm1(Math.log1p((low+high)/2)*(frequency==="WEEKLY"?48:12))*100;
  return Number.isFinite(annual)&&annual<1e12?Math.round(annual*100)/100:null;
}
export function priceProduct(product:Product,principalPesewas:number,termMonths:number,incomePesewas:number,canonical:CanonicalContract,otherMonthlyDebtPesewas=0):PriceResult {
  const input=contractInput(product,principalPesewas,termMonths),q=canonical.quote,rows=canonical.schedule;
  const count=product.frequency==="WEEKLY"?termMonths*4:termMonths;
  const valid=(n:number)=>Number.isSafeInteger(n)&&n>=0;
  if(!q||!Array.isArray(rows)||rows.length!==count||q.instalments!==count||q.method!==product.method||q.principalPesewas!==principalPesewas||q.netCashPesewas!==principalPesewas-input.processingFeePesewas-input.newCollateralPesewas||!valid(q.interestPesewas)||q.repaymentPesewas!==principalPesewas+q.interestPesewas)throw new Error("Pricing service returned an inconsistent contract.");
  let principal=0,interest=0,payment=0,balance=principalPesewas;
  for(let i=0;i<rows.length;i++){const row=rows[i];if(row.number!==i+1||![row.principalPesewas,row.interestPesewas,row.paymentPesewas,row.principalBalancePesewas].every(valid)||row.paymentPesewas!==row.principalPesewas+row.interestPesewas)throw new Error("Invalid schedule row.");balance-=row.principalPesewas;if(balance!==row.principalBalancePesewas)throw new Error("Schedule balance mismatch.");principal+=row.principalPesewas;interest+=row.interestPesewas;payment+=row.paymentPesewas;}
  if(balance!==0||principal!==principalPesewas||interest!==q.interestPesewas||payment!==q.repaymentPesewas)throw new Error("Schedule does not reconcile.");
  if(product.method==="REDUCING"&&percentMillionths(product.annualRatePercent)>0&&q.interestPesewas===0)throw new Error("Reducing interest rounds to zero; review product limits.");
  const max=Math.max(...rows.map(r=>r.paymentPesewas));
  const monthly=product.frequency==="WEEKLY"?Math.max(...rows.map((_,i)=>rows.slice(i,i+4).reduce((sum,r)=>sum+r.paymentPesewas,0))):max;
  const reasons:string[]=[];
  if(!valid(incomePesewas)||!valid(otherMonthlyDebtPesewas))throw new Error("Invalid income or debt.");
  if(incomePesewas>0&&monthly+otherMonthlyDebtPesewas>mulBps(incomePesewas,product.maxInstallmentToIncomeBps))reasons.push("Combined monthly repayment exceeds the affordability limit.");
  return {processingFeePesewas:input.processingFeePesewas,collateralPesewas:input.newCollateralPesewas,riskPremiumPesewas:0,interestPesewas:q.interestPesewas,repaymentPesewas:q.repaymentPesewas,instalments:count,instalmentPesewas:max,monthlyCommitmentPesewas:monthly,netBeforeOldLoanPesewas:q.netCashPesewas,totalCostPesewas:q.interestPesewas+input.processingFeePesewas,effectiveAnnualRatePercent:effectiveRate(principalPesewas-input.processingFeePesewas,rows,product.frequency),effectiveRateBasis:"CONTRACT_YEAR_EXCLUDING_HELD_COLLATERAL",schedule:rows,eligible:reasons.length===0,reasons,approvalChain:principalPesewas<=product.branchApprovalLimitPesewas?["Credit Officer","Branch Manager"]:["Credit Officer","Branch Manager","Head Office"]};
}

export function createCustomer(state: ControlState, actorId: string, input: { name: string; phone: string; branchId: string }): Customer {
  const actor = requirePermission(state, actorId, "customers.write");
  const branch = state.branches.find(item => item.id === input.branchId && item.active && !item.id.startsWith("bs-test-v1-"));
  if (!branch) throw new Error("Choose an active branch.");
  branchOk(state, actor, branch.id, false);
  const phone = normalizePhone(input.phone);
  if (state.customers.some(item => item.phone === phone || item.alternatePhone === phone)) throw new Error("A customer already uses that phone number. Restore the existing record instead.");
  const customer: Customer = { id: crypto.randomUUID(), name: cleanName(input.name), phone, branchId: branch.id, createdBy: actorId, active: true };
  state.customers.push(customer);
  audit(state, actorId, "customer.create", branch.code);
  return customer;
}
export function setCustomerActive(state:ControlState,actorId:string,id:string,active:boolean){
  const actor=requirePermission(state,actorId,"customers.write");const customer=state.customers.find(c=>c.id===id);if(!customer)throw new Error("Customer not found.");branchOk(state,actor,customer.branchId,false);
  if(!active&&state.applications.some(a=>a.customerId===id&&["submitted","recommended","approved"].includes(a.status)&&!state.servicing?.accounts.some(ac=>ac.applicationId===a.id&&totalDue(ac)===0&&ac.collateralReturnedPesewas===ac.collateralHeldPesewas)))throw new Error("Resolve pending applications, loan balances and held collateral first.");
  if(active&&state.customers.some(c=>c.id!==id&&c.active&&c.phone===customer.phone))throw new Error("Another active customer uses this phone.");
  customer.active=active;
  if(!active&&state.customerPortal){state.customerPortal.sessions=state.customerPortal.sessions.filter(s=>s.customerId!==id);state.customerPortal.challenges=state.customerPortal.challenges.filter(c=>c.phone!==customer.phone);}
  audit(state,actorId,"customer.status",active?"Activated":"Deactivated");
}
export function recordIdentityReview(state:ControlState,actorId:string,id:string,reference:string){
  const actor=actorOf(state,actorId);if(!permissionsOf(state,actor).some(p=>["customers.write","lending.branch_review","lending.head_office"].includes(p)))throw new Error("Independent evidence reviewer permission required.");const customer=state.customers.find(c=>c.id===id&&c.active);if(!customer)throw new Error("Customer not found.");branchOk(state,actor,customer.branchId,false);
  if(!isSuperAdministrator(actor)&&customer.createdBy===actorId)throw new Error("Independent branch reviewer required.");
  if(!/^[A-Za-z0-9._/-]{4,80}$/.test(reference))throw new Error("Enter an evidence reference, not a Ghana Card number.");
  customer.identityReviewRef=reference;customer.identityReviewedBy=actorId;audit(state,actorId,"customer.identity_review",authorizationDetail(actor,customer.id,"Evidence reference recorded"));
}
export type ApplicationInput={id?:string;loanTerms?:LoanTerms;manualRatePercent?:string;manualRateReason?:string;customerId:string;productId:string;principalPesewas:number;termMonths:number;purpose:string;guarantors:number;monthlyIncomePesewas:number;externalDebtPesewas?:number;incomeEvidenceRef?:string;guarantorEvidence?:GuarantorInput[]};
export function existingCommitment(state:ControlState,customerId:string,exclude?:string):number {
  let sum=0;for(const a of state.applications.filter(a=>a.customerId===customerId&&a.id!==exclude&&!state.servicing?.accounts.some(ac=>ac.applicationId===a.id&&totalDue(ac)===0)&&["submitted","recommended","approved"].includes(a.status))){
    if(!a.price)throw new Error("Existing application requires a verified pricing review.");
    if(!a.policy||!a.price.schedule?.length)throw new Error("Existing application requires a verified pricing review.");
    const ac=state.servicing?.accounts.find(ac=>ac.applicationId===a.id);const rows=ac?ac.dues.map(d=>({paymentPesewas:d.paymentPesewas-d.principalPaid-d.interestPaid})):a.price.schedule;const date=new Date().toISOString().slice(0,10);const arrears=ac?ac.dues.filter(d=>d.date<date).reduce((n,d)=>n+d.paymentPesewas-d.principalPaid-d.interestPaid,0):0;const monthly=a.policy.frequency==="WEEKLY"?Math.max(0,...rows.map((_,i)=>rows.slice(i,i+4).reduce((total,r)=>total+r.paymentPesewas,0))):Math.max(0,...rows.map(r=>r.paymentPesewas));sum+=Math.max(monthly,arrears)+(ac?.lateInterest?totalDue(ac)-rows.reduce((n,d)=>n+d.paymentPesewas,0):0);
  }return sum;
}
// Retain a masked number only from this officer's own existing draft, never from
// a caller-selected loan or customer. The submitted mask is checked for stale edits.
export function validateGuarantors(input:GuarantorInput[]|undefined,borrowerPhone:string,principal:number,minimum:number,maximum:number,previous?:GuarantorEvidence[]):GuarantorEvidence[]{
 const entries=input??[];
 if(!Array.isArray(entries)||entries.length<minimum||entries.length>maximum)throw new Error("Record "+minimum+"–"+maximum+" guarantors for this product.");
 const phones=new Set<string>(),retained=new Set<number>();
 function field(value:unknown,max:number,label:string,min=0){const out=typeof value==="string"?value.trim().replace(/\s+/g," "):"";if(out.length<min||out.length>max)throw new Error(label+" is "+(min?"required":"too long")+".");return out;}
 return entries.map((g,i)=>{
  const label="Guarantor "+(i+1)+": ";
  if(!g||typeof g!=="object")throw new Error(label+"Enter guarantor details.");
  const name=field(g.name,80,label+"Full name",3);
  let phone:string;
  if(g.retainPhoneAt!==undefined){
   const index=g.retainPhoneAt,prior=Number.isInteger(index)&&index>=0?previous?.[index]:undefined;
   if(!prior||retained.has(index)||g.phone!==maskPhone(prior.phone))throw new Error(label+"Existing number changed. Reopen the draft or enter the number.");
   retained.add(index);phone=normalizePhone(prior.phone);
  }else{try{phone=normalizePhone(typeof g.phone==="string"?g.phone:"");}catch{throw new Error(label+"Enter a valid Ghana mobile number.");}}
  if(phone===borrowerPhone||phones.has(phone))throw new Error(label+"Use a distinct number different from the borrower.");
  phones.add(phone);
  const relationship=field(g.relationship,40,label+"Relationship",3);
  if(!(guarantorRelationships as readonly string[]).includes(relationship))throw new Error(label+"Choose a relationship to the borrower.");
  const residentialArea=field(g.residentialArea,100,label+"Town or residential area",3);
  const occupation=field(g.occupation,100,label+"Occupation");
  const identityRef=field(g.identityRef,100,label+"Identity evidence reference");
  const consentRef=field(g.consentRef,100,label+"Consent evidence reference",4);
  const liabilityPesewas=money(g.liabilityPesewas,label+"Agreed liability");
  if(liabilityPesewas<=0||liabilityPesewas>principal)throw new Error(label+"Agreed liability must be greater than zero and no more than the loan principal.");
  if(g.consentConfirmed!==true)throw new Error(label+"Confirm that consent to the stated liability is documented.");
  return {name,phone,relationship,residentialArea,occupation:occupation||undefined,identityRef:identityRef||undefined,consentRef,liabilityPesewas,consentConfirmed:true};
 });
}
export function saveApplication(state:ControlState,actorId:string,input:ApplicationInput,canonical:CanonicalContract):Application{
  const actor=requirePermission(state,actorId,"lending.originate");
  if(!canOriginate(actor.roleId,permissionsOf(state,actor)))throw new Error("Use an authorized originator account.");
  const customer=state.customers.find(c=>c.id===input.customerId&&c.active&&!c.id.startsWith("bs-test-v1-"));if(!customer)throw new Error("Choose an active customer.");branchOk(state,actor,customer.branchId,false);
  const {product:pricingProduct,businessPolicy}=resolveApplicationProduct(state,input);
  const product=pricingProduct;
  const previous=input.id?state.applications.find(a=>a.id===input.id&&a.status==="draft"&&a.originatedBy===actorId):null;
  if(input.id&&!previous)throw new Error("Only your own draft can be edited.");
  const purpose=input.purpose.trim().replace(/\s+/g," ");if(purpose.length<3||purpose.length>140)throw new Error("Enter the purpose of the loan.");
  if(previous&&previous.customerId!==customer.id)throw new Error("The borrower on an existing loan cannot be changed.");
  const evidence=validateGuarantors(input.guarantorEvidence,customer.phone,input.principalPesewas,product.minGuarantors,businessPolicy.maxGuarantors,previous?.guarantorEvidence);
  if(!Number.isSafeInteger(input.monthlyIncomePesewas)||input.monthlyIncomePesewas<=0||input.monthlyIncomePesewas>10_000_000_000)throw new Error("Enter the customer's monthly income.");
  const external=money(input.externalDebtPesewas??0,"External monthly debt");
  const incomeEvidence=String(input.incomeEvidenceRef||"").trim().slice(0,100);
  const price=priceProduct(pricingProduct,input.principalPesewas,input.termMonths,input.monthlyIncomePesewas,canonical,external+existingCommitment(state,customer.id,previous?.id));
  if(!price.eligible)throw new Error(price.reasons[0]||"Application is not affordable.");
  const app:Application={loanTerms:input.loanTerms?{monthlyFlatRatePercent:input.loanTerms.monthlyFlatRatePercent,ratePercent:pricingProduct.annualRatePercent,rateBasis:pricingProduct.rateBasis,method:pricingProduct.method,frequency:pricingProduct.frequency,lateMode:pricingProduct.lateMode!,lateRatePercent:pricingProduct.lateAnnualRatePercent,lateIntervalDays:pricingProduct.lateIntervalDays!,graceDays:pricingProduct.graceDays,processingFeeBps:pricingProduct.processingFeeBps,processingFeePesewas:pricingProduct.processingFeePesewas,collateralBps:pricingProduct.collateralBps,collateralFixedPesewas:pricingProduct.collateralFixedPesewas,allowPartial:pricingProduct.allowPartial}:undefined,manualRatePercent:pricingProduct.annualRatePercent,manualRateReason:input.loanTerms?undefined:input.manualRateReason?.trim()||undefined,createdAt:previous?.createdAt||(!previous?new Date().toISOString():undefined),updatedAt:new Date().toISOString(),id:previous?.id||crypto.randomUUID(),customerId:customer.id,productId:product.id,branchId:customer.branchId,principalPesewas:input.principalPesewas,termMonths:input.termMonths,purpose,guarantors:evidence.length,guarantorEvidence:evidence,monthlyIncomePesewas:input.monthlyIncomePesewas,externalDebtPesewas:external,incomeEvidenceRef:incomeEvidence,status:"draft",originatedBy:actorId,reviewedBy:null,decidedBy:null,feePesewas:price.processingFeePesewas,interestPesewas:price.interestPesewas,repaymentPesewas:price.repaymentPesewas,price,policy:structuredClone(pricingProduct),businessPolicyVersion:businessPolicy.version,decisionReason:previous?.decisionReason};
  if(previous)Object.assign(previous,app);else state.applications.push(app);
  audit(state,actorId,"application.draft",app.id+" · "+product.code);return previous||app;
}
export function submitApplication(state:ControlState,actorId:string,applicationId:string,canonical:CanonicalContract):void{
  const actor=requirePermission(state,actorId,"lending.originate");const app=state.applications.find(a=>a.id===applicationId);
  if(!app||app.status!=="draft"||app.originatedBy!==actor.id)throw new Error("You can only submit your own draft.");
  const customer=state.customers.find(c=>c.id===app.customerId&&c.active);
  const verified=state.customerPortal?.kyc.find(k=>k.customerId===customer?.id&&k.status==="verified"&&k.method==="authorized_biometric"&&k.reference&&k.verifiedBy&&k.verifiedAt);
  if(!customer||!verified?.verifiedBy||!isSuperAdministrator(actor)&&(verified.verifiedBy===actorId||verified.verifiedBy===customer.createdBy&&!verified.directAdministrator))throw new Error("Verified customer identity and independent evidence reviewer are required.");
  if(!app.incomeEvidenceRef||!app.guarantorEvidence||app.externalDebtPesewas===undefined)throw new Error("Income, debt and guarantor evidence are required.");
  const {product:pricingProduct,businessPolicy}=resolveApplicationProduct(state,app);
  const product=pricingProduct;
  validateGuarantors(app.guarantorEvidence,customer.phone,app.principalPesewas,product.minGuarantors,businessPolicy.maxGuarantors);
  const price=priceProduct(pricingProduct,app.principalPesewas,app.termMonths,app.monthlyIncomePesewas,canonical,app.externalDebtPesewas+existingCommitment(state,app.customerId,app.id));
  if(!price.eligible)throw new Error(price.reasons[0]||"Application is not affordable.");
  app.updatedAt=new Date().toISOString();app.price=price;app.businessPolicyVersion=businessPolicy.version;app.identityReviewedBy=verified.verifiedBy;app.policy=structuredClone(pricingProduct);app.feePesewas=price.processingFeePesewas;app.interestPesewas=price.interestPesewas;app.repaymentPesewas=price.repaymentPesewas;app.status="submitted";app.reviewedBy=null;app.decidedBy=null;
  audit(state,actorId,"application.submit",app.id+" · "+product.code);
  if(isSuperAdministrator(actor)){app.status="approved";app.reviewedBy=actor.id;app.decidedBy=actor.id;app.decisionReason=undefined;app.price.approvalChain=["Super Administrator"];audit(state,actorId,"application.approve",authorizationDetail(actor,app.id,"Approved, not released"));}
}
function decisionNote(reason:string){const note=reason.trim();if(note.length<5||note.length>240)throw new Error("Provide a reason (5–240 characters).");return note;}
export function reviewApplication(state:ControlState,actorId:string,applicationId:string,recommend:boolean,reason="",returnToOfficer=false):void{
  const actor=requirePermission(state,actorId,"lending.branch_review");
  if(!isSuperAdministrator(actor)&&permissionsOf(state,actor).includes("lending.originate"))throw new Error("Use an independent branch approver account.");
  const app=state.applications.find(a=>a.id===applicationId&&a.status==="submitted");if(!app)throw new Error("Application is not waiting for branch review.");if(app.originatedBy===actor.id&&!isSuperAdministrator(actor))throw new Error("You cannot review your own application.");branchOk(state,actor,app.branchId,false);
  app.updatedAt=new Date().toISOString();if(!recommend){app.decisionReason=decisionNote(reason);app.status=returnToOfficer?"draft":"declined";app.reviewedBy=actor.id;audit(state,actorId,returnToOfficer?"application.return":"application.decline",authorizationDetail(actor,app.id,"Branch decision"));return;}
  if(!app.policy||!app.price||!app.identityReviewedBy)throw new Error("Return the legacy file for repricing.");
  app.reviewedBy=actor.id;app.decisionReason=undefined;
  if(isSuperAdministrator(actor)||app.principalPesewas<=app.policy.branchApprovalLimitPesewas&&app.identityReviewedBy!==actor.id){app.status="approved";app.decidedBy=actor.id;if(isSuperAdministrator(actor))app.price.approvalChain=["Super Administrator"];audit(state,actorId,"application.approve",authorizationDetail(actor,app.id,"Approved, not released"));}else{app.status="recommended";audit(state,actorId,"application.recommend",app.identityReviewedBy===actor.id?"Independent Head Office approval required":"Above branch limit");}
}
export function decideApplication(state:ControlState,actorId:string,applicationId:string,approve:boolean,reason="",returnToOfficer=false):void{
  const actor=requirePermission(state,actorId,"lending.head_office");
  const app=state.applications.find(a=>a.id===applicationId&&a.status==="recommended");if(!app)throw new Error("Head Office only decides recommended applications.");
  if(actor.branchId||!isSuperAdministrator(actor)&&(app.originatedBy===actor.id||app.reviewedBy===actor.id))throw new Error("Head Office must be an independent officer.");
  if(approve&&(!app.policy||!app.price||!app.identityReviewedBy||app.identityReviewedBy===actor.id&&!isSuperAdministrator(actor)))throw new Error("Independent evidence reviewer cannot approve; return legacy files for repricing.");
  if(!approve)app.decisionReason=decisionNote(reason);else app.decisionReason=undefined;
  app.updatedAt=new Date().toISOString();app.status=approve?"approved":returnToOfficer?"draft":"declined";app.decidedBy=actor.id;if(approve&&isSuperAdministrator(actor)&&app.price)app.price.approvalChain=["Super Administrator"];audit(state,actorId,approve?"application.approve":returnToOfficer?"application.return":"application.decline",authorizationDetail(actor,app.id,"Final decision; approved files are not released"));
}
export function cancelApplication(state:ControlState,actorId:string,id:string,reason:string):void {
  const actor=actorOf(state,actorId),permissions=permissionsOf(state,actor);
  if(!isSuperAdministrator(actor)&&permissions.includes("lending.originate")||!permissions.some(p=>p==="lending.branch_review"||p==="lending.head_office"))throw new Error("Independent cancellation approver required.");
  const app=state.applications.find(a=>a.id===id&&a.status==="approved");
  if(!app||state.servicing?.accounts.some(a=>a.applicationId===id)||state.servicing?.plans.some(p=>p.applicationId===id&&p.status==="planned"))throw new Error("Only an approved file without a release plan or account may be cancelled.");
  branchOk(state,actor,app.branchId,false);
  if(!isSuperAdministrator(actor)&&[app.originatedBy,app.decidedBy].includes(actor.id))throw new Error("A different approver must cancel this file.");
  app.decisionReason=decisionNote(reason);app.cancelledBy=actor.id;app.cancelledAt=new Date().toISOString();app.updatedAt=app.cancelledAt;app.status="cancelled";
  audit(state,actorId,"application.cancel",authorizationDetail(actor,app.id,"Cancelled before release"));
}
export function setupAllowedForEnvironment(env:Record<string,string|undefined>):boolean {
  const local=!env.RAILWAY_SERVICE_NAME&&env.BLUE_SPARK_LOCAL_TEST==="true";
  let privateDatabase=false;try{privateDatabase=new URL(env.BLUE_SPARK_DATABASE_URL||"").hostname.endsWith(".railway.internal");}catch{/* No private database configured. */}
  const staff=env.RAILWAY_SERVICE_NAME==="blue-spark-staff"&&privateDatabase&&Buffer.from(env.BLUE_SPARK_CONTROL_KEY||"","base64").length===32;
  return (local||staff)&&/^[a-f0-9]{64}$/.test(env.BLUE_SPARK_SETUP_TOKEN||"")&&!!env.BLUE_SPARK_SETUP_PHONE;
}
/** Emergency owner recovery is only enabled by a new deployment secret, for a bounded time. */
export function adminRecoveryEnvironment(env:Record<string,string|undefined>,now:number):{phone:string;token:string;expiresAt:number}|null{
  let privateDatabase=false;
  try{privateDatabase=new URL(env.BLUE_SPARK_DATABASE_URL||"").hostname.endsWith(".railway.internal");}catch{return null;}
  if(env.RAILWAY_SERVICE_NAME!=="blue-spark-staff"||!privateDatabase||Buffer.from(env.BLUE_SPARK_CONTROL_KEY||"","base64").length!==32)return null;
  const token=env.BLUE_SPARK_ADMIN_RECOVERY_TOKEN||"",expiresAt=Number(env.BLUE_SPARK_ADMIN_RECOVERY_EXPIRES_AT||"");
  if(!/^[a-f0-9]{64}$/.test(token)||!Number.isSafeInteger(expiresAt)||expiresAt<=now||expiresAt-now>4*60*60_000)return null;
  try{return {token,expiresAt,phone:normalizePhone(env.BLUE_SPARK_ADMIN_RECOVERY_PHONE||"")};}catch{return null;}
}
export function emergencyAdminAvailable(state:ControlState,phone:string,tokenHash:string):boolean{
  return /^[a-f0-9]{64}$/.test(tokenHash)&&!state.usedAdminRecoveryHashes.includes(tokenHash)&&state.staff.some(s=>s.phone===phone&&s.roleId==="super"&&s.status==="active"&&s.branchId===null);
}
export function recoverAdministrator(state:ControlState,phone:string,tokenHash:string,password:string,passwordHash:string):Staff{
  if(!emergencyAdminAvailable(state,phone,tokenHash))throw new Error("Recovery code is invalid, expired or already used.");
  const staff=state.staff.find(s=>s.phone===phone)!;
  changePassword(state,staff.id,password,passwordHash);
  state.usedAdminRecoveryHashes.push(tokenHash);
  for(const r of state.recoveries)if(r.staffId===staff.id&&["sent","sending"].includes(r.status)){r.status="revoked";r.tokenHash="";}
  audit(state,staff.id,"staff.admin_recovery","One-time Railway administrator recovery completed; previous sessions revoked.");
  return staff;
}
export const INVITE_LIFETIME_MS = 4 * 60 * 60_000;
export const RECOVERY_LIFETIME_MS = 15 * 60_000;
function inviteAdmin(state: ControlState, actorId: string) {
  const actor = requirePermission(state, actorId, "staff.grant_admin");
  if (actor.roleId !== "super") throw new Error("Only a Super Administrator can invite staff.");
  return actor;
}
export function inviteStatus(invite: StaffInvite | StaffRecovery, now: number): InviteStatus {
  return (invite.status === "sending" || invite.status === "sent") && now >= invite.expiresAt ? "expired" : invite.status;
}
export function reserveStaffInvite(state: ControlState, actorId: string, input:{name?:string;phone:string;roleId:string;branchId:string|null;sharePercentage?:unknown;shareReference?:unknown}, tokenHash:string, now:number): StaffInvite {
  inviteAdmin(state, actorId);
  const phone = normalizePhone(input.phone);
  const name = input.name?.trim()?cleanName(input.name):"Invited account";
  if (state.staff.some(s => s.phone === phone)) throw new Error("This number already belongs to a staff account.");
  const role = state.roles.find(r => r.id === input.roleId);
  if (!role) throw new Error("Choose a role.");
  const branchId = role.permissions.includes("scope.all") || role.id === "super" || role.id==="shareholder" ? null : input.branchId;
  if (branchId === null && !role.permissions.includes("scope.all") && role.id !== "super" && role.id!=="shareholder") throw new Error("Choose an active branch.");
  if (branchId && !state.branches.some(b => b.id === branchId && b.active)) throw new Error("Choose an active branch.");
  if (state.invites.some(i => i.phone === phone && ["sending","sent"].includes(inviteStatus(i,now)))) throw new Error("This number already has an unexpired invitation. Revoke it first.");
  if (state.invites.filter(i=>i.phone===phone && now-i.issuedAt<86_400_000).length>=5 || state.invites.filter(i=>now-i.issuedAt<86_400_000).length>=30) throw new Error("Invitation limit reached. Try again later.");
  if (!/^[a-f0-9]{64}$/.test(tokenHash)) throw new Error("Invalid invitation.");
  const shareBps=input.sharePercentage===undefined||input.sharePercentage===""?0:percentageBps(input.sharePercentage);
  if(role.id==="shareholder"&&!shareBps)throw Error("Enter the shareholder ownership percentage.");
  const shareReference=String(input.shareReference||"").trim();if(shareBps&&(shareReference.length<3||shareReference.length>140))throw Error("Enter the supporting ownership register reference.");
  assertShareAllocation(state,shareBps,now);
  const invite: StaffInvite = { shareBps,shareReference:shareBps?shareReference:undefined,id:crypto.randomUUID(), name, phone, roleId:role.id, branchId, issuedBy:actorId, issuedAt:now, expiresAt:now+INVITE_LIFETIME_MS, tokenHash, status:"sending" };
  state.invites.push(invite);
  audit(state, actorId, "staff.invite", role.name);
  return invite;
}
export function finishStaffInvite(state: ControlState,id:string,accepted:boolean,now:number):boolean {
  const invite=state.invites.find(i=>i.id===id);
  if(!invite||invite.status!=="sending")return false;
  invite.status=accepted&&now<invite.expiresAt?"sent":"failed";
  if(invite.status==="failed")invite.tokenHash="";
  audit(state,invite.issuedBy,accepted&&invite.status==="sent"?"staff.invite_sent":"staff.invite_failed",invite.roleId);
  return invite.status==="sent";
}
export function revokeStaffInvite(state: ControlState,actorId:string,id:string):void {
  inviteAdmin(state,actorId);
  const invite=state.invites.find(i=>i.id===id);
  if(!invite||!["sent","sending"].includes(invite.status))throw new Error("Invitation is not active.");
  state.invites=state.invites.filter(i=>i.id!==id);
  audit(state,actorId,"staff.invite_revoked","Invitation removed; no recipient details retained.");
}
export function acceptStaffInvite(state:ControlState,tokenHash:string,phone:string,password:string,passwordHash:string,now:number,profile?:{name:string;dateOfBirth:string;email?:string}): Staff {
  if(!/^[a-f0-9]{64}$/.test(tokenHash))throw new Error("Invitation is invalid or expired.");
  const invite=state.invites.find(i=>i.tokenHash===tokenHash && i.status==="sent" && i.expiresAt>now);
  if(!invite||normalizePhone(phone)!==invite.phone)throw new Error("Invitation is invalid or expired.");
  inviteAdmin(state,invite.issuedBy);
  if(!profile||!invite.otp||invite.otp.status!=="verified"||invite.otp.expiresAt<=now)throw Error("Verify your mobile number before activation.");
  assertShareAllocation(state,invite.shareBps||0,now,"",invite.id);
  const staff=createStaff(state,invite.issuedBy,{name:profile.name,phone:invite.phone,roleId:invite.roleId,branchId:invite.branchId,password},passwordHash);
  staff.dateOfBirth=profile.dateOfBirth;staff.email=profile.email;staff.phoneVerifiedAt=new Date(now).toISOString();staff.mustChangePassword=false;
  if(invite.shareBps)recordSharePosition(state,state.staff.find(x=>x.id===invite.issuedBy)!,staff.id,invite.shareBps,0,invite.shareReference||"Invitation register",now,invite.id);
  staff.mustChangePassword=false;
  invite.status="accepted";invite.tokenHash="";delete invite.otp;
  audit(state,staff.id,"staff.invite_accepted",invite.roleId);
  return staff;
}
export function reserveStaffRecovery(state:ControlState,phone:string,tokenHash:string,now:number): StaffRecovery|null {
  const staff=state.staff.find(s=>s.phone===phone&&s.status==="active");
  if(!staff)return null;
  if(state.recoveries.filter(r=>r.staffId===staff.id&&now-r.issuedAt<60*60_000).length>=3 || state.recoveries.filter(r=>now-r.issuedAt<60*60_000).length>=30)return null;
  if(state.recoveries.some(r=>r.staffId===staff.id&&now-r.issuedAt<60_000))return null;
  for(const r of state.recoveries)if(r.staffId===staff.id&&["sent","sending"].includes(r.status)){r.status="revoked";r.tokenHash="";}
  const r:StaffRecovery={id:crypto.randomUUID(),staffId:staff.id,issuedAt:now,expiresAt:now+RECOVERY_LIFETIME_MS,tokenHash,status:"sending"};
  state.recoveries.push(r);return r;
}
export function finishStaffRecovery(state:ControlState,id:string,accepted:boolean,now:number):void{
  const r=state.recoveries.find(x=>x.id===id);
  if(!r||r.status!=="sending")return;
  r.status=accepted&&now<r.expiresAt?"sent":"failed";if(r.status==="failed")r.tokenHash="";
}
export function acceptStaffRecovery(state:ControlState,tokenHash:string,phone:string,password:string,passwordHash:string,now:number):void {
  if(!/^[a-f0-9]{64}$/.test(tokenHash))throw new Error("Recovery link is invalid or expired.");
  const r=state.recoveries.find(x=>x.tokenHash===tokenHash&&x.status==="sent"&&x.expiresAt>now);
  const staff=r&&state.staff.find(s=>s.id===r.staffId&&s.status==="active"&&s.phone===normalizePhone(phone));
  if(!r||!staff)throw new Error("Recovery link is invalid or expired.");
  changePassword(state,staff.id,password,passwordHash);
  r.status="accepted";r.tokenHash="";
  for(const other of state.recoveries)if(other.staffId===staff.id&&other.id!==r.id&&["sent","sending"].includes(other.status)){other.status="revoked";other.tokenHash="";}
}

export function publicState(state: ControlState, viewer: Staff) {
  const permissions = new Set(permissionsOf(state, viewer));
  const all = permissions.has("scope.all") && viewer.branchId === null;
  const branch = (id: string | null) => all || (viewer.branchId !== null && viewer.branchId === id);
  const customerRead = permissions.has("customers.read") || permissions.has("customers.write");
  const applicationRead = permissions.has("lending.originate") || permissions.has("lending.branch_review") || permissions.has("lending.head_office");
  return {
    organization: state.organization,
    security: state.security,
    branches: state.branches.filter(b => branch(b.id)),
    roles: state.roles,
    businessPolicies: permissions.has("organization.write")||permissions.has("products.approve")||permissions.has("products.propose")||applicationRead ? state.businessPolicies : [],
    loanTypes:loanTypes(state),
    products: state.products.filter(p => p.status === "approved" || permissions.has("products.propose") || permissions.has("products.approve")),
    customers: customerRead ? state.customers.filter(c => branch(c.branchId)).map(c => ({ id:c.id,name:c.name,phone:maskPhone(c.phone),location:c.location,alternatePhone:c.alternatePhone?maskPhone(c.alternatePhone):undefined,branchId:c.branchId,active:c.active,identityReviewRef:applicationRead&&state.customerPortal?.kyc.some(k=>k.customerId===c.id&&k.status==="verified"&&k.method==="authorized_biometric"&&k.reference&&k.verifiedBy&&k.verifiedAt)?"verified":undefined,identityReviewedBy:applicationRead?state.customerPortal?.kyc.find(k=>k.customerId===c.id&&k.status==="verified"&&k.method==="authorized_biometric")?.verifiedBy:undefined,createdByViewer:c.createdBy===viewer.id })) : [],
    applications: applicationRead ? state.applications.filter(a => branch(a.branchId) && (!permissions.has("lending.originate") || permissions.has("lending.branch_review") || permissions.has("lending.head_office") || a.originatedBy===viewer.id)).map(a=>({...a,servicingStatus:state.servicing?.accounts.some(ac=>ac.applicationId===a.id)?(totalDue(state.servicing.accounts.find(ac=>ac.applicationId===a.id)!)===0?"settled":"released"):undefined,guarantorEvidence:a.guarantorEvidence?.map(g=>({...g,phone:maskPhone(g.phone)}))})) : [],
    audit: all && permissions.has("audit.read") ? state.audit : [],
    staff: permissions.has("staff.write") ? state.staff.filter(s => branch(s.branchId)).map(s => ({ id: s.id, name: s.name, phone: maskPhone(s.phone), roleId: s.roleId, branchId: s.branchId, status: s.status, mustChangePassword: s.mustChangePassword, ...(viewer.roleId==="super"?{dateOfBirth:s.dateOfBirth,email:s.email,phoneVerifiedAt:s.phoneVerifiedAt,shareholder:!!state.shares?.positions.some(p=>p.staffId===s.id&&p.bps>0)}:{}) })) : [],
    invites: viewer.roleId==="super" ? state.invites.filter(i=>i.status!=="revoked").map(i=>({id:i.id,name:i.name,phone:maskPhone(i.phone),roleId:i.roleId,branchId:i.branchId,issuedAt:i.issuedAt,expiresAt:i.expiresAt,status:inviteStatus(i,Date.now()),shareBps:i.shareBps||0})).reverse() : [],
    postingEnabled: process.env.REAL_CUSTOMER_DATA_ENABLED === "true" && process.env.FINANCIAL_POSTING_ENABLED === "true",
    loanRecordingEnabled: process.env.REAL_CUSTOMER_DATA_ENABLED === "true" && (process.env.FINANCIAL_POSTING_ENABLED==="true"||process.env.BLUE_SPARK_LOAN_RECORDING_ENABLED==="true"),
    smsEnabled: false,
    customerOnboardingEnabled: process.env.REAL_CUSTOMER_DATA_ENABLED === "true"
  };
}
export function maskPhone(phone: string): string {
  return phone.slice(0, 6) + "****" + phone.slice(-3);
}
function uniquePermissions(values: Permission[]): Permission[] {
  const set = new Set<Permission>();
  for (const value of values) {
    if (!PERMISSIONS.includes(value)) throw new Error("Unknown permission.");
    set.add(value);
  }
  return [...set];
}
function cleanName(name: string): string {
  const clean = name.trim().replace(/\s+/g, " ");
  if (clean.length < 3 || clean.length > 80) throw new Error("Enter the person's name.");
  return clean;
}
export function blankProduct(code = "", policy?:BusinessLimits): Product {
  return {
    id: "", code, version: 0, name: "", status: "draft", method: "FLAT", frequency: "WEEKLY",
    annualRatePercent: "", rateBasis:"ANNUAL", pricingVerified:false, minTermMonths: policy?.minTermMonths??0, maxTermMonths: policy?.maxTermMonths??0, minPrincipalPesewas: policy?.minPrincipalPesewas??0, maxPrincipalPesewas: policy?.maxPrincipalPesewas??0,
    processingFeePesewas: 0, processingFeeBps: 0, processingFeeCapPesewas: null, collateralFixedPesewas: 0, collateralBps: 0,
    riskPremiumBps: 0, lateAnnualRatePercent: "", graceDays: policy?.minGraceDays??0, allocationOrder: ["PENALTY", "INTEREST", "PRINCIPAL"],
    surplus: "REJECT", earlySettlement: "CONTRACTUAL_REMAINING", unearnedRebateBps: 0, allowPartial: false,
    allowTopUp: false, allowRefinance: false, maxInstallmentToIncomeBps: policy?.maxInstallmentToIncomeBps??0, minGuarantors: policy?.minGuarantors??0,
    branchApprovalLimitPesewas: policy?.maxBranchApprovalPesewas??0, proposedBy: null, approvedBy: null
  };
}


export function recordExport(state:ControlState,actorId:string,kind:string){actorOf(state,actorId);audit(state,actorId,"report.export",kind);}
export function configureSms(state:ControlState,actorId:string,approved:boolean){
 const actor=requirePermission(state,actorId,"security.write");if(actor.roleId!=="super")throw new Error("Only a Super Administrator can confirm sender approval.");
 state.smsPolicy={senderApproved:approved};audit(state,actorId,"sms.policy",approved?"Sender approval confirmed by administrator":"Sender approval suspended");
}
export function addLedgerAccount(state:ControlState,actorId:string,input:{code:string;name:string;type:string}){
 const actor=requirePermission(state,actorId,"finance.reconcile");if(!permissionsOf(state,actor).includes("scope.all")||actor.branchId!==null)throw new Error("Institution accounting administrator required.");
 const code=input.code.trim().toUpperCase(),name=input.name.trim();
 if(!/^[A-Z0-9][A-Z0-9-]{1,15}$/.test(code)||name.length<2||name.length>80||!["ASSET","LIABILITY","EQUITY","INCOME","EXPENSE"].includes(input.type))throw new Error("Enter a valid account code, name and type.");
 state.ledgerAccounts??=[];if(state.ledgerAccounts.some(a=>a.code===code))throw new Error("Account code already exists.");
 state.ledgerAccounts.push({id:crypto.randomUUID(),code,name,type:input.type as LedgerAccount["type"],active:true});audit(state,actorId,"accounting.account",code+" created");
}

