import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import JSZip from "jszip";

const base=process.env.BLUE_SPARK_TEST_URL||"http://127.0.0.1:3000";
const input={scope:"all",branch:"ALL",from:"2026-01-01",to:"2026-12-31"};
async function json(res){return res.json();}
async function download(format,overrides={}){
 const res=await fetch(base+"/api/exports",{method:"POST",
   headers:{"content-type":"application/json"},body:JSON.stringify({...input,...overrides,format})});
 if(res.status!==200)assert.fail(format+" download request failed: "+res.status+" "+await res.text());
 assert.equal(res.headers.get("X-Blue-Spark-Classification"),"SYNTHETIC-DEMO");
 const file=Buffer.from(await res.arrayBuffer());assert.ok(file.length>100,format+" file should not be empty");
 return {response:res,bytes:file};
}
const catalog=await json(await fetch(base+"/api/exports"));
assert.equal(catalog.demo,true);
assert.equal(catalog.datasets.length,19);
assert.equal(catalog.packs.length,5);
console.log("Catalog:",catalog.datasets.length,"registers,",catalog.packs.length,"packs");
const previewResponse=await fetch(base+"/api/exports?"+new URLSearchParams(input));
assert.equal(previewResponse.status,200);const preview=await json(previewResponse);
assert.equal(preview.reportCount,19);assert.ok(preview.recordCount>500);
console.log("Full preview:",preview.recordCount,"synthetic rows");
const branchPreview=await json(await fetch(base+"/api/exports?"+new URLSearchParams({...input,branch:"Adum",from:"2026-01-01",to:"2026-06-30"})));
assert.ok(branchPreview.recordCount<preview.recordCount);assert.ok(branchPreview.loans<preview.loans);
const excel=await download("xlsx");
assert.equal(excel.bytes.toString("utf8",0,2),"PK");
const excelZip=await JSZip.loadAsync(excel.bytes,{checkCRC32:true});
assert.ok(excelZip.file("xl/workbook.xml"));assert.ok(excelZip.file("xl/styles.xml"));
const book=await excelZip.file("xl/workbook.xml").async("string");
assert.ok(book.includes("Executive Summary"));assert.ok(book.includes("Data Dictionary"));assert.ok(book.includes("Loan portfolio register"));
assert.equal(Object.keys(excelZip.files).filter(x=>/^xl\/worksheets\/sheet[0-9]+\.xml$/.test(x)).length,21);
console.log("XLSX:",excel.bytes.length,"bytes, 21 sheets, CRC valid");
const pdf=await download("pdf",{scope:"board"});
assert.equal(pdf.bytes.toString("ascii",0,4),"%PDF");
assert.ok(pdf.bytes.subarray(-150).toString("ascii").includes("%%EOF"));
console.log("PDF:",pdf.bytes.length,"bytes");
const docx=await download("docx",{scope:"credit"});
const docxZip=await JSZip.loadAsync(docx.bytes,{checkCRC32:true});
assert.ok(docxZip.file("word/document.xml"));assert.ok(docxZip.file("word/footer1.xml"));
const word=await docxZip.file("word/document.xml").async("string");
assert.ok(word.includes("Executive export dossier"));assert.ok(word.includes("Loan portfolio register"));
assert.ok(word.includes("SYNTHETIC DEMO"));
console.log("DOCX:",docx.bytes.length,"bytes, content and CRC valid");
const csv=await download("csv",{scope:"customers"});
assert.ok(csv.bytes.toString("utf8").startsWith("\ufeff"));
assert.ok(csv.bytes.toString("utf8").includes("Demo Customer"));
assert.ok(csv.response.headers.get("content-type")?.includes("text/csv"));
console.log("CSV:",csv.bytes.length,"bytes");
const csvPack=await download("csv",{scope:"board"});
const csvZip=await JSZip.loadAsync(csvPack.bytes,{checkCRC32:true});
assert.ok(csvZip.file("registers/01_loan-portfolio-register.csv"));
assert.ok(csvZip.file("manifest.json"));
console.log("CSV bundle:",csvPack.bytes.length,"bytes");
const archive=await download("zip");
const archiveZip=await JSZip.loadAsync(archive.bytes,{checkCRC32:true});
for(const p of ["01_Executive_And_Registers.xlsx","02_Board_Dossier.pdf","03_Editable_Word_Dossier.docx","manifest.json","README.txt"]){
 assert.ok(archiveZip.file(p),"Missing "+p);
}
const manifest=JSON.parse(await archiveZip.file("manifest.json").async("string"));
assert.equal(manifest.demo,true);assert.equal(manifest.datasets.length,19);
for(const row of manifest.files){
 const bytes=await archiveZip.file(row.name).async("nodebuffer");
 assert.equal(bytes.length,row.bytes);
 assert.equal(createHash("sha256").update(bytes).digest("hex"),row.sha256,"Bad digest "+row.name);
}
console.log("Master archive:",archive.bytes.length,"bytes, SHA-256 of",manifest.files.length,"entries checked");
const bad=await fetch(base+"/api/exports",{method:"POST",headers:{"content-type":"application/json"},
 body:JSON.stringify({...input,format:"xlsx",scope:"../../environment"})});
assert.equal(bad.status,400);
const unavailable=await fetch(base+"/api/exports",{method:"POST",headers:{"content-type":"application/json"},
 body:JSON.stringify({...input,format:"xlsx",branch:"Not a branch"})});
assert.equal(unavailable.status,400);
console.log("Guardrails: unknown report and branch denied");
console.log("ALL EXPORT CHECKS PASSED");
