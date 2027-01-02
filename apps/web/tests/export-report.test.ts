import assert from "node:assert/strict";
import {test} from "node:test";
import {writeFileSync,mkdirSync} from "node:fs";
import JSZip from "jszip";
import {PDFDocument} from "pdf-lib";
import {emptyState,permissionsOf} from "../lib/control/engine.ts";
import {seedSyntheticData,isSyntheticId} from "../lib/control/test-data.ts";
import {buildReport} from "../lib/control/export-report.ts";
import {renderReport} from "../lib/control/export-formats.ts";
import {canBuildReport,reportKinds} from "../lib/control/export-model.ts";
function fixture(){
 const s=emptyState();const admin={id:"real-admin",name:"QA administrator",phone:"+233240000001",roleId:"super",branchId:null,status:"active" as const,passwordHash:"private-test-hash",failedAttempts:0,lockedUntil:null,mustChangePassword:false,createdBy:null};
 s.staff.push(admin);seedSyntheticData(s);const p=permissionsOf(s,admin);return {s,admin,p};
}
test("all report types build for all permitted roles and isolate source and scope",()=>{
 const {s,admin,p}=fixture();
 for(const kind of reportKinds){
  const r=buildReport(s,admin,p,{kind});assert.equal(r.rows.length,r.rowCount,kind);assert.ok(r.rows.every(row=>row.length===r.columns.length),kind);assert.ok(!JSON.stringify(r).includes("private-test-hash"),kind);
  for(const source of ["test","real"]){const r=buildReport(s,admin,p,{kind,source});assert.ok(r.rows.every(row=>row.at(-1)===(source==="test"?"TEST — fictional":"Recorded")),kind+" "+source);}
 }
 for(const staff of s.staff){const perms=permissionsOf(s,staff);for(const kind of reportKinds){if(canBuildReport(kind,perms,staff.roleId)){const r=buildReport(s,staff,perms,{kind});if(staff.branchId){const index=r.columns.findIndex(c=>c.id==="branch");if(index>=0)assert.ok(r.rows.every(row=>row[index]===s.branches.find(b=>b.id===staff.branchId)?.name),kind+" "+staff.roleId);}}else assert.throws(()=>buildReport(s,staff,perms,{kind}),/access denied/);}}
 const a=buildReport(s,admin,p,{kind:"applications"});assert.equal(a.rowCount,36);assert.equal(a.includesTest,true);
 const row=a.rows[0],date=row[a.columns.findIndex(c=>c.id==="date")];assert.equal(typeof date,"string");
 const d=buildReport(s,admin,p,{kind:"applications",from:date,to:date,source:"test",columns:["ref","date","principal"]});
 assert.ok(d.rowCount>0);assert.ok(d.rows.every(row=>row[1]===date));assert.deepEqual(d.columns.map(c=>c.id),["ref","date","principal","classification"]);
 const b=s.branches.find(b=>isSyntheticId(b.id))!;const scoped=buildReport(s,admin,p,{kind:"applications",branchId:b.id});assert.ok(scoped.rowCount>0&&scoped.rowCount<36);
 assert.equal(buildReport(s,admin,p,{kind:"applications",source:"real"}).rowCount,0);
 assert.throws(()=>buildReport(s,admin,p,{kind:"applications",columns:["passwordHash"]}),/columns/);
 assert.throws(()=>buildReport(s,admin,p,{kind:"applications",from:"2026-02-29"}),/dates/);
 assert.throws(()=>buildReport(s,admin,p,{kind:"applications",branchId:"unknown"}),/Branch access denied/);
 assert.throws(()=>buildReport(s,admin,p,{kind:"staff",from:"2026-01-01"}),/historical dates/);
 const f=buildReport(s,admin,p,{kind:"financial-statements",source:"test"});assert.ok(f.includesTest);assert.equal(f.metrics.find(x=>x.label==="Balance difference")?.value,0);assert.ok(f.metrics.find(x=>x.label==="Period income")!.value>0);
});
test("true downloadable PDF, XLSX, DOCX and CSV with consistent rows and charts",async()=>{
 const {s,admin,p}=fixture();const r=buildReport(s,admin,p,{kind:"applications",source:"test"});
 const pdf=await renderReport(r,"pdf");assert.ok(Buffer.from(pdf.bytes).subarray(0,4).equals(Buffer.from("%PDF")));assert.ok((await PDFDocument.load(pdf.bytes)).getPageCount()>1);
 const excel=await renderReport(r,"xlsx");const x=await JSZip.loadAsync(excel.bytes);assert.ok(x.file("xl/charts/chart1.xml"));assert.ok(x.file("xl/charts/chart2.xml"));const data=await x.file("xl/worksheets/sheet2.xml")!.async("string");assert.ok(data.includes("autoFilter"));assert.ok(data.includes("state=\"frozen\""));assert.ok(data.includes("TEST — fictional"));
 const word=await renderReport(r,"docx");const w=await JSZip.loadAsync(word.bytes);const doc=await w.file("word/document.xml")!.async("string");assert.ok(doc.includes("Detailed records")&&doc.includes("Requested principal by month")&&doc.includes("w:tblHeader"));
 const csv=await renderReport(r,"csv");const csvText=new TextDecoder().decode(csv.bytes);assert.ok(csvText.includes("Principal (GHS)")&&csvText.includes("TEST — fictional"));assert.equal(csvText.trim().split("\r\n").length,r.rowCount+1);
 await assert.rejects(renderReport({...r,rowCount:2001},"pdf"),/Narrow the filters/);
 if(process.env.EXPORT_QA_DIR){mkdirSync(process.env.EXPORT_QA_DIR,{recursive:true});for(const result of [pdf,excel,word,csv])writeFileSync(process.env.EXPORT_QA_DIR+"/"+result.filename,result.bytes);}
});
