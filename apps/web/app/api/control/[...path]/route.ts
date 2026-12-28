import { NextResponse } from "next/server";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { reserveStaffInvite, finishStaffInvite, revokeStaffInvite, acceptStaffInvite, reserveStaffRecovery, finishStaffRecovery, acceptStaffRecovery } from "../../../../lib/control/engine";
import { staffSmsConfigured, sendStaffLink } from "../../../../lib/control/staff-sms";
import { assertCanSignIn, addFirstAdministrator, changePassword, createBranch, createRole, createStaff, decideProduct, normalizePhone, permissionsOf, publicState, recordFailure, recordSuccess, saveOrganization, saveProduct, saveSecurity, setBranchActive, setStaffStatus, submitProduct, updateRole, type ControlState, type Permission, type Product, type SecurityPolicy, type Staff } from "../../../../lib/control/engine";
import { createCustomer, decideApplication, reviewApplication, saveApplication, submitApplication } from "../../../../lib/control/engine";
import { cookie, clearCookie, sessionStaff, seal } from "../../../../lib/control/session";
import { dummyPasswordHash, hashPassword, locked, verifyPassword } from "../../../../lib/control/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function json(body: unknown, status = 200, extra?: { name: string; value: string; options: Parameters<NextResponse["cookies"]["set"]>[2] }) {
  const response = NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
  if (extra) response.cookies.set(extra.name, extra.value, extra.options);
  return response;
}
const attempts = new Map<string, number[]>();
function limit(key: string) {
  const now = Date.now();
  if (attempts.size >= 10000) {
    for (const [k, values] of attempts) if (!values.some(at => now - at < 10 * 60_000)) attempts.delete(k);
    if (attempts.size >= 10000 && !attempts.has(key)) throw new Error("Too many attempts. Wait and try again.");
  }
  const recent = (attempts.get(key) || []).filter(at => now - at < 10 * 60_000);
  if (recent.length >= 8) throw new Error("Too many attempts. Wait and try again.");
  recent.push(now);
  attempts.set(key, recent);
}
function fail(error: unknown) {
  const message = error instanceof Error && !("code" in error) ? error.message : "Request failed";
  return json({ error: message }, 400);
}
async function readBody(request: Request): Promise<Record<string, unknown>> {
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) throw new Error("JSON request required.");
  const raw = await request.text();
  if (raw.length > 40_000) throw new Error("Request is too large.");
  const data = JSON.parse(raw) as unknown;
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid request.");
  return data as Record<string, unknown>;
}
function originOk(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}
function setupConfigured(): boolean {
  return !process.env.RAILWAY_SERVICE_NAME && process.env.BLUE_SPARK_LOCAL_TEST==="true" && /^[a-f0-9]{64}$/.test(process.env.BLUE_SPARK_SETUP_TOKEN || "") && !!process.env.BLUE_SPARK_SETUP_PHONE;
}
function setupAuthorized(body: Record<string, unknown>): boolean {
  if (!setupConfigured()) return false;
  try {
    const expected = createHash("sha256").update(process.env.BLUE_SPARK_SETUP_TOKEN!).digest();
    const provided = createHash("sha256").update(String(body.setupToken || "")).digest();
    return timingSafeEqual(expected, provided) && normalizePhone(String(body.phone || "")) === normalizePhone(process.env.BLUE_SPARK_SETUP_PHONE!);
  } catch { return false; }
}
async function actor(state: ControlState, allowPasswordChange = false): Promise<Staff> {
  const staff = await sessionStaff(state);
  if (!staff) throw new Error("Sign in required.");
  if (staff.mustChangePassword && !allowPasswordChange) throw new Error("Change the temporary password first.");
  return staff;
}
export async function GET(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const name = path.join("/");
  if (name !== "state" && name !== "session") return json({ error: "Not found" }, 404);
  try {
    return await locked(async state => {
      const staff = await sessionStaff(state);
      if (name === "session") return json({ staffId: staff?.id ?? null, mustChangePassword: staff?.mustChangePassword ?? false });
      const ready = state.staff.length > 0;
      if (!staff) return json({ ready, setupAvailable: !ready && setupConfigured(), viewer: null });
      const viewer = { id: staff.id, name: staff.name, roleId: staff.roleId, permissions: permissionsOf(state, staff), mustChangePassword: staff.mustChangePassword };
      if (staff.mustChangePassword) return json({ ready, viewer });
      return json({ ready, viewer, ...publicState(state, staff), smsEnabled: staffSmsConfigured() });
    });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request, context: { params: Promise<{ path: string[] }> }) {
  if (!originOk(request)) return json({ error: "Open this page on its own address before saving." }, 403);
  const { path } = await context.params;
  const name = path.join("/");
  try {
    const body = await readBody(request);
    if (name === "setup") {
      if(process.env.RAILWAY_SERVICE_NAME || process.env.BLUE_SPARK_LOCAL_TEST!=="true")return json({error:"Not found"},404);
      limit("setup:" + (request.headers.get("x-forwarded-for") || "local").split(",")[0].trim());
      if (!setupAuthorized(body)) return json({ error: "Administrator setup is not authorized." }, 403);
      return await locked(async state => {
        const password = String(body.password || "");
        const staff = addFirstAdministrator(state, { name: String(body.name || ""), phone: String(body.phone || ""), password }, await hashPassword(password));
        const token = seal(staff, state.security.sessionMinutes, false);
        return json({ ok: true }, 200, cookie(token, state.security.sessionMinutes));
      });
    }
    if(name==="staff/invite"){
      if(!staffSmsConfigured())return json({error:"Staff SMS is not connected. Configure the Blue Spark Arkesel account first."},503);
      const token=randomBytes(32).toString("hex");
      const tokenHash=createHash("sha256").update(token).digest("hex");
      const invite=await locked(async state=>{
        const staff=await actor(state);
        if(staff.roleId!=="super")throw new Error("Only a Super Administrator can invite staff.");
        limit("invite:"+staff.id);
        if(!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw new Error("Current password is incorrect.");
        return reserveStaffInvite(state,staff.id,{name:String(body.name||""),phone:String(body.phone||""),roleId:String(body.roleId||""),branchId:body.branchId?String(body.branchId):null},tokenHash,Date.now());
      });
      const sent=await sendStaffLink(invite.phone,token,"invite");
      await locked(state=>finishStaffInvite(state,invite.id,sent,Date.now()));
      return sent?json({ok:true,id:invite.id,expiresAt:invite.expiresAt}):json({error:"SMS was not accepted. No account was created. Try again after checking the SMS service."},502);
    }
    if(name==="staff/invite/revoke"){
      return await locked(async state=>{const staff=await actor(state);revokeStaffInvite(state,staff.id,String(body.id||""));return json({ok:true});});
    }
    if(name==="staff/invite/accept"||name==="staff/recovery/accept"){
      const source=(request.headers.get("x-forwarded-for")||"local").split(",")[0].trim();
      limit("redeem:"+source);
      const token=String(body.token||"");
      if(!/^[a-f0-9]{64}$/.test(token))return json({error:"Link is invalid or expired."},400);
      const hash=createHash("sha256").update(token).digest("hex");
      const password=String(body.password||"");const phone=String(body.phone||"");
      if(password!==String(body.confirmPassword||"")||password.length<12||password.length>200)return json({error:"Enter matching passwords of at least 12 characters."},400);
      return await locked(async state=>{
        const passwordHash=await hashPassword(password);
        if(name==="staff/invite/accept")acceptStaffInvite(state,hash,phone,password,passwordHash,Date.now());
        else acceptStaffRecovery(state,hash,phone,password,passwordHash,Date.now());
        return json({ok:true});
      });
    }
    if(name==="staff/recovery/start"){
      if(!staffSmsConfigured())return json({error:"SMS recovery is unavailable. Contact Blue Spark management."},503);
      const source=(request.headers.get("x-forwarded-for")||"local").split(",")[0].trim();
      limit("recovery:"+source);
      let phone:string;try{phone=normalizePhone(String(body.phone||""));}catch{return json({ok:true});}
      limit("recovery-phone:"+phone);
      const token=randomBytes(32).toString("hex");
      const hash=createHash("sha256").update(token).digest("hex");
      const recovery=await locked(state=>reserveStaffRecovery(state,phone,hash,Date.now()));
      if(recovery){
        const sent=await sendStaffLink(phone,token,"recovery");
        await locked(state=>finishStaffRecovery(state,recovery.id,sent,Date.now()));
      }
      return json({ok:true});
    }
    if (name === "login") {
      const source = (request.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
      limit("login:" + source);
      return await locked(async state => {
        let phone = "";
        try { phone = normalizePhone(String(body.phone || "")); } catch { throw new Error("Sign-in failed."); }
        limit("phone:" + phone);
        const staff = state.staff.find(item => item.phone === phone);
        if (!staff) {
          await verifyPassword(String(body.password || ""), await dummyPasswordHash());
          return json({ error: "Sign-in failed." }, 400);
        }
        try { assertCanSignIn(staff, Date.now()); } catch (error) { throw error; }
        if (!await verifyPassword(String(body.password || ""), staff.passwordHash)) {
          recordFailure(state, phone, Date.now());
          return json({ error: "Sign-in failed." }, 400);
        }
        recordSuccess(staff);
        const token = seal(staff, state.security.sessionMinutes, staff.mustChangePassword);
        return json({ ok: true, mustChangePassword: staff.mustChangePassword }, 200, cookie(token, state.security.sessionMinutes));
      });
    }
    if (name === "logout") return await locked(async state => {
      const staff = await sessionStaff(state);
      if (staff) staff.sessionVersion = crypto.randomUUID();
      return json({ ok: true }, 200, clearCookie());
    });
    if (name === "password") {
      return await locked(async state => {
        const staff = await actor(state, true);
        if (!staff.mustChangePassword && !await verifyPassword(String(body.currentPassword || ""), staff.passwordHash)) return json({ error: "Current password is incorrect." }, 403);
        const password = String(body.password || "");
        await changePassword(state, staff.id, password, await hashPassword(password));
        const token = seal(staff, state.security.sessionMinutes, false);
        return json({ ok: true }, 200, cookie(token, state.security.sessionMinutes));
      });
    }
    return await locked(async state => {
      const staff = await actor(state);
      if ((name === "customers" || name === "applications" || name.startsWith("applications/")) && process.env.REAL_CUSTOMER_DATA_ENABLED !== "true") return json({ error: "Customer onboarding and lending are not enabled." }, 403);
      if (name === "organization") { saveOrganization(state, staff.id, { legalName: String(body.legalName || ""), city: String(body.city || ""), address: String(body.address || ""), phone: String(body.phone || ""), registrationNumber: String(body.registrationNumber || ""), publicEmail:String(body.publicEmail||""), publishContact:body.publishContact===true }); return json({ ok: true }); }
      if (name === "security") { saveSecurity(state, staff.id, body as unknown as SecurityPolicy); return json({ ok: true }); }
      if (name === "branches") { const branch = createBranch(state, staff.id, { code: String(body.code || ""), name: String(body.name || "") }); return json({ ok: true, id: branch.id }); }
      if (name === "branches/active") { setBranchActive(state, staff.id, String(body.id || ""), Boolean(body.active)); return json({ ok: true }); }
      if (name === "roles") { const role = createRole(state, staff.id, { name: String(body.name || ""), description: String(body.description || ""), permissions: (body.permissions as Permission[]) || [] }); return json({ ok: true, id: role.id }); }
      if (name === "roles/update") { updateRole(state, staff.id, String(body.id || ""), (body.permissions as Permission[]) || []); return json({ ok: true }); }
      if (name === "staff") return json({error:"Use a staff invitation."},410);
      if (name === "staff/status") { setStaffStatus(state, staff.id, String(body.id || ""), body.status === "suspended" ? "suspended" : "active"); return json({ ok: true }); }
      if (name === "products") { const product = saveProduct(state, staff.id, body.product as Product); return json({ ok: true, id: product.id }); }
      if (name === "products/submit") { submitProduct(state, staff.id, String(body.id || "")); return json({ ok: true }); }
      if (name === "products/decide") { decideProduct(state, staff.id, String(body.id || ""), Boolean(body.approve)); return json({ ok: true }); }
      if (name === "customers") { const customer = createCustomer(state, staff.id, { name: String(body.name || ""), phone: String(body.phone || ""), branchId: String(body.branchId || "") }); return json({ ok: true, id: customer.id }); }
      if (name === "applications") { const application = saveApplication(state, staff.id, { customerId: String(body.customerId || ""), productId: String(body.productId || ""), principalPesewas: Number(body.principalPesewas), termMonths: Number(body.termMonths), purpose: String(body.purpose || ""), guarantors: Number(body.guarantors), monthlyIncomePesewas: Number(body.monthlyIncomePesewas) }); return json({ ok: true, id: application.id }); }
      if (name === "applications/submit") { submitApplication(state, staff.id, String(body.id || "")); return json({ ok: true }); }
      if (name === "applications/review") { reviewApplication(state, staff.id, String(body.id || ""), Boolean(body.recommend)); return json({ ok: true }); }
      if (name === "applications/decide") { decideApplication(state, staff.id, String(body.id || ""), Boolean(body.approve)); return json({ ok: true }); }
      return json({ error: "Not found" }, 404);
    });
  } catch (error) { return fail(error); }
}
