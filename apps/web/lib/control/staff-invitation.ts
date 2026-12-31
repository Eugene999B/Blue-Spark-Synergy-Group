import {createHmac,randomInt,randomUUID,timingSafeEqual} from "node:crypto";
import type {ControlState,StaffInvite} from "./engine";
import {normalizePhone,checkPassword} from "./engine.ts";
import type {SmsGatewayOutcome} from "./staff-sms-delivery";
export type InviteProfile={name:string;dateOfBirth:string;email?:string};
export type InviteOtp={id:string;digest:string;profileDigest:string;issuedAt:number;expiresAt:number;attempts:number;sends:number;status:"sending"|"sent"|"failed"|"verified"|"unknown"};
export type InviteOtpDelivery={id:string;issuedAt:number;expiresAt:number;status:SmsGatewayOutcome["status"]|"verified";providerId?:string;reason?:string};
const resendDelay=60_000,maxSends=3;
export class InviteOtpRetryError extends Error{readonly retryAt:number;readonly sendsRemaining:number;constructor(message:string,retryAt:number,sendsRemaining:number){super(message);this.retryAt=retryAt;this.sendsRemaining=sendsRemaining;}}
const mac=(key:Buffer,value:string)=>createHmac("sha256",key).update(value).digest("hex");
const equal=(a:string,b:string)=>a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export function inviteProfile(input:Record<string,unknown>,now:number):InviteProfile{
 const name=String(input.name||"").trim().replace(/\s+/g," "),dateOfBirth=String(input.dateOfBirth||""),email=String(input.email||"").trim();
 const today=new Date(now).toISOString().slice(0,10);
 if(name.length<3||name.length>80)throw Error("Enter your full name.");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)||!Number.isFinite(Date.parse(dateOfBirth))||new Date(dateOfBirth).toISOString().slice(0,10)!==dateOfBirth||dateOfBirth>=today||dateOfBirth<"1900-01-01")throw Error("Enter your valid date of birth.");
 if(email&&(email.length>160||!/^[-+._a-zA-Z0-9]+@[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+$/.test(email)))throw Error("Enter a valid email or leave it blank.");
 return {name,dateOfBirth,email:email||undefined};
}
function activeInviteByToken(s:ControlState,tokenHash:string,now:number):StaffInvite{
 if(!/^[a-f0-9]{64}$/.test(tokenHash))throw Error("Invitation is invalid or expired.");
 const i=s.invites.find(i=>i.tokenHash===tokenHash&&i.status==="sent"&&i.expiresAt>now);
 if(!i||!s.staff.some(a=>a.id===i.issuedBy&&a.roleId==="super"&&a.branchId===null&&a.status==="active"&&!a.mustChangePassword))throw Error("Invitation is invalid or expired.");
 return i;
}
// The SMS link is a 256-bit bearer secret. Only a current, sent invitation may disclose
// its own assigned mobile number, never the recipient's other details or account records.
export function staffInvitationContext(s:ControlState,tokenHash:string,now:number){
 const i=activeInviteByToken(s,tokenHash,now);return {phone:i.phone,expiresAt:i.expiresAt};
}
export function staffInvitationPhone(s:ControlState,tokenHash:string,now:number,supplied?:string):string{
 const phone=activeInviteByToken(s,tokenHash,now).phone;
 if(supplied){let normalized="";try{normalized=normalizePhone(supplied);}catch{}if(normalized!==phone)throw Error("Invitation is invalid or expired.");}
 return phone;
}
function activeInvite(s:ControlState,tokenHash:string,phone:string,now:number):StaffInvite{
 const i=activeInviteByToken(s,tokenHash,now);let normalized="";try{normalized=normalizePhone(phone);}catch{}
 if(i.phone!==normalized)throw Error("Invitation is invalid or expired.");return i;
}
function binding(key:Buffer,tokenHash:string,profile:InviteProfile,password:string){return mac(key,JSON.stringify(["staff-invite-profile",tokenHash,profile.name,profile.dateOfBirth,profile.email||"",password]));}
export const invitationCode=()=>String(randomInt(0,1000000)).padStart(6,"0");
export function reserveInviteOtp(s:ControlState,tokenHash:string,phone:string,profile:InviteProfile,password:string,code:string,key:Buffer,now:number){
 if(key.length!==32)throw Error("Phone verification is not configured.");
 const invite=activeInvite(s,tokenHash,phone,now);checkPassword(password,s.security.passwordMinLength);
 if(password.includes(invite.phone.slice(-9)))throw Error("Password must not contain the phone number.");
 if(invite.otp?.sends&&invite.otp.sends>=maxSends)throw new InviteOtpRetryError("All three code requests have been used. If no code arrives, contact your administrator for a new invitation.",0,0);
 if(invite.otp&&now-invite.otp.issuedAt<resendDelay)throw new InviteOtpRetryError("Wait before requesting a new code.",invite.otp.issuedAt+resendDelay,maxSends-invite.otp.sends);
 const id=randomUUID(),expiresAt=Math.min(now+300_000,invite.expiresAt);
 invite.otp={id,digest:mac(key,JSON.stringify(["staff-invite-otp",tokenHash,id,code])),profileDigest:binding(key,tokenHash,profile,password),issuedAt:now,expiresAt,attempts:0,sends:(invite.otp?.sends||0)+1,status:"sending"};
 return {inviteId:invite.id,id,phone:invite.phone,expiresAt,retryAt:now+resendDelay,sendsRemaining:maxSends-invite.otp.sends};
}
// Re-opening the same link and re-entering identical details can recover a still-valid
// challenge without spending another SMS credit or invalidating the code in transit.
export function resumeInviteOtp(s:ControlState,tokenHash:string,phone:string,profile:InviteProfile,password:string,key:Buffer,now:number){
 const i=activeInvite(s,tokenHash,phone,now),o=i.otp;
 if(!o||!["sent","unknown"].includes(o.status)||o.expiresAt<=now||o.attempts>=5||key.length!==32||!equal(o.profileDigest,binding(key,tokenHash,profile,password)))return null;
 return {challengeId:o.id,expiresAt:o.expiresAt,retryAt:o.issuedAt+resendDelay,sendsRemaining:Math.max(0,maxSends-o.sends),delivery:o.status==="unknown"?"unknown":"accepted"};
}
export function finishInviteOtp(s:ControlState,inviteId:string,id:string,result:SmsGatewayOutcome|boolean,now:number){
 const i=s.invites.find(x=>x.id===inviteId),o=i?.otp;
 if(!i||!o||o.id!==id||o.status!=="sending"||i.status!=="sent")return false;
 const outcome:SmsGatewayOutcome=typeof result==="boolean"?{status:result?"accepted":"rejected"}:result;
 i.otpHistory=[...(i.otpHistory||[]),{id:o.id,issuedAt:o.issuedAt,expiresAt:o.expiresAt,...outcome}].slice(-maxSends);
 o.status=now<o.expiresAt?(outcome.status==="accepted"?"sent":outcome.status==="unknown"?"unknown":"failed"):"failed";
 if(o.status==="failed"){o.digest="";o.profileDigest="";}
 return o.status==="sent"||o.status==="unknown";
}
export function verifyInviteOtp(s:ControlState,tokenHash:string,phone:string,profile:InviteProfile,password:string,id:string,code:string,key:Buffer,now:number){
 const i=activeInvite(s,tokenHash,phone,now),o=i.otp;
 if(!o||o.id!==id||!["sent","unknown"].includes(o.status)||o.expiresAt<=now||o.attempts>=5||key.length!==32)return false;
 o.attempts++;
 if(!/^\d{6}$/.test(code)||!equal(o.profileDigest,binding(key,tokenHash,profile,password))||!equal(o.digest,mac(key,JSON.stringify(["staff-invite-otp",tokenHash,id,code]))))return false;
 o.status="verified";o.digest="";o.profileDigest="";const delivery=i.otpHistory?.find(d=>d.id===o.id);if(delivery)delivery.status="verified";return true;
}
