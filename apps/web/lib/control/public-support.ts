import type {ControlState,Permission,Staff} from "./engine.ts";
import {normalizePhone} from "./engine.ts";
import {digest,limitPortal,portal,record} from "./customer-portal.ts";
import {supportTopics,type SupportTopic} from "../support-topics.ts";
export type PublicTicket={id:string;name:string;phone:string;email:string;topic:SupportTopic;message:string;createdAt:string;updatedAt:string;status:"new"|"working"|"resolved";branchId:string|null;notes:{text:string;at:string;staffId:string}[]};
export function supportTickets(state:ControlState){return state.publicSupport??=[];}
export function createPublicTicket(state:ControlState,input:Record<string,unknown>,key:Buffer,source:string,now=Date.now()){
 const name=String(input.name||"").trim().replace(/\s+/g," "),phone=normalizePhone(String(input.phone||"")),email=String(input.email||"").trim(),message=String(input.message||"").trim(),topic=String(input.topic||"");
 if(name.length<3||name.length>80||message.length<5||message.length>1500||email.length>120||email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!Object.hasOwn(supportTopics,topic)||input.consent!==true)throw new Error("Enter your name, a valid contact number, topic, message and consent.");
 if(input.website)throw new Error("Request could not be sent.");
 const data=portal(state);
 if(!limitPortal(data,digest(key,"support:ip:"+source),now,12,3600000)||!limitPortal(data,digest(key,"support:phone:"+phone),now,4,3600000))return null;
 const tickets=supportTickets(state);
 // Idempotent retries, without revealing other records.
 const existing=tickets.find(t=>t.phone===phone&&t.name===name&&t.topic===topic&&t.message===message&&t.email===email&&now-Date.parse(t.createdAt)<120000);
 if(existing)return existing.id;
 if(tickets.length>=20000||tickets.filter(t=>Date.parse(t.createdAt)>now-86400000).length>=500)return null;
 const at=new Date(now).toISOString(),id="BSQ-"+crypto.randomUUID().replace(/-/g,"").slice(0,16).toUpperCase();
 tickets.unshift({id,name,phone,email,topic:topic as SupportTopic,message,createdAt:at,updatedAt:at,status:"new",branchId:null,notes:[]});
 record(state,"public","support.received",id);return id;
}
export function canSupport(p:Permission[]){return p.includes("customers.support")||p.includes("customers.write");}
export function publicSupportView(state:ControlState,staff:Staff,p:Permission[]){
 if(!canSupport(p))throw new Error("Support permission required.");
 const all=staff.branchId===null&&p.includes("scope.all");
 return {tickets:supportTickets(state).filter(t=>all||staff.branchId!==null&&t.branchId===staff.branchId),canAssign:all,branches:all?state.branches.filter(b=>b.active&&!b.id.startsWith("bs-test-v1-")).map(b=>({id:b.id,name:b.name})):[]};
}
export function updatePublicTicket(state:ControlState,staff:Staff,p:Permission[],input:Record<string,unknown>){
 const view=publicSupportView(state,staff,p),ticket=view.tickets.find(t=>t.id===input.id);
 if(!ticket)throw new Error("Support enquiry not found.");
 const status=String(input.status||ticket.status),note=String(input.note||"").trim();
 if(!["new","working","resolved"].includes(status)||note.length>1000)throw new Error("Invalid enquiry update.");
 if(input.branchId!==undefined){if(!view.canAssign)throw new Error("Central support assignment required.");const branchId=String(input.branchId||"");if(branchId&&!view.branches.some(b=>b.id===branchId))throw new Error("Choose an active branch.");ticket.branchId=branchId||null;}
 if(status==="resolved"&&ticket.status!=="resolved"&&!note)throw new Error("Record the outcome before resolving.");
 ticket.status=status as PublicTicket["status"];ticket.updatedAt=new Date().toISOString();
 if(note)ticket.notes.push({text:note,at:ticket.updatedAt,staffId:staff.id});
 record(state,staff.id,"support.updated",ticket.id+" "+status);return ticket.id;
}
