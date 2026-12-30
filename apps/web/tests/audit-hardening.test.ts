import test from "node:test";
import assert from "node:assert/strict";
import {emptyState,addFirstAdministrator,createRole,createStaff,updateRole,permissionsOf,validStaffAssignment,createBranch,setBranchActive,createCustomer,setCustomerActive,saveOrganization,type Staff} from "../lib/control/engine.ts";
import {portal} from "../lib/control/customer-portal.ts";
import {boundedBody} from "../lib/control/customer-bridge.ts";
import {financialReport,financialRows} from "../lib/control/financial-statements.ts";
const password="Local-Only-Test-6429";
function setup(){
 const s=emptyState(),admin=addFirstAdministrator(s,{name:"QA Admin",phone:"0244000001",password},"unused");
 const b=createBranch(s,admin.id,{code:"B1",name:"Branch One"}), b2=createBranch(s,admin.id,{code:"B2",name:"Branch Two"});
 return {s,admin,b,b2};
}
test("role scope is immutable while assigned; permission edits revoke sessions; malformed assignments fail closed",()=>{
 const {s,admin,b}=setup();
 const r=createRole(s,admin.id,{name:"Local role",description:"QA",permissions:["customers.write","roles.write","organization.write","branches.write","products.approve"]});
 const staff=createStaff(s,admin.id,{name:"Local worker",phone:"0244000002",roleId:r.id,branchId:b.id,password},"unused");
 assert.deepEqual(permissionsOf(s,staff),["customers.write"]);
 assert.throws(()=>createRole(s,staff.id,{name:"Other role",description:"",permissions:["customers.write"]}));
 assert.throws(()=>createBranch(s,staff.id,{code:"NEW",name:"Other branch"}));
 assert.throws(()=>saveOrganization(s,staff.id,s.organization));
 assert.throws(()=>updateRole(s,admin.id,r.id,["customers.write","scope.all"]),/Reassign/);
 updateRole(s,admin.id,r.id,["customers.read"]);assert.ok(staff.sessionVersion);
 assert.equal(validStaffAssignment(s,{...staff,branchId:null}),false);
 assert.deepEqual(permissionsOf(s,{...staff,branchId:null}),[]);
 assert.equal(validStaffAssignment(s,{...staff,branchId:"not-real"}),false);
});
test("closing branches cannot strand active customers and deactivation revokes sessions and OTP challenges",()=>{
 const {s,admin,b}=setup();
 const c=createCustomer(s,admin.id,{name:"Local borrower",phone:"0244000003",branchId:b.id});
 const p=portal(s);p.sessions.push({customerId:c.id,hash:"unused",version:"unused",expiresAt:Date.now()+60000});
 p.challenges.push({id:"x",phone:c.phone,source:"test",intent:"activate",issuedAt:Date.now(),expiresAt:Date.now()+60000,hash:"unused",attempts:0,status:"sent"});
 assert.throws(()=>setBranchActive(s,admin.id,b.id,false),/Resolve active customers/);
 setCustomerActive(s,admin.id,c.id,false);assert.equal(p.sessions.length,0);assert.equal(p.challenges.length,0);
 setBranchActive(s,admin.id,b.id,false);assert.equal(b.active,false);
});
test("bounded request bodies enforce bytes, including chunked and multi-byte bodies",async()=>{
 assert.equal(await boundedBody(new Request("http://local",{method:"POST",body:"okay"}),4),"okay");
 assert.equal(await boundedBody(new Request("http://local",{method:"POST",body:"🔥🔥"}),7),null);
 const stream=new ReadableStream({start(c){c.enqueue(new Uint8Array(4));c.enqueue(new Uint8Array(4));c.close();}});
 assert.equal(await boundedBody(new Request("http://local",{method:"POST",body:stream,duplex:"half"} as RequestInit),7),null);
});
test("financial statements identify unconfirmed loans separately and preserve branch/date isolation",()=>{
 const {s,admin,b,b2}=setup(),date=new Date().toISOString().slice(0,10);
 s.servicing={plans:[],accounts:[],transactions:[{id:"pending-1",branchId:b.id,date,status:"pending"},{id:"pending-2",branchId:b2.id,date,status:"pending"},{id:"future",branchId:b.id,date:"9999-01-01",status:"pending"}] as never};
 const accountant={...admin,id:"accountant",branchId:b.id,roleId:"accountant"} as Staff;
 const report=financialReport(s,accountant,permissionsOf(s,accountant),date,date);
 assert.equal(report.pendingLoanCount,1);assert.equal(report.pendingCount,0);assert.equal(report.postedCount,0);
 assert.ok(financialRows(report).some(row=>row[0]==="Unconfirmed loan transactions"&&row[1]===1));
 assert.equal(financialReport(s,admin,permissionsOf(s,admin),date,date).pendingLoanCount,2);
});
