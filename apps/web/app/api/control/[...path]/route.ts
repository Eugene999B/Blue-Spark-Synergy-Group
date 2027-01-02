import {legacyView,previewLegacyBatch,importLegacyBatch,postLegacyOpening,loanScheduleReport} from "../../../../lib/control/legacy-import";
import {resolveApplicationProduct,createLoanType,loanTypes,isSuperAdministrator,authorizationDetail} from "../../../../lib/control/engine";
import {buildReport} from "../../../../lib/control/export-report";
import {renderReport} from "../../../../lib/control/export-formats";
import {canBuildReport,type ReportFormat} from "../../../../lib/control/export-model";
import {shareholderView,hasShareholding,percentageBps,recordSharePosition,prepareDistribution,reviewDistribution,recordDistributionPayment} from "../../../../lib/control/shares";
import {consumeStaffInviteQuota} from "../../../../lib/control/staff-invite-privacy";
import {inviteProfile,invitationCode,reserveInviteOtp,finishInviteOtp,verifyInviteOtp,staffInvitationContext,staffInvitationPhone,resumeInviteOtp,InviteOtpRetryError} from "../../../../lib/control/staff-invitation";
import {launchReadiness} from "../../../../lib/control/launch-readiness";
import {alertView,saveAlertRule,reserveAlertBatch,finishAlertBatch} from "../../../../lib/control/sms-alerts";
import {publicSupportView,updatePublicTicket,canSupport} from "../../../../lib/control/public-support";
import {containsSyntheticId} from "../../../../lib/control/test-data";
import {servicingView,servicingScope,accountFor,saveMapping,createPlan,cancelPlan,createTransaction,reviewTransaction,postingAllowed,createReconciliation,reviewReconciliation,addFollowup,type Mapping} from "../../../../lib/control/servicing";
import {portal,staffPortalView,scopedCustomer,addMessage,requestKyc,record,confirmRegisteredPhone} from "../../../../lib/control/customer-portal";
import {changeStaffAssignment} from "../../../../lib/control/engine";
import {financialReport,financialRows} from "../../../../lib/control/financial-statements";
import {journalView,createJournal,decideJournal,postJournal,prepareJournalReversal,type JournalLine} from "../../../../lib/control/journal";
import {reportFor,smsRows,csv,exportRows,canExport} from "../../../../lib/control/reporting";
import {cases,assertCaseReady,currentTerms,evidenceScope,loanScope,completeness} from "../../../../lib/control/case-files";
import {saveProfile,profileFor,attachEvidence,attachServicingEvidence,readEvidence,termsView,publishTerms,loadProfile,issueDocument,kycPdf,issueFinancialDocument} from "../../../../lib/control/case-service";
import {configureSms,addLedgerAccount,recordExport} from "../../../../lib/control/engine";
import { NextResponse } from "next/server";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { reserveStaffInvite, finishStaffInvite, revokeStaffInvite, acceptStaffInvite, reserveStaffRecovery, finishStaffRecovery, acceptStaffRecovery } from "../../../../lib/control/engine";
import {smsCentreView,createSmsCampaign,reserveSmsBatch,finishSmsBatch,actionSmsCampaign,saveSmsTemplate,deleteSmsTemplate} from "../../../../lib/control/sms-centre";
import { staffSmsConfigured, customerSmsConfigured, sendStaffLink,sendStaffInvitationOtp,sendServiceNotice } from "../../../../lib/control/staff-sms";
import { validStaffAssignment, assertCanSignIn, addFirstAdministrator, changePassword, createBranch, createRole, createStaff, decideProduct, normalizePhone, permissionsOf, publicState, recordFailure, recordSuccess, saveOrganization, saveProduct, saveSecurity, setBranchActive, setStaffStatus, submitProduct, updateRole, type ControlState, type Permission, type Product, type SecurityPolicy, type Staff } from "../../../../lib/control/engine";
import { createCustomer, cancelApplication, proposeBusinessPolicy, decideBusinessPolicy, assertProductPolicy, setupAllowedForEnvironment, adminRecoveryEnvironment, emergencyAdminAvailable, recoverAdministrator, decideApplication, reviewApplication, saveApplication, submitApplication, setCustomerActive, recordIdentityReview, priceProduct, existingCommitment, applicationProduct, canOriginate, servicingPolicyReady, type ApplicationInput, type BusinessLimits } from "../../../../lib/control/engine";
import { canonicalContract, validateProductSchedules } from "../../../../lib/control/pricing-client";
import { isIP } from "node:net";
import { cookie, clearCookie, sessionStaff, seal } from "../../../../lib/control/session";
import { dummyPasswordHash, hashPassword, locked, readControl, verifyPassword } from "../../../../lib/control/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function json(body: unknown, status = 200, extra?: { name: string; value: string; options: Parameters<NextResponse["cookies"]["set"]>[2] }) {
  const response = NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
  if (extra) response.cookies.set(extra.name, extra.value, extra.options);
  return response;
}
const attempts = new Map<string, number[]>();
function clientSource(request:Request){const last=(request.headers.get("x-forwarded-for")||"").split(",").at(-1)?.trim()||"";return isIP(last)?last:"unknown-proxy";}
function limit(key: string,maximum=8) {
  const now = Date.now();
  if (attempts.size >= 10000) {
    for (const [k, values] of attempts) if (!values.some(at => now - at < 10 * 60_000)) attempts.delete(k);
    if (attempts.size >= 10000 && !attempts.has(key)) throw new Error("Too many attempts. Wait and try again.");
  }
  const recent = (attempts.get(key) || []).filter(at => now - at < 10 * 60_000);
  if (recent.length >= maximum) throw new Error("Too many attempts. Wait and try again.");
  recent.push(now);
  attempts.set(key, recent);
}
function fail(error: unknown) {
  const message = error instanceof Error && !("code" in error) ? error.message : "Request failed";
  return json({ error: message }, 400);
}
async function readBody(request: Request, max = 40_000): Promise<Record<string, unknown>> {
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) throw new Error("JSON request required.");
  if(Number(request.headers.get("content-length")||0)>max)throw new Error("Request is too large.");
  const reader=request.body?.getReader();if(!reader)throw new Error("JSON request required.");const parts:Uint8Array[]=[];let total=0;
  for(;;){const r=await reader.read();if(r.done)break;total+=r.value.byteLength;if(total>max){await reader.cancel();throw new Error("Request is too large.");}parts.push(r.value);}
  const raw=Buffer.concat(parts).toString("utf8");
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
  return setupAllowedForEnvironment(process.env);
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
  if(staff?.roleId==="shareholder"&&!allowPasswordChange)throw Error("Shareholder access is read-only.");
  if (!staff) throw new Error("Sign in required.");
  if (staff.mustChangePassword && !allowPasswordChange) throw new Error("Change the temporary password first.");
  return staff;
}
export async function GET(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const name = path.join("/");
  if (name !== "shares" && name !== "state" && name !== "session" && name !== "portal" && name !== "sms-centre"&&name!=="sms-alerts"&&name!=="launch-readiness"&&name!=="servicing"&&name!=="accounting/statements"&&name!=="support"&&name!=="legacy-import") return json({ error: "Not found" }, 404);
  try {
    return await readControl(async state => {
      const staff = await sessionStaff(state);
      if(staff?.roleId==="shareholder"&&!["shares","state","session"].includes(name))return json({error:"Shareholder access is read-only."},403);
      if(name==="shares"){if(!staff||staff.mustChangePassword)return json({error:"Sign in required."},401);const url=new URL(request.url),today=new Date().toISOString().slice(0,10),from=url.searchParams.get("from")||today.slice(0,4)+"-01-01",to=url.searchParams.get("to")||today;return json(shareholderView(state,staff,from,to,Date.now()));}
      if(name==="legacy-import"){if(!staff)return json({error:"Sign in required."},401);return json(legacyView(state,staff));}
      if(name==="support"){if(!staff||staff.mustChangePassword)return json({error:"Sign in required."},401);return json(publicSupportView(state,staff,permissionsOf(state,staff)));}
      if(name==="launch-readiness"){
       if(!staff||staff.mustChangePassword||staff.roleId!=="super"||staff.branchId!==null)return json({error:"Administrator access required."},403);
       let pricingConfigured=false;try{const url=new URL(process.env.BLUE_SPARK_PRICING_URL||"");pricingConfigured=/^[a-f0-9]{64}$/.test(process.env.BLUE_SPARK_PRICING_KEY||"")&&url.protocol==="http:"&&url.hostname.endsWith(".railway.internal")&&!url.username&&!url.password&&url.pathname==="/"&&!url.search&&!url.hash;}catch{}
       return json(launchReadiness(state,staff,{customerData:process.env.REAL_CUSTOMER_DATA_ENABLED==="true",recording:postingAllowed(),staffSms:staffSmsConfigured(),customerSms:customerSmsConfigured(),noticeSms:process.env.BLUE_SPARK_NOTICE_SMS_ENABLED==="true",kycEvidence:process.env.BLUE_SPARK_VERIFIED_KYC_EVIDENCE_ENABLED==="true",pricingConfigured,workerConfigured:!!process.env.BLUE_SPARK_SMS_AUTOMATION_KEY,manualPosting:process.env.FINANCIAL_POSTING_ENABLED==="true",now:Date.now()}));
      }
      if(name==="sms-alerts"){if(!staff||staff.mustChangePassword||staff.roleId!=="super"||staff.branchId!==null)return json({error:"Administrator access required."},403);return json({...alertView(state,staff,Date.now()),gatewayReady:staffSmsConfigured()&&process.env.BLUE_SPARK_NOTICE_SMS_ENABLED==="true"&&state.smsPolicy?.senderApproved===true,customerReady:customerSmsConfigured()&&state.smsPolicy?.senderApproved===true,senderId:process.env.BLUE_SPARK_ARKESEL_SENDER_ID||"",workerConfigured:!!process.env.BLUE_SPARK_SMS_AUTOMATION_KEY});}
      if(name==="sms-centre"){if(!staff||staff.mustChangePassword||staff.roleId!=="super")return json({error:"Administrator access required."},403);return json({...smsCentreView(state,staff,process.env.REAL_CUSTOMER_DATA_ENABLED==="true",Date.now()),noticeEnabled:process.env.BLUE_SPARK_NOTICE_SMS_ENABLED==="true"&&staffSmsConfigured()&&state.smsPolicy?.senderApproved===true});}
      if(name==="accounting/statements"){if(!staff||staff.mustChangePassword)return json({error:"Sign in required."},401);const params=new URL(request.url).searchParams;return json(financialReport(state,staff,permissionsOf(state,staff),String(params.get("from")||""),String(params.get("to")||"")));}
      if(name==="servicing"){if(!staff||staff.mustChangePassword)return json({error:"Sign in required."},401);return json(servicingView(state,staff,permissionsOf(state,staff)));}
      if(name==="portal"){if(!staff||staff.mustChangePassword)return json({error:"Sign in required."},401);return json({...staffPortalView(state,staff,permissionsOf(state,staff)),live:process.env.REAL_CUSTOMER_DATA_ENABLED==="true",verifiedEvidenceAvailable:process.env.BLUE_SPARK_VERIFIED_KYC_EVIDENCE_ENABLED==="true",smsAvailable:customerSmsConfigured()&&state.smsPolicy?.senderApproved===true});}
      if (name === "session") return json({ staffId: staff?.id ?? null, mustChangePassword: staff?.mustChangePassword ?? false });
      const ready = state.staff.length > 0;
      if (!staff) {const recovery=adminRecoveryEnvironment(process.env,Date.now());const available=!!recovery&&emergencyAdminAvailable(state,recovery.phone,createHash("sha256").update(recovery.token).digest("hex"));return json({ready,setupAvailable:!ready&&setupConfigured(),adminRecoveryAvailable:available,viewer:null});}
      const viewer = { testDataPresent:!!state.syntheticTestData, id: staff.id, name: staff.name, roleId: staff.roleId, permissions: permissionsOf(state, staff), mustChangePassword: staff.mustChangePassword, shareholder:!!state.shares?.positions.some(p=>p.staffId===staff.id)||staff.roleId==="shareholder", profile:{dateOfBirth:staff.dateOfBirth,email:staff.email,phoneVerifiedAt:staff.phoneVerifiedAt} };
      if (staff.mustChangePassword) return json({ ready, viewer });
      if(staff.roleId==="shareholder")return json({ready,viewer,roles:state.roles.filter(r=>r.id==="shareholder"),organization:{legalName:state.organization.legalName},security:{passwordMinLength:state.security.passwordMinLength},branches:[],products:[],businessPolicies:[],staff:[],invites:[],customers:[],applications:[],audit:[],postingEnabled:false,smsEnabled:false});
      const p=permissionsOf(state,staff), services=staffPortalView(state,staff,p);
      return json({ ready, viewer, ...publicState(state, staff), portalSummary:{enabled:services.enabled,requests:services.requests.filter(r=>["new","reviewing","needs_info"].includes(r.status)).length,verification:services.kyc.filter(k=>k.status!=="verified").length,unread:services.messages.filter(m=>!m.readByStaff).length,publicEnquiries:canSupport(p)?publicSupportView(state,staff,p).tickets.filter(t=>t.status!=="resolved").length:0}, report:reportFor(state,staff,p), journalDrafts:journalView(state,staff,p), ledgerAccounts:p.includes("finance.read")?(state.ledgerAccounts||[]):[], smsConfigured:staff.roleId==="super"&&staffSmsConfigured(), smsSenderApproved:staff.roleId==="super"&&state.smsPolicy?.senderApproved===true, smsEnabled:staffSmsConfigured()&&state.smsPolicy?.senderApproved===true, smsLog:staff.roleId==="super"&&new URL(request.url).searchParams.get("smsHistory")==="1"?smsRows(state):[] });
    });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const name = path.join("/");
  if(name==="sms-alerts/run"){
    const secret=process.env.BLUE_SPARK_SMS_AUTOMATION_KEY||"",provided=request.headers.get("authorization")||"";
    if(secret.length<32||!timingSafeEqual(createHash("sha256").update("Bearer "+secret).digest(),createHash("sha256").update(provided).digest()))return json({error:"Not found"},404);
    try{
      const batch=await locked(state=>reserveAlertBatch(state,Date.now(),staffSmsConfigured()&&process.env.BLUE_SPARK_NOTICE_SMS_ENABLED==="true",customerSmsConfigured()&&process.env.REAL_CUSTOMER_DATA_ENABLED==="true"));
      if(batch.length){const outcomes=await Promise.all(batch.map(async item=>({id:item.id,outcome:await sendServiceNotice(item.phone,item.message)})));await locked(state=>finishAlertBatch(state,outcomes,Date.now()));}
      return json({ok:true,processed:batch.length});
    }catch{return json({error:"Scheduled alert processing unavailable."},503);}
  }
  if (!originOk(request)) return json({ error: "Open this page on its own address before saving." }, 403);
  try {
    const body = await readBody(request,["customers/evidence/upload","servicing/evidence/upload"].includes(name)?2_810_000:name.startsWith("legacy-import/")?250_000:40_000);
    if(containsSyntheticId(body)&&!["customers/profile/read","documents/list","export","exports","exports/preview","exports/download","accounting/statements/export"].includes(name))return json({error:"This is a synthetic, read-only pre-launch record. No real operation is permitted."},403);
    if(name==="exports/preview"||name==="exports/download"){
      const format=String(body.format||"") as ReportFormat;
      if(name==="exports/download"&&!["pdf","xlsx","docx","csv"].includes(format))return json({error:"Choose PDF, Excel, Word or CSV."},400);
      const prepared=await readControl(async state=>{
        const staff=await sessionStaff(state);if(!staff||staff.mustChangePassword||staff.status!=="active")return null;
        const p=permissionsOf(state,staff);
        if(!canBuildReport(String(body.kind||""),p,staff.roleId))return null;
        return {packet:buildReport(state,staff,p,body),access:JSON.stringify([staff.id,staff.roleId,staff.branchId,[...p].sort()])};
      });
      if(!prepared)return json({error:"Report access denied. Sign in with an authorized account."},403);
      if(name==="exports/preview")return json({...prepared.packet,rows:prepared.packet.rows.slice(0,25)});
      const output=await renderReport(prepared.packet,format);
      const authorized=await locked(async state=>{
        const staff=await sessionStaff(state);if(!staff||staff.mustChangePassword||staff.status!=="active")return false;
        const p=permissionsOf(state,staff);
        if(prepared.access!==JSON.stringify([staff.id,staff.roleId,staff.branchId,[...p].sort()])||!canBuildReport(prepared.packet.kind,p,staff.roleId))return false;
        recordExport(state,staff.id,prepared.packet.kind+" "+format);return true;
      });
      if(!authorized)return json({error:"Report access changed. Refresh the page and try again."},403);
      return new Response(new Uint8Array(output.bytes).buffer,{headers:{"Content-Type":output.mime,"Content-Disposition":'attachment; filename="'+output.filename+'"',"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
    }
    if(name==="admin-recovery"){
      limit("admin-recovery-source:"+clientSource(request));
      // No SMS or identity provider is used; the secret is independently generated with 256 bits of entropy.
      const configured=adminRecoveryEnvironment(process.env,Date.now());
      const rejected=()=>json({error:"Recovery code is invalid, expired or already used."},403);
      if(!configured)return rejected();
      const code=String(body.code||"").trim().toLowerCase(),password=String(body.password||"");
      let phone:string;try{phone=normalizePhone(String(body.phone||""));}catch{return rejected();}
      if(!/^[a-f0-9]{64}$/.test(code))return rejected();
      const expected=createHash("sha256").update(configured.token).digest(),provided=createHash("sha256").update(code).digest();
      if(!timingSafeEqual(expected,provided)||phone!==configured.phone)return rejected();
      if(password.length>200||password!==String(body.confirmPassword||"")||password.toLowerCase()===code)return json({error:"Enter a new permanent password and matching confirmation."},400);
      const digest=expected.toString("hex");
      const passwordHash=await hashPassword(password);
      return await locked(state=>{
        if(Date.now()>=configured.expiresAt||!emergencyAdminAvailable(state,phone,digest))return rejected();
        const staff=recoverAdministrator(state,phone,digest,password,passwordHash);
        const session=seal(staff,state.security.sessionMinutes,false);
        return json({ok:true},200,cookie(session,state.security.sessionMinutes));
      });
    }
    if (name === "setup") {
      if(!setupConfigured())return json({error:"Administrator setup is not authorized."},403);
      limit("setup:" + clientSource(request));
      if (!setupAuthorized(body)) return json({ error: "Administrator setup is not authorized." }, 403);
      return await locked(async state => {
        if(state.staff.length!==0)return json({error:"Administrator setup is closed."},403);
        const password = String(body.password || "");
        if(password.length>200)return json({error:"Password is too long."},400);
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
        if(!state.smsPolicy?.senderApproved)throw new Error("Confirm sender approval in the SMS centre first.");
        limit("invite:"+staff.id);
        if(!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw new Error("Current password is incorrect.");
        const phone=normalizePhone(String(body.phone||"")),now=Date.now();
        consumeStaffInviteQuota(state,Buffer.from(process.env.BLUE_SPARK_CONTROL_KEY||"","base64"),phone,now);
        return reserveStaffInvite(state,staff.id,{name:String(body.name||""),phone,roleId:String(body.roleId||""),branchId:body.branchId?String(body.branchId):null,sharePercentage:body.sharePercentage,shareReference:body.shareReference},tokenHash,now);
      });
      const sent=await sendStaffLink(invite.phone,token,"invite",invite.name);
      const activated=await locked(state=>finishStaffInvite(state,invite.id,sent,Date.now()));
      if(sent&&!activated)return json({error:"Invitation is no longer active. Review the invitation list."},409);
      return activated?json({ok:true,id:invite.id,expiresAt:invite.expiresAt}):json({error:"SMS was not accepted. No account was created. Try again after checking the SMS service."},502);
    }
    if(name==="staff/invite/revoke"){
      return await locked(async state=>{const staff=await actor(state);revokeStaffInvite(state,staff.id,String(body.id||""));return json({ok:true});});
    }
    if(name==="staff/invite/context"){
      limit("invite-context:"+clientSource(request));
      const token=String(body.token||"");
      if(!/^[a-f0-9]{64}$/.test(token))return json({error:"Invitation is invalid or expired."},400);
      const hash=createHash("sha256").update(token).digest("hex");
      return await readControl(state=>json(staffInvitationContext(state,hash,Date.now())));
    }
    if(name==="staff/invite/otp"){
      if(!staffSmsConfigured())return json({error:"Staff SMS verification is unavailable."},503);
      limit("invite-otp:"+clientSource(request));const token=String(body.token||""),phone=String(body.phone||""),password=String(body.password||"");
      if(!/^[a-f0-9]{64}$/.test(token)||password!==String(body.confirmPassword||"")||password.length<12||password.length>200)return json({error:"Check your invitation and matching passwords."},400);
      const hash=createHash("sha256").update(token).digest("hex"),now=Date.now(),profile=inviteProfile(body,now),code=invitationCode(),key=Buffer.from(process.env.BLUE_SPARK_CONTROL_KEY||"","base64");
      try{
        const prepared=await locked(state=>{
          if(!state.smsPolicy?.senderApproved)throw Error("Sender approval is required.");
          const assigned=staffInvitationPhone(state,hash,now,phone);
          const existing=body.resend!==true?resumeInviteOtp(state,hash,assigned,profile,password,key,now):null;
          return existing?{existing}:{reservation:reserveInviteOtp(state,hash,assigned,profile,password,code,key,now)};
        });
        if("existing" in prepared&&prepared.existing)return json({...prepared.existing,serverNow:Date.now()});
        const reservation=prepared.reservation!;
        const outcome=await sendStaffInvitationOtp(reservation.phone,code);
        const ok=await locked(state=>finishInviteOtp(state,reservation.inviteId,reservation.id,outcome,Date.now()));
        const timing={retryAt:reservation.retryAt,sendsRemaining:reservation.sendsRemaining,serverNow:Date.now()};
        return ok?json({challengeId:reservation.id,expiresAt:reservation.expiresAt,delivery:outcome.status,...timing}):json({error:outcome.status==="rejected"?"Verification SMS was rejected by the gateway. Wait before trying again.":"This code is no longer active. Contact your administrator.",challengeInvalidated:true,...timing},502);
      }catch(e){
        if(e instanceof InviteOtpRetryError)return json({error:e.message,retryAt:e.retryAt,sendsRemaining:e.sendsRemaining,serverNow:Date.now()},429);
        throw e;
      }
    }
    if(name==="staff/invite/accept"||name==="staff/recovery/accept"){
      const source=clientSource(request);
      limit("redeem:"+source);
      const token=String(body.token||"");
      if(!/^[a-f0-9]{64}$/.test(token))return json({error:"Link is invalid or expired."},400);
      const hash=createHash("sha256").update(token).digest("hex");
      const password=String(body.password||"");const phone=String(body.phone||"");
      if(password!==String(body.confirmPassword||"")||password.length<12||password.length>200)return json({error:"Enter matching passwords of at least 12 characters."},400);
      return await locked(async state=>{
        if(name==="staff/invite/accept"){
          const now=Date.now(),profile=inviteProfile(body,now),key=Buffer.from(process.env.BLUE_SPARK_CONTROL_KEY||"","base64"),assignedPhone=staffInvitationPhone(state,hash,now,phone);
          if(!verifyInviteOtp(state,hash,assignedPhone,profile,password,String(body.challengeId||""),String(body.code||""),key,now))return json({error:"Invalid or expired verification code. Check your SMS or request a new code."},400);
          acceptStaffInvite(state,hash,assignedPhone,password,await hashPassword(password),now,profile);
        }else acceptStaffRecovery(state,hash,phone,password,await hashPassword(password),Date.now());
        return json({ok:true});
      });
    }
    if(name==="staff/recovery/start"){
      if(!staffSmsConfigured())return json({error:"SMS recovery is unavailable. Contact Blue Spark management."},503);
      if(!await readControl(state=>state.smsPolicy?.senderApproved===true))return json({error:"SMS recovery is unavailable until sender approval is confirmed."},503);
      const source=clientSource(request);
      limit("recovery:"+source);
      let phone:string;try{phone=normalizePhone(String(body.phone||""));}catch{return json({ok:true});}
      limit("recovery-phone:"+phone);
      const token=randomBytes(32).toString("hex");
      const hash=createHash("sha256").update(token).digest("hex");
      const recovery=await locked(state=>state.smsPolicy?.senderApproved?reserveStaffRecovery(state,phone,hash,Date.now()):null);
      if(recovery){
        const sent=await sendStaffLink(phone,token,"recovery");
        await locked(state=>finishStaffRecovery(state,recovery.id,sent,Date.now()));
      }
      return json({ok:true});
    }
    if (name === "login") {
      const source = clientSource(request);
      limit("login:" + source);
      return await locked(async state => {
        if(String(body.password||"").length>200)return json({error:"Sign-in failed."},400);
        let phone = "";
        try { phone = normalizePhone(String(body.phone || "")); } catch { throw new Error("Sign-in failed."); }
        limit("phone:" + phone);
        const staff = state.staff.find(item => item.phone === phone);
        if (!staff) {
          await verifyPassword(String(body.password || ""), await dummyPasswordHash());
          return json({ error: "Sign-in failed." }, 400);
        }
        try { if(!validStaffAssignment(state,staff))throw new Error("Invalid assignment");assertCanSignIn(staff, Date.now()); } catch { await verifyPassword(String(body.password || ""), await dummyPasswordHash()); return json({error:"Sign-in failed."},400); }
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
    // Network pricing is deliberately outside the institution write lock.
    // Reauthorize and compare the priced version before committing.
    if(name==="products/preview"){
      const staff=await readControl(async state=>{const viewer=await actor(state);if(!permissionsOf(state,viewer).some(p=>["products.propose","products.approve","lending.quote","lending.originate"].includes(p)))throw new Error("Not authorized");assertProductPolicy(state,body.product as Product);return viewer;});
      limit("pricing:"+staff.id);const product=body.product as Product;const principal=Number(body.principalPesewas),term=Number(body.termMonths),income=Number(body.incomePesewas||0);
      return json(priceProduct(product,principal,term,income,await canonicalContract(product,principal,term)));
    }
    if(name==="products/submit"){
      const id=String(body.id||"");
      const checked=await readControl(async state=>{const staff=await actor(state);const product=state.products.find(p=>p.id===id&&p.status==="draft");if(!product||!permissionsOf(state,staff).includes("products.propose"))throw Error("Draft product unavailable.");assertProductPolicy(state,product);return {staffId:staff.id,product,direct:isSuperAdministrator(staff)};});
      if(checked.direct)await validateProductSchedules(checked.product);
      return locked(async state=>{const staff=await actor(state);if(staff.id!==checked.staffId||checked.direct!==isSuperAdministrator(staff)||JSON.stringify(state.products.find(p=>p.id===id))!==JSON.stringify(checked.product))throw Error("Product or authority changed. Review again.");submitProduct(state,staff.id,id);if(checked.direct)decideProduct(state,staff.id,id,true,true);return json({ok:true});});
    }
    if(name==="products/decide"){
      const id=String(body.id||""),approve=body.approve===true;
      const checked=await readControl(async state=>{const staff=await actor(state);const product=state.products.find(p=>p.id===id&&p.status==="pending");if(!product||!permissionsOf(state,staff).includes("products.approve")||product.proposedBy===staff.id&&!isSuperAdministrator(staff))throw new Error("Independent product approver required.");if(approve)assertProductPolicy(state,product);return {product,staffId:staff.id};});
      if(approve)await validateProductSchedules(checked.product);
      return await locked(async state=>{const staff=await actor(state);const current=state.products.find(p=>p.id===id);if(staff.id!==checked.staffId||JSON.stringify(current)!==JSON.stringify(checked.product))throw new Error("Product changed while pricing. Review again.");decideProduct(state,staff.id,id,approve,approve);return json({ok:true});});
    }
    if(name==="applications"||name==="applications/submit"||name==="applications/preview"){
      if(process.env.REAL_CUSTOMER_DATA_ENABLED!=="true")return json({error:"Customer onboarding and lending are not enabled."},403);
      const input:ApplicationInput={loanTerms:body.loanTerms===undefined?undefined:body.loanTerms as ApplicationInput["loanTerms"],manualRatePercent:body.manualRatePercent===undefined?undefined:String(body.manualRatePercent),manualRateReason:body.manualRateReason===undefined?undefined:String(body.manualRateReason),id:body.id?String(body.id):undefined,customerId:String(body.customerId||""),productId:String(body.productId||""),principalPesewas:Number(body.principalPesewas),termMonths:Number(body.termMonths),purpose:String(body.purpose||""),guarantors:0,monthlyIncomePesewas:Number(body.monthlyIncomePesewas),externalDebtPesewas:Number(body.externalDebtPesewas),incomeEvidenceRef:String(body.incomeEvidenceRef||""),guarantorEvidence:Array.isArray(body.guarantorEvidence)?body.guarantorEvidence as ApplicationInput["guarantorEvidence"]:[]};

      const checked=await readControl(async state=>{
        const staff=await actor(state);if(!canOriginate(staff.roleId,permissionsOf(state,staff)))throw new Error("Not authorized");
        const id=name==="applications/submit"?String(body.id||""):input.id;
        const app=id?state.applications.find(a=>a.id===id&&a.status==="draft"&&a.originatedBy===staff.id):undefined;
        if(id&&!app)throw new Error("Only your own draft may be changed.");
        const target=name==="applications/submit"?app:input;if(!target)throw new Error("Draft not found.");
        const resolved=resolveApplicationProduct(state,target);const product=resolved.product;
        const customer=state.customers.find(c=>c.id===target.customerId&&c.active);
        if(!customer||!(permissionsOf(state,staff).includes("scope.all")&&staff.branchId===null)&&customer.branchId!==staff.branchId)throw new Error("Customer unavailable.");
        const pricingProduct=product;
        const commitment=existingCommitment(state,customer.id,app?.id);
        return {product,pricingProduct,policyVersion:resolved.businessPolicy.version,app,target,commitment,staffId:staff.id};
      });
      if(name==="applications/preview")limit("loan-preview:"+checked.staffId,60);
      const contract=await canonicalContract(checked.pricingProduct,checked.target.principalPesewas,checked.target.termMonths);
      if(name==="applications/preview")return json(priceProduct(checked.pricingProduct,input.principalPesewas,input.termMonths,input.monthlyIncomePesewas,contract,(input.externalDebtPesewas||0)+checked.commitment));
      return locked(async (state,vault)=>{
        const staff=await actor(state);if(staff.id!==checked.staffId)throw new Error("Sign in again.");
        if(process.env.REAL_CUSTOMER_DATA_ENABLED!=="true")throw new Error("Customer onboarding and lending are not enabled.");
        const current=resolveApplicationProduct(state,checked.target);if(current.businessPolicy.version!==checked.policyVersion||JSON.stringify(current.product)!==JSON.stringify(checked.product)||checked.app&&JSON.stringify(state.applications.find(a=>a.id===checked.app?.id))!==JSON.stringify(checked.app))throw new Error("File or lending policy changed while pricing. Review again.");
        if(name==="applications/submit"){
          const app=checked.app!;assertCaseReady(state,app.customerId);const profile=await loadProfile(state,app.customerId,vault);if(!profile)throw new Error("Complete customer details first.");
          if(app.monthlyIncomePesewas>profile.monthlyIncomePesewas||Number(app.externalDebtPesewas)<profile.monthlyDebtPesewas)throw new Error("Reconcile loan income and debt with the customer profile.");
          submitApplication(state,staff.id,app.id,contract);
          const saved=state.applications.find(a=>a.id===app.id)!;
          const existing=existingCommitment(state,saved.customerId,saved.id);
          if(saved.monthlyIncomePesewas-profile.monthlyExpensesPesewas-(saved.externalDebtPesewas||0)-existing<(saved.price?.monthlyCommitmentPesewas||0))throw new Error("Declared living expenses and existing commitments leave insufficient repayment capacity.");
          saved.termsVersion=currentTerms(state)!.version;
          return json({ok:true});
        }
        const requestId=String(body.customerRequestId||"");
        const availableType=(id:string)=>loanTypes(state).some(t=>t.id===id);
        const legacyAvailable=(id:string)=>state.products.some(p=>p.id===id&&p.status==="approved"&&p.pricingVerified&&servicingPolicyReady(p)&&!p.id.startsWith("bs-test-v1-"));
        const request=requestId?portal(state).requests.find(r=>r.id===requestId&&r.customerId===input.customerId&&(!r.productId||r.productId===input.productId||!availableType(r.productId)&&!legacyAvailable(r.productId)&&availableType(input.productId))&&["new","reviewing","needs_info"].includes(r.status)):undefined;
        if(requestId&&(!request||request.assignedTo&&request.assignedTo!==staff.id||input.id||request.productId&&legacyAvailable(request.productId)&&(request.principalPesewas!==input.principalPesewas||request.termMonths!==input.termMonths||Number(checked.pricingProduct.annualRatePercent)!==Number(state.products.find(p=>p.id===request.productId)?.annualRatePercent))))throw new Error("The customer request changed. Review it again.");
        const application=saveApplication(state,staff.id,input,contract);
        if(request){request.status="linked";request.applicationId=application.id;request.assignedTo=staff.id;record(state,staff.id,"portal.loan_link",request.id);}
        return json({ok:true,id:application.id});
      });
    }
    // Reserve under row lock, submit to Arkesel outside the institution lock, then record the real outcome.
    if(name==="sms-centre/dispatch"){
      const prepared=await locked(async state=>{const staff=await actor(state);if(staff.roleId!=="super"||!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw new Error("Confirm administrator password.");
       return reserveSmsBatch(state,staff,String(body.id||""),process.env.REAL_CUSTOMER_DATA_ENABLED==="true",process.env.BLUE_SPARK_NOTICE_SMS_ENABLED==="true"&&staffSmsConfigured(),Date.now());});
      const outcomes=await Promise.all(prepared.batch.map(async r=>({key:r.key,outcome:await sendServiceNotice(r.phone,prepared.message)})));
      await locked(state=>finishSmsBatch(state,prepared.id,outcomes,Date.now()));
      return json({ok:true,submitted:outcomes.length,accepted:outcomes.filter(x=>x.outcome.status==="accepted").length});
    }
    return await locked(async (state,vault) => {
      const staff = await actor(state);
      if(name==="legacy-import/preview")return json(previewLegacyBatch(state,staff,body.rows,String(body.branchId||"")));
      if(name==="legacy-import/commit"||name==="legacy-import/opening"){
       if(!isSuperAdministrator(staff)||process.env.REAL_CUSTOMER_DATA_ENABLED!=="true"||!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw Error("Confirm administrator password and commissioned customer operations.");
       if(name==="legacy-import/opening"){const account=accountFor(state,String(body.id||""));if(!account||body.attested!==true)throw Error("Select an imported account and confirm the opening reconciliation.");postLegacyOpening(state,staff,account,postingAllowed());return json({ok:true});}
       return json({ok:true,records:importLegacyBatch(state,staff,body.rows,String(body.branchId||""),{attested:body.attested===true,phoneAttested:body.phoneAttested===true,postOpening:body.postOpening===true,enabled:postingAllowed()})});
      }
      if(name==="servicing/schedule/export"){
       const a=servicingScope(state,staff,permissionsOf(state,staff),String(body.id||"")),account=accountFor(state,a.id),format=String(body.format||"") as ReportFormat;
       if(!account||!["pdf","xlsx","docx","csv"].includes(format))throw Error("Choose a released loan and valid format.");
       const output=await renderReport(loanScheduleReport(state,account),format);recordExport(state,staff.id,"Loan schedule "+a.id+" "+format);
       return new Response(new Uint8Array(output.bytes).buffer,{headers:{"Content-Type":output.mime,"Content-Disposition":'attachment; filename="blue-spark-repayment-schedule.'+format+'"',"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
      }
      if(name==="loan-types/create")return json(createLoanType(state,staff.id,String(body.name||"")));
      const perms=permissionsOf(state,staff);
      const pdf=(bytes:Buffer,filename:string,mime="application/pdf")=>new Response(new Uint8Array(bytes).buffer,{headers:{"Content-Type":mime,"Content-Disposition":'attachment; filename="'+filename+'"',"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox"}});
      if(name==="servicing/mapping"){if(!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw new Error("Confirm administrator password.");saveMapping(state,staff,perms,body.mapping as Mapping);return json({ok:true});}
      if(name.startsWith("servicing/")){
       if(!["servicing/document","servicing/evidence"].includes(name)&&process.env.REAL_CUSTOMER_DATA_ENABLED!=="true")throw new Error("Customer operations are not enabled.");
       if(name==="servicing/evidence"){const a=servicingScope(state,staff,perms,String(body.id||""));if(!perms.some(p=>["lending.disburse","lending.collect","finance.read","lending.reverse"].includes(p)))throw new Error("Permission required.");const f=cases(state).evidence.find(f=>f.id===body.evidenceId&&f.customerId===a.customerId&&(!f.applicationId||f.applicationId===a.id)&&!f.archivedAt&&["transaction-proof","signed-agreement","reconciliation-proof"].includes(f.kind)&& (f.kind!=="reconciliation-proof"||perms.includes("finance.read")));if(!f||!vault)throw new Error("Evidence unavailable.");record(state,staff.id,"loan.evidence_download",f.id);return pdf(await vault.get(f.id),f.kind+(f.mime==="application/pdf"?".pdf":f.mime==="image/png"?".png":".jpg"),f.mime);}
       if(name==="servicing/evidence/upload"){return json({ok:true,file:await attachServicingEvidence(state,staff,perms,String(body.id||""),body,vault)});}
       if(name==="servicing/reconciliation"){const direct=isSuperAdministrator(staff);if(direct&&!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw Error("Confirm administrator password.");const r=createReconciliation(state,staff,perms,body as unknown as Parameters<typeof createReconciliation>[3]);if(direct)reviewReconciliation(state,staff,perms,r.id,true,"");return json({ok:true,id:r.id,status:r.status});}
       if(name==="servicing/reconciliation/review"){if(!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw new Error("Confirm reviewer password.");reviewReconciliation(state,staff,perms,String(body.id||""),body.confirm===true,String(body.reason||""));return json({ok:true});}
       if(name==="servicing/followup"){const f=addFollowup(state,staff,perms,body as unknown as Parameters<typeof addFollowup>[3]);return json({ok:true,id:f.id});}
       if(name==="servicing/plan"){const plan=createPlan(state,staff,perms,String(body.id||""),String(body.date||""),body.firstDueDate?String(body.firstDueDate):undefined);return json({ok:true,id:plan.id});}
       if(name==="servicing/plan/cancel"){cancelPlan(state,staff,perms,String(body.id||""),String(body.reason||""));return json({ok:true});}
       if(name==="servicing/transaction"){if(!postingAllowed())throw new Error("Financial posting has not been commissioned. Prepare the dated agreement only.");const direct=isSuperAdministrator(staff);if(direct&&!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw Error("Confirm administrator password.");const tx=createTransaction(state,staff,perms,body as unknown as Parameters<typeof createTransaction>[3]);if(direct)reviewTransaction(state,staff,perms,tx.id,true,"",postingAllowed());return json({ok:true,id:tx.id,status:tx.status});}
       if(name==="servicing/review"){if(!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw new Error("Confirm reviewer password.");reviewTransaction(state,staff,perms,String(body.id||""),body.confirm===true,String(body.reason||""),postingAllowed());return json({ok:true});}
       if(name==="servicing/document"){const d=await issueFinancialDocument(state,staff,perms,String(body.id||""),String(body.kind||""),String(body.transactionId||""),vault);return pdf(d.bytes,d.issued.id+".pdf");}
       return json({error:"Not found"},404);
      }
      if(name==="terms/read"){if(staff.roleId!=="super")throw new Error("Administrator access required.");return json(termsView(state));}
      if(name==="support/update")return json({ok:true,id:updatePublicTicket(state,staff,perms,body)});
      if(name==="terms/publish"){if(staff.roleId!=="super"||!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw new Error("Confirm administrator password.");return json({ok:true,version:publishTerms(state,staff,body.title,body.text,body.reviewed).version});}
      if(name==="customers/profile/read"){const id=String(body.id||"");const result=await profileFor(state,staff,perms,id,vault);record(state,staff.id,"customer.profile_read",id);return json(result);}
      if(name==="customers/profile/save"){if(process.env.REAL_CUSTOMER_DATA_ENABLED!=="true")throw new Error("Customer onboarding is not enabled.");return json({ok:true,version:await saveProfile(state,staff,perms,String(body.id||""),body.profile as Record<string,unknown>,vault)});}
      if(name==="customers/evidence/upload"){if(process.env.REAL_CUSTOMER_DATA_ENABLED!=="true")throw new Error("Customer onboarding is not enabled.");return json({ok:true,file:await attachEvidence(state,staff,perms,String(body.customerId||""),body,vault)});}
      if(name==="customers/evidence/download"){const {file,bytes}=await readEvidence(state,staff,perms,String(body.id||""),vault);return pdf(bytes,"blue-spark-"+file.kind+(file.mime==="application/pdf"?".pdf":file.mime==="image/png"?".png":".jpg"),file.mime);}
      if(name==="customers/kyc-pdf"){return pdf(await kycPdf(state,staff,perms,String(body.id||""),vault),"blue-spark-private-kyc.pdf");}
      if(name==="documents/list"){const a=loanScope(state,staff,perms,String(body.id||""));return json({documents:cases(state).issued.filter(d=>d.applicationId===a.id).map(({token,revision,customerId,applicationId,...d})=>d).reverse()});}
      if(name==="documents/download"){const d=cases(state).issued.find(d=>d.id===body.id);if(!d||!vault)throw new Error("Document unavailable.");(["dated-agreement","disclosure","receipt","statement"].includes(d.kind)?servicingScope:loanScope)(state,staff,perms,d.applicationId);const bytes=await vault.get(d.id);record(state,staff.id,"document.download",d.id);return pdf(bytes,d.id+".pdf");}
      if(name.startsWith("shares/")){
        if(staff.roleId!=="super"||staff.branchId!==null||!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw Error("Confirm Super Administrator password.");
        const now=Date.now();
        if(name==="shares/position")recordSharePosition(state,staff,String(body.staffId||""),percentageBps(body.percentage),body.capitalPesewas,body.reference,now);
        else if(name==="shares/distribution")prepareDistribution(state,staff,body,now);
        else if(name==="shares/review")reviewDistribution(state,staff,String(body.id||""),body.approve===true,now);
        else if(name==="shares/payment")recordDistributionPayment(state,staff,body,now);
        else return json({error:"Not found"},404);
        return json({ok:true});
      }
      if(name==="sms-alerts/rule"){
       if(staff.roleId!=="super"||staff.branchId!==null)return json({error:"Administrator access required."},403);
       if(!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw new Error("Confirm administrator password.");
       saveAlertRule(state,staff,body,Date.now());return json({ok:true});
      }
      if(name.startsWith("sms-centre/")){
       if(staff.roleId!=="super"||staff.branchId!==null)return json({error:"Administrator access required."},403);
       if(name==="sms-centre/campaign")return json({ok:true,...createSmsCampaign(state,staff,{title:body.title,message:body.message,keys:body.keys},process.env.REAL_CUSTOMER_DATA_ENABLED==="true",Date.now())});
       if(name==="sms-centre/template"){saveSmsTemplate(state,staff,String(body.id||""),body.title,body.message);return json({ok:true});}
       if(name==="sms-centre/template/remove"){deleteSmsTemplate(state,staff,String(body.id||""));return json({ok:true});}
       if(name==="sms-centre/cancel"||name==="sms-centre/retry"){if(!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw new Error("Confirm administrator password.");actionSmsCampaign(state,staff,String(body.id||""),name==="sms-centre/cancel"?"cancel":"retry",Date.now());return json({ok:true});}
       return json({error:"Not found"},404);
      }
      if ((name === "customers" || name.startsWith("customers/") || name === "applications" || name.startsWith("applications/")) && process.env.REAL_CUSTOMER_DATA_ENABLED !== "true") return json({ error: "Customer onboarding and lending are not enabled." }, 403);
      if(name==="staff/assignment"){
        if(staff.roleId!=="super"||!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw new Error("Confirm administrator password.");
        changeStaffAssignment(state,staff.id,String(body.id||""),String(body.roleId||""),body.branchId?String(body.branchId):null);return json({ok:true});
      }
      if(name.startsWith("portal/")){
       const p=permissionsOf(state,staff),data=portal(state);
       if(name==="portal/policy"){
        if(staff.roleId!=="super"||!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw new Error("Confirm administrator password.");
        if(body.enabled===true&&(process.env.REAL_CUSTOMER_DATA_ENABLED!=="true"||!customerSmsConfigured()||!state.smsPolicy?.senderApproved))throw new Error("Onboarding and approved SMS delivery must be enabled privately first.");
        const first=body.firstLoanLimitPesewas===null?undefined:Number(body.firstLoanLimitPesewas);
        const policy=state.businessPolicies.find(p=>p.status==="approved");
        if(first!==undefined&&(!Number.isSafeInteger(first)||first<=0||!policy||first<policy.minPrincipalPesewas||first>policy.maxPrincipalPesewas))throw new Error("Initial loan limit must be within the approved business policy.");
        if(body.repeatPolicy!==undefined){const raw=body.repeatPolicy as Record<string,unknown>|null;if(raw===null){data.repeatLoanPolicy=undefined;}else{const limit=Number(raw.limitPesewas),count=Number(raw.minMaturedInstalments),percent=Number(raw.minOnTimePercent);if(!first||!policy||!Number.isSafeInteger(limit)||limit<first||limit>policy.maxPrincipalPesewas||!Number.isInteger(count)||count<1||count>120||!Number.isInteger(percent)||percent<1||percent>100)throw new Error("Set repeat limit within approved policy, minimum history and percentage.");data.repeatLoanPolicy={limitPesewas:limit,minMaturedInstalments:count,minOnTimePercent:percent,version:(data.repeatLoanPolicy?.version||0)+1,updatedAt:new Date().toISOString(),updatedBy:staff.id};}}
        data.firstLoanLimitPesewas=first;if(body.enabled!==true){data.sessions=[];data.challenges=[];}data.enabled=body.enabled===true;data.allowNew=body.allowNew===true;record(state,staff.id,"portal.policy","Customer access settings updated");return json({ok:true});
       }
       const c=scopedCustomer(state,staff,p,String(body.customerId||""));
       if(name==="portal/block"){
        if(staff.roleId!=="super"||!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw new Error("Confirm administrator password.");
        c.portalBlocked=body.blocked===true;data.sessions=data.sessions.filter(s=>s.customerId!==c.id);data.challenges=data.challenges.filter(ch=>ch.phone!==c.phone);record(state,staff.id,"portal.access",c.portalBlocked?"Customer portal blocked":"Customer portal restored");return json({ok:true});
       }
       if(process.env.REAL_CUSTOMER_DATA_ENABLED!=="true")return json({error:"Customer processing is awaiting authorization."},403);
       if(name==="portal/confirm-phone"){if(!p.includes("customers.write"))throw new Error("Customer registration permission required.");confirmRegisteredPhone(state,c,staff.id,body.confirmed===true);return json({ok:true});}
       if(name==="portal/message"||name==="portal/messages/read"){
        if(!p.includes("customers.support")&&!p.includes("customers.write"))throw new Error("Support permission required.");
        if(name==="portal/message"){if(!c.active||c.portalBlocked)throw new Error("Customer account is not active.");addMessage(state,c,"staff",String(body.text||""),staff.id);}
        else data.messages.filter(m=>m.customerId===c.id).forEach(m=>m.readByStaff=true);
        return json({ok:true});
       }
       if(name==="portal/kyc/request"){
        if(!p.includes("customers.write"))throw new Error("Customer registration permission required.");requestKyc(state,c);return json({ok:true});
       }
       if(name==="portal/kyc/review"){
        if(!p.includes("customers.write")&&!p.includes("lending.branch_review")&&!p.includes("lending.head_office"))throw new Error("Verification review permission required.");
        const k=data.kyc.find(k=>k.customerId===c.id);if(!k||!["requested","reviewing","returned"].includes(k.status)&&!(k.status==="verified"&&k.method!=="authorized_biometric"))throw new Error("Verification case not found.");
        const decision=String(body.decision||"");
        if(decision==="reviewing"){k.status="reviewing";}
        else if(decision==="returned"){const note=String(body.note||"").trim();if(note.length<5||note.length>240)throw new Error("Enter a reason.");k.status="returned";k.note=note;}
        else if(decision==="verified"){
         // This is a manual attestation of an external authorized result, NEVER a local Ghana Card number or facial match.
         if(process.env.BLUE_SPARK_VERIFIED_KYC_EVIDENCE_ENABLED!=="true")throw new Error("Authorized verification provider not commissioned.");
         if(c.createdBy===staff.id&&!isSuperAdministrator(staff))throw new Error("Use an independent identity reviewer.");
         if(!completeness(state,c.id).ready)throw new Error("Complete KYC evidence before recording verification.");
         const ref=String(body.reference||"").trim();if(!/^[A-Za-z0-9._/-]{8,80}$/.test(ref)||body.attest!==true||/^GHA[-0-9]+$/i.test(ref))throw new Error("Enter the authorized provider's result reference and confirm the checks.");
         if(data.kyc.some(other=>other.customerId!==c.id&&other.reference===ref))throw new Error("Provider reference already recorded for another customer.");
         k.status="verified";k.method="authorized_biometric";k.reference=ref;k.verifiedBy=staff.id;k.directAdministrator=isSuperAdministrator(staff)||undefined;k.verifiedAt=new Date().toISOString();c.portalBindingVerifiedAt=k.verifiedAt;c.identityReviewRef=ref;c.identityReviewedBy=staff.id;
        }else throw new Error("Invalid verification decision.");
        record(state,staff.id,"portal.kyc_review",authorizationDetail(staff,c.id,k.status));return json({ok:true});
       }
       if(name==="portal/request/review"){
        if(!p.some(x=>["lending.originate","lending.branch_review","lending.head_office"].includes(x)))throw new Error("Loan processing permission required.");
        const r=data.requests.find(r=>r.id===body.id&&r.customerId===c.id&&["new","reviewing","needs_info"].includes(r.status));if(!r)throw new Error("Request not found.");
        const decision=String(body.decision||"");
        if(decision==="release"){if(!p.includes("lending.branch_review")&&!p.includes("lending.head_office")&&staff.roleId!=="super")throw new Error("Reviewer permission required.");r.assignedTo=undefined;r.status="new";}
        else if(decision==="reviewing"){if(!canOriginate(staff.roleId,p))throw new Error("An authorized originator should take ownership.");if(r.assignedTo&&r.assignedTo!==staff.id)throw new Error("Already assigned.");r.assignedTo=staff.id;r.status="reviewing";}
        else if(decision==="needs_info"||decision==="declined"){if(r.assignedTo&&r.assignedTo!==staff.id)throw new Error("Assigned to another officer.");const note=String(body.note||"").trim();if(note.length<5||note.length>240)throw new Error("Enter a reason.");r.status=decision;r.note=note;if(canOriginate(staff.roleId,p))r.assignedTo=staff.id;}
        else throw new Error("Invalid request decision.");record(state,staff.id,"portal.request_review",r.status);return json({ok:true});
       }
       return json({error:"Not found"},404);
      }
      if(name==="sms/policy"){
        if(staff.roleId!=="super")throw new Error("Super Administrator required.");
        if(!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw new Error("Current password is incorrect.");
        if(body.senderApproved===true&&!staffSmsConfigured())throw new Error("SMS credentials are not configured.");
        configureSms(state,staff.id,body.senderApproved===true);return json({ok:true});
      }
      if(name==="accounting/journals"){
       const draft=createJournal(state,staff,permissionsOf(state,staff),{branchId:String(body.branchId||""),date:String(body.date||""),reference:String(body.reference||""),description:String(body.description||""),lines:Array.isArray(body.lines)?body.lines as JournalLine[]:[]});return json({ok:true,id:draft.id});
      }
      if(name==="accounting/journals/decide"){decideJournal(state,staff,permissionsOf(state,staff),String(body.id||""),body.approve===true,String(body.reason||""));return json({ok:true});}
      if(name==="accounting/journals/post"){if(!await verifyPassword(String(body.currentPassword||""),staff.passwordHash))throw new Error("Confirm reviewer password.");postJournal(state,staff,perms,String(body.id||""),String(body.sourceReference||""),body.attested===true,process.env.REAL_CUSTOMER_DATA_ENABLED==="true"&&process.env.FINANCIAL_POSTING_ENABLED==="true");return json({ok:true});}
      if(name==="accounting/journals/reversal"){const j=prepareJournalReversal(state,staff,perms,String(body.id||""),String(body.date||""),String(body.reference||""),String(body.reason||""));return json({ok:true,id:j.id});}
      if(name==="accounting/statements/export"){const r=financialReport(state,staff,perms,String(body.from||""),String(body.to||""));recordExport(state,staff.id,"financial-statements");return new Response(csv(state.syntheticTestData?[["PRE-LAUNCH TEST DATA: includes fictional records; not genuine business activity."],...financialRows(r)]:financialRows(r)),{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="blue-spark-financial-statements.csv"',"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});}
      if(name==="accounting/accounts"){addLedgerAccount(state,staff.id,{code:String(body.code||""),name:String(body.name||""),type:String(body.type||"")});return json({ok:true});}
      if(name==="exports"){
        const kind=String(body.kind||""),p=permissionsOf(state,staff);
        if(!canExport(kind,p,staff.roleId))return json({error:"Report access denied."},403);
        const rows=exportRows(state,staff,p,kind);const output=csv(state.syntheticTestData?[["PRE-LAUNCH TEST DATA: includes fictional records; not genuine business activity."],...rows]:rows);recordExport(state,staff.id,kind);
        return new Response(output,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="blue-spark-'+kind+'.csv"',"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
      }
      if(name==="documents"){
        const kind=String(body.kind||""),id=String(body.id||"");
        const output=await issueDocument(state,staff,perms,id,kind,vault);return pdf(output.bytes,output.issued.id+".pdf");
      }
      if (name === "organization") { saveOrganization(state, staff.id, { legalName: String(body.legalName || ""), city: String(body.city || ""), address: String(body.address || ""), phone: String(body.phone || ""), registrationNumber: String(body.registrationNumber || ""), publicEmail:String(body.publicEmail||""), publishContact:body.publishContact===true }); return json({ ok: true }); }
      if (name === "security") { saveSecurity(state, staff.id, body as unknown as SecurityPolicy); return json({ ok: true }); }
      if (name === "branches") { const branch = createBranch(state, staff.id, { code: String(body.code || ""), name: String(body.name || "") }); return json({ ok: true, id: branch.id }); }
      if (name === "branches/active") { setBranchActive(state, staff.id, String(body.id || ""), Boolean(body.active)); return json({ ok: true }); }
      if (name === "roles") { const role = createRole(state, staff.id, { name: String(body.name || ""), description: String(body.description || ""), permissions: (body.permissions as Permission[]) || [] }); return json({ ok: true, id: role.id }); }
      if (name === "roles/update") { updateRole(state, staff.id, String(body.id || ""), (body.permissions as Permission[]) || []); return json({ ok: true }); }
      if (name === "staff") return json({error:"Use a staff invitation."},410);
      if (name === "staff/status") { setStaffStatus(state, staff.id, String(body.id || ""), body.status === "suspended" ? "suspended" : "active"); return json({ ok: true }); }
      if(name==="business-policy/propose"){const policy=proposeBusinessPolicy(state,staff.id,body.limits as BusinessLimits);return json({ok:true,id:policy.id});}
      if(name==="business-policy/decide"){decideBusinessPolicy(state,staff.id,String(body.id||""),body.approve===true);return json({ok:true});}
      if (name === "products") { const product = saveProduct(state, staff.id, body.product as Product); return json({ ok: true, id: product.id }); }

      if (name === "customers") { if(!body.profile||typeof body.profile!=="object")throw new Error("Provide full customer details and consent.");const customer = createCustomer(state, staff.id, { name: String(body.name || ""), phone: String(body.phone || ""), branchId: String(body.branchId || "") });await saveProfile(state,staff,perms,customer.id,body.profile as Record<string,unknown>,vault);if(body.confirmPhone===true)confirmRegisteredPhone(state,customer,staff.id,true);return json({ ok: true, id: customer.id }); }
      if(name==="customers/active"){setCustomerActive(state,staff.id,String(body.id||""),body.active===true);return json({ok:true});}
      if(name==="customers/identity-review"){recordIdentityReview(state,staff.id,String(body.id||""),String(body.reference||""));return json({ok:true});}
      if(name==="applications/cancel"){cancelApplication(state,staff.id,String(body.id||""),String(body.reason||""));return json({ok:true});}
      if(name==="applications/review"){reviewApplication(state,staff.id,String(body.id||""),body.recommend===true,String(body.reason||""),body.returnToOfficer===true);return json({ok:true});}
      if(name==="applications/decide"){decideApplication(state,staff.id,String(body.id||""),body.approve===true,String(body.reason||""),body.returnToOfficer===true);return json({ok:true});}
      return json({ error: "Not found" }, 404);
    });
  } catch (error) { return fail(error); }
}


