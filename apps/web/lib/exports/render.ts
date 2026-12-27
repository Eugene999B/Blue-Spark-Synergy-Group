import JSZip from "jszip";
import {createHash} from "node:crypto";
import {PDFDocument, StandardFonts, rgb} from "pdf-lib";
import type {Column, Dataset, ExportFormat, RecordRow} from "./catalog";
import {buildSelection} from "./catalog";
type Selection=ReturnType<typeof buildSelection>;
export type ExportFile={bytes:Uint8Array; name:string; mime:string};
const STAMP="SYNTHETIC DEMO RECORDS - NOT FOR OPERATIONAL OR REGULATORY USE";
const NAVY="101E36",BLUE="2167D8",ICY="DBECFF",DARK="152946",WHITE="FFFFFF",PALE="F0F6FF";
const xml=(v:unknown)=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const alpha=(i:number)=>{let n=i+1,out="";while(n>0){n--;out=String.fromCharCode(65+(n%26))+out;n=Math.floor(n/26);}return out};
const label=(v:unknown)=>String(v??"");
const fixed=(v:number)=>v.toLocaleString("en-GH",{minimumFractionDigits:2,maximumFractionDigits:2});
const money=(v:number)=>"GHS "+fixed(v);
const human=(v:unknown,type:Column["type"])=>type==="money"?money(Number(v)||0):label(v);
const flat=(v:unknown)=>String(v??"").replace(/\r?\n/g," ").slice(0,500);
const safeCell=(value:unknown)=>{const s=flat(value);return /^[\s]*[=+\-@\t\r\n]/.test(s)?"'"+s:s};
const csvCell=(value:unknown,trustedNumeric=false)=>'"'+(trustedNumeric&&typeof value==="number"&&Number.isFinite(value)?String(value):safeCell(value)).replace(/"/g,'""')+'"';
const slug=(v:string)=>v.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,54)||"report";
const nowLabel=()=>new Date().toISOString().replace("T"," ").slice(0,19)+" UTC";
const buffer=(v:Uint8Array|Buffer|string):Uint8Array=>typeof v==="string"?new TextEncoder().encode(v):new Uint8Array(v);
function csvFor(dataset:Dataset){
 const header=dataset.columns.map(c=>csvCell(c.label)).join(",");
 const rows=dataset.rows.map(r=>dataset.columns.map(c=>csvCell(r[c.key],c.type==="money"||c.type==="number")).join(","));
 return "\ufeff"+[header,...rows].join("\r\n")+"\r\n";
}
function sanitizedName(d:Dataset){return d.title.replace(/[*?:\\/\[\]]/g," ").trim().slice(0,31)||"Data";}
function sheetData(d:Dataset,sheetName:string,filter:string){
 const totalCols=Math.max(1,d.columns.length);
 const end=alpha(totalCols-1);
 const head=7;
 const lastRow=head+Math.max(1,d.rows.length);
 const str=(address:string,text:string,style:number)=>'<c r="'+address+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+xml(flat(text))+'</t></is></c>';
 const value=(address:string,v:unknown,type:Column["type"],stripe:boolean)=>{
   if((type==="money"||type==="number")&&typeof v==="number"&&Number.isFinite(v)){
     return '<c r="'+address+'" s="'+(type==="money"?(stripe?7:5):(stripe?8:6))+'"><v>'+v+'</v></c>';
   }
   return str(address,safeCell(v),stripe?9:0);
 };
 const widths=d.columns.map((col,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+
  Math.min(39,Math.max(col.type==="money"?18:12,col.label.length+4,
    ...d.rows.slice(0,35).map(r=>Math.min(40,label(r[col.key]).length+2))))+'" customWidth="1"/>').join("");
 let rows='<row r="1" ht="42" customHeight="1">'+str("A1","BLUE SPARK  /  SYNERGY GROUP",1)+'</row>';
 rows+='<row r="2" ht="32" customHeight="1">'+str("A2",d.title.toUpperCase(),2)+'</row>';
 rows+='<row r="3" ht="27" customHeight="1">'+str("A3",d.description,0)+'</row>';
 rows+='<row r="4" ht="25" customHeight="1">'+str("A4",filter+" | Generated "+nowLabel(),0)+'</row>';
 rows+='<row r="5" ht="25" customHeight="1">'+str("A5",STAMP,3)+'</row><row r="6"/>';
 rows+='<row r="'+head+'" ht="29" customHeight="1">'+d.columns.map((col,i)=>str(alpha(i)+head,col.label,4)).join("")+'</row>';
 d.rows.forEach((r,i)=>{
  const rowNo=i+8;rows+='<row r="'+rowNo+'" ht="25" customHeight="1">'+d.columns.map((col,j)=>value(alpha(j)+rowNo,r[col.key],col.type,i%2===1)).join("")+'</row>';
 });
 if(!d.rows.length)rows+='<row r="8">'+str("A8","No demo records match the selected filters.",9)+'</row>';
 const merged=rangeMerge(5,end);
 return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
 '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
 '<sheetViews><sheetView workbookViewId="0"><pane ySplit="7" topLeftCell="A8" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+
 '<sheetFormatPr defaultRowHeight="19"/><cols>'+widths+'</cols><sheetData>'+rows+'</sheetData>'+
 '<mergeCells count="5">'+merged+'</mergeCells>'+
 '<autoFilter ref="A7:'+end+Math.max(7,lastRow)+'"/>'+
 '<printOptions horizontalCentered="1"/><pageMargins left="0.35" right="0.35" top="0.55" bottom="0.55" header="0.3" footer="0.3"/>'+
 '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>'+
 '<headerFooter><oddFooter>&amp;LBlue Spark - Demo &amp;CPage &amp;P / &amp;N &amp;R'+xml(STAMP)+'</oddFooter></headerFooter></worksheet>';
}
function rangeMerge(n:number,end:string){return Array.from({length:n},(_,i)=>'<mergeCell ref="A'+(i+1)+':'+end+(i+1)+'"/>').join("")}
const styles='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
 '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
 '<numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;GHS &quot;#,##0.00;[Red](&quot;GHS &quot;#,##0.00)"/></numFmts>'+
 '<fonts count="5"><font><sz val="10"/><name val="Aptos"/></font><font><sz val="17"/><b/><color rgb="FFFFFFFF"/><name val="Aptos Display"/></font>'+
 '<font><sz val="13"/><b/><color rgb="FF153E75"/></font><font><sz val="10"/><b/><color rgb="FFA12638"/></font>'+
 '<font><sz val="10"/><b/><color rgb="FFFFFFFF"/></font></fonts>'+
 '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+
 '<fill><patternFill patternType="solid"><fgColor rgb="FF101E36"/></patternFill></fill>'+
 '<fill><patternFill patternType="solid"><fgColor rgb="FFDBECFF"/></patternFill></fill>'+
 '<fill><patternFill patternType="solid"><fgColor rgb="FF2167D8"/></patternFill></fill></fills>'+
 '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>'+
 '<border><left/><right/><top/><bottom style="thin"><color rgb="FFE7EDF5"/></bottom><diagonal/></border></borders>'+
 '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
 '<cellXfs count="10">'+
 '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'+
 '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/>'+
 '<xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFill="1" applyFont="1"/>'+
 '<xf numFmtId="0" fontId="3" fillId="3" borderId="0" xfId="0" applyFill="1" applyFont="1"/>'+
 '<xf numFmtId="0" fontId="4" fillId="4" borderId="0" xfId="0" applyFill="1" applyFont="1"/>'+
 '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/>'+
 '<xf numFmtId="1" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/>'+
 '<xf numFmtId="164" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyNumberFormat="1"/>'+
 '<xf numFmtId="1" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyNumberFormat="1"/>'+
 '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1"/>'+
 '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
function introDataset(s:Selection):Dataset{
 const metrics:RecordRow[]=[
 {metric:"Selected pack",value:s.title,note:"Controlled report selection"},
 {metric:"Branch scope",value:s.filters.branch==="ALL"?"All branches":s.filters.branch,note:"Data visibility preview only"},
 {metric:"Date range",value:s.filters.from+" to "+s.filters.to,note:"Snapshot reports carry their own business dates"},
 {metric:"Loan accounts (sample)",value:s.filteredLoanCount,note:"From synthetic loan source"},
 {metric:"Illustrative disbursements (GHS)",value:s.totalDisbursed,note:"Synthetic total"},
 {metric:"Illustrative outstanding (GHS)",value:s.totalExposure,note:"Synthetic total"},
 {metric:"Illustrative collections (GHS)",value:s.totalCollections,note:"Synthetic total"},
 {metric:"Report registers",value:s.datasets.length,note:"Includes only selected report types"},
 {metric:"Export classification",value:STAMP,note:"No real data or financial posting"}
 ];
 return {id:"summary",title:"Executive Summary",group:"Summary",description:"Blue Spark management cover and export controls.",
  dateField:"date",columns:[{key:"metric",label:"Metric",type:"text"},{key:"value",label:"Value",type:"text"},{key:"note",label:"Interpretation",type:"text"}],
  rows:metrics.map(r=>({...r,date:s.filters.to,branch:"Head Office"}))};
}
function dictionaryDataset(s:Selection):Dataset{
 const rows=s.datasets.flatMap(d=>d.columns.map(c=>({dataset:d.title,field:c.label,type:c.type,description:d.description,
    branch:"Head Office",date:s.filters.to})));
 return {id:"dictionary",title:"Data Dictionary",description:"All exported columns, classifications and meanings.",group:"Summary",dateField:"date",
  columns:[{key:"dataset",label:"Register",type:"text"},{key:"field",label:"Field",type:"text"},
   {key:"type",label:"Data type",type:"text"},{key:"description",label:"Report meaning",type:"text"}],rows};
}
export async function renderXlsx(s:Selection):Promise<Uint8Array>{
 const zip=new JSZip();const datasets=[introDataset(s),...s.datasets,dictionaryDataset(s)];
 const sheetNames:string[]=[];const used=new Set<string>();
 for(const d of datasets){let name=sanitizedName(d),counter=2;while(used.has(name)){name=sanitizedName(d).slice(0,27)+" "+counter++;}used.add(name);sheetNames.push(name);}
 datasets.forEach((d,i)=>zip.file("xl/worksheets/sheet"+(i+1)+".xml",sheetData(d,sheetNames[i],s.filters.branch+" / "+s.filters.from+" - "+s.filters.to)));
 zip.file("xl/styles.xml",styles);
 zip.file("xl/workbook.xml",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
 '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'+
 '<bookViews><workbookView/></bookViews><sheets>'+sheetNames.map((n,i)=>'<sheet name="'+xml(n)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets></workbook>');
 zip.file("xl/_rels/workbook.xml.rels",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
 '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+datasets.map((_,i)=>
 '<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("")+
 '<Relationship Id="rId'+(datasets.length+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
 zip.file("_rels/.rels",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
 '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'+
 '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
 zip.file("docProps/core.xml",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Blue Spark - '+xml(s.title)+'</dc:title><dc:creator>Blue Spark Demo Studio</dc:creator><dc:description>'+xml(STAMP)+'</dc:description></cp:coreProperties>');
 zip.file("[Content_Types].xml",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
 '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
 '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
 '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+
 '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'+
 datasets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+'</Types>');
 return zip.generateAsync({type:"uint8array",compression:"DEFLATE",compressionOptions:{level:6}});
}
const wRun=(value:string,opt:{bold?:boolean;color?:string;size?:number}={})=>'<w:r><w:rPr>'+(opt.bold?"<w:b/>":"")+
 '<w:color w:val="'+(opt.color||DARK)+'"/><w:sz w:val="'+(opt.size||20)+'"/></w:rPr><w:t xml:space="preserve">'+xml(value)+'</w:t></w:r>';
const wParagraph=(value:string,kind:"title"|"heading"|"text"|"note"="text")=>{
 const format=kind==="title"?{bold:true,color:NAVY,size:38}:kind==="heading"?{bold:true,color:BLUE,size:26}:
   kind==="note"?{bold:false,color:"A32638",size:16}:{bold:false,color:DARK,size:20};
 return '<w:p><w:pPr><w:spacing w:after="'+(kind==="heading"?170:110)+'"/></w:pPr>'+wRun(value,format)+'</w:p>';
};
function wTable(d:Dataset){
 const columns=d.columns;const width=15000;const colw=Math.floor(width/Math.max(1,columns.length));
 const tc=(v:string,head:boolean,alt:boolean)=>{
   const fill=head?BLUE:alt?"F0F6FF":"FFFFFF";
   return '<w:tc><w:tcPr><w:tcW w:w="'+colw+'" w:type="dxa"/><w:shd w:fill="'+fill+'"/>'+
     '<w:tcBorders><w:bottom w:val="single" w:color="DCE7F3" w:sz="4"/></w:tcBorders></w:tcPr>'+
     '<w:p><w:pPr><w:spacing w:before="65" w:after="65"/></w:pPr>'+wRun(v,{bold:head,color:head?WHITE:DARK,size:head?16:15})+'</w:p></w:tc>';
 };
 let body='<w:tbl><w:tblPr><w:tblW w:w="'+width+'" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'+
 columns.map(()=>'<w:gridCol w:w="'+colw+'"/>').join("")+'</w:tblGrid>';
 body+='<w:tr><w:trPr><w:tblHeader w:val="true"/></w:trPr>'+columns.map(c=>tc(c.label,true,false)).join("")+'</w:tr>';
 for(const [i,r] of d.rows.entries()){body+='<w:tr>'+columns.map(c=>tc(human(r[c.key],c.type),false,i%2===1)).join("")+'</w:tr>';}
 if(!d.rows.length)body+='<w:tr>'+columns.map((_,i)=>tc(i===0?"No matching demonstration records.":"",false,false)).join("")+'</w:tr>';
 return body+"</w:tbl>";
}
export async function renderDocx(s:Selection):Promise<Uint8Array>{
 const doc=new JSZip();const sections=[introDataset(s),...s.datasets];
 const words=[wParagraph("BLUE SPARK SYNERGY GROUP","title"),wParagraph("Executive export dossier","heading"),
  wParagraph(s.title,"heading"),wParagraph("Reporting window: "+s.filters.from+" to "+s.filters.to),
  wParagraph("Branch: "+(s.filters.branch==="ALL"?"All branches":s.filters.branch)),
  wParagraph("Prepared: "+nowLabel()),wParagraph(STAMP,"note"),
  wParagraph("Index of registers","heading"),
  ...s.datasets.map((d,i)=>wParagraph(String(i+1).padStart(2,"0")+"   "+d.title+"   |   "+d.rows.length+" rows")),
  wParagraph("All entries are fictional. No banking-grade identity checks, account postings or live integrations are represented in this report.","note")];
 for(const [i,d] of sections.entries()){
   words.push('<w:p><w:pPr><w:pageBreakBefore/><w:spacing w:before="180"/></w:pPr>'+wRun(String(i).padStart(2,"0")+" / "+d.title.toUpperCase(),{bold:true,color:BLUE,size:29})+'</w:p>');
   words.push(wParagraph(d.description),wParagraph(d.rows.length+" selected demonstration records  •  "+s.filters.from+" - "+s.filters.to));
   words.push(wTable(d));
 }
 const section='<w:sectPr><w:footerReference w:type="default" r:id="rId1"/><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="950" w:right="850" w:bottom="1000" w:left="850"/></w:sectPr>';
 const docXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
 '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>'+
 words.join("")+section+'</w:body></w:document>';
 doc.file("word/document.xml",docXml);
 doc.file("word/footer1.xml",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'+
 '<w:p>'+wRun("BLUE SPARK  •  "+STAMP,{color:"A32638",size:14})+'</w:p></w:ftr>');
 doc.file("word/_rels/document.xml.rels",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
 '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>');
 doc.file("_rels/.rels",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
 '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
 doc.file("[Content_Types].xml",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
 '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
 '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'+
 '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>');
 return doc.generateAsync({type:"uint8array",compression:"DEFLATE"});
}
function pdfSafe(v:unknown){return String(v??"").replace(/₵/g,"GHS ").replace(/[\u2010-\u2015]/g,"-").replace(/[\u2022]/g,"-")
  .replace(/[^\u0020-\u007E]/g," ").replace(/\s+/g," ").trim();}
function pdfWrap(font:{widthOfTextAtSize:(v:string,size:number)=>number},raw:string,width:number,size:number,maxLines=4){
 const words=pdfSafe(raw).split(" ").filter(Boolean);const lines:string[]=[];let line="";
 for(const word of words){
  if(!line){line=word;continue;}
  if(font.widthOfTextAtSize(line+" "+word,size)<=width)line+=" "+word;
  else{lines.push(line);line=word;}
 }
 if(line)lines.push(line);
 const out:string[]=[];
 for(const ln of lines){
  if(font.widthOfTextAtSize(ln,size)<=width){out.push(ln);continue;}
  let s="";for(const ch of ln){if(font.widthOfTextAtSize(s+ch,size)>width){out.push(s);s=ch;}else s+=ch;}if(s)out.push(s);
 }
 if(out.length>maxLines){const short=out.slice(0,maxLines);short[maxLines-1]=short[maxLines-1].slice(0,-4)+"...";return short;}
 return out.length?out:[""];
}
export async function renderPdf(s:Selection):Promise<Uint8Array>{
 const pdf=await PDFDocument.create();pdf.setTitle("Blue Spark - "+s.title);pdf.setAuthor("Blue Spark Development Studio");
 const normal=await pdf.embedFont(StandardFonts.Helvetica);const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const color=(hex:string)=>rgb(parseInt(hex.slice(0,2),16)/255,parseInt(hex.slice(2,4),16)/255,parseInt(hex.slice(4,6),16)/255);
 const navy=color(NAVY),blue=color(BLUE),ink=color(DARK),muted=rgb(.43,.52,.64),paper=rgb(.95,.97,1),white=rgb(1,1,1);
 const W=841.89,H=595.28,margin=36;let page=pdf.addPage([W,H]);let y=H;
 const box=(x:number,yy:number,w:number,h:number,fill:ReturnType<typeof rgb>)=>page.drawRectangle({x,y:yy,width:w,height:h,color:fill});
 const text=(t:string,x:number,yy:number,size=9,b=false,fill=ink)=>page.drawText(pdfSafe(t),{x,y:yy,size,font:b?bold:normal,color:fill});
 const header=(section:string)=>{
  page.drawRectangle({x:0,y:H-61,width:W,height:61,color:navy});
  text("BLUE SPARK  /  SYNERGY GROUP",margin,H-36,14,true,white);
  text(section,W-240,H-34,9,false,color("B5D5FC"));
  box(margin,H-68,W-2*margin,3,blue);
 };
 const footer=()=>{box(margin,35,W-2*margin,.6,color("DAE4F1"));text(STAMP,margin,22,8,true,muted);
  text("Page "+pdf.getPageCount(),W-95,22,8,false,muted)};
 const newPage=(section:string)=>{footer();page=pdf.addPage([W,H]);y=H-93;header(section)};
 const title=(t:string)=>{text(t,margin,y,20,true,navy);y-=30;};
 header("EXECUTIVE EXPORT DOSSIER");y=H-117;
 text("FINANCIAL INTELLIGENCE / DEVELOPMENT EDITION",margin,y,10,true,blue);y-=45;
 text("Enterprise report",margin,y,32,true,navy);y-=43;
 for(const line of pdfWrap(bold,s.title,700,20,2)){text(line,margin,y,20,true,navy);y-=27;}
 y-=16;box(margin,y-55,W-2*margin,67,paper);text("BRANCH",margin+16,y-4,8,true,muted);text("PERIOD",margin+265,y-4,8,true,muted);text("REPORT REGISTERS",margin+525,y-4,8,true,muted);
 text(s.filters.branch==="ALL"?"All branches":s.filters.branch,margin+16,y-28,13,true,navy);
 text(s.filters.from+" to "+s.filters.to,margin+265,y-28,12,true,navy);
 text(String(s.datasets.length),margin+525,y-28,17,true,navy);y-=100;
 const metrics=[["LOANS (SYNTHETIC)",String(s.filteredLoanCount)],
 ["DISBURSEMENTS",money(s.totalDisbursed)],["OUTSTANDING",money(s.totalExposure)],["COLLECTIONS",money(s.totalCollections)]];
 metrics.forEach((m,i)=>{const x=margin+i*195;box(x,y-74,181,87,navy);
 text(m[0],x+12,y-10,8,true,color("A4C4ED"));text(m[1],x+12,y-44,15,true,white);});y-=126;
 text("EXPORT CONTROL NOTE",margin,y,12,true,blue);y-=22;
 for(const line of pdfWrap(normal,"This report is generated exclusively from fictional development fixtures. It is not a statement of account, official receipt, regulated lending disclosure, financial audit, or evidence of actual company operations.",740,11,4)){
   text(line,margin,y,11,false,ink);y-=17;
 }
 y-=14;text("Generated "+nowLabel(),margin,y,9,false,muted);
 for(const [index,d] of s.datasets.entries()){
  newPage("REGISTER "+String(index+1).padStart(2,"0")+" / "+s.datasets.length);
  title(d.title.toUpperCase());
  for(const line of pdfWrap(normal,d.description,720,10,2)){text(line,margin,y,10,false,muted);y-=14;}
  text(d.rows.length+" selected demo records",margin,y-7,9,true,blue);y-=25;
  // Keep every field: wide registers are split into column groups with primary key repeated.
  const keys=d.columns.slice(0,1);const other=d.columns.slice(1);
  const slices:Column[][]=[];for(let j=0;j<other.length;j+=5)slices.push([...keys,...other.slice(j,j+5)]);
  if(!slices.length)slices.push(keys);
  for(const [chunk,group] of slices.entries()){
   if(chunk>0){newPage("REGISTER "+(index+1)+" / CONTINUED");title(d.title.toUpperCase());}
   text("COLUMNS "+(chunk+1)+" OF "+slices.length,margin,y-2,8,true,blue);y-=26;
   const usable=W-2*margin,cellWidth=usable/group.length;
   const paintHead=()=>{box(margin,y-25,usable,27,blue);group.forEach((col,j)=>{
    const h=pdfWrap(bold,col.label,cellWidth-11,7.4,2);
    h.forEach((part,k)=>text(part,margin+j*cellWidth+6,y-10-k*9,7.4,true,white));
   });y-=32;};
   paintHead();
   const subset=d.rows.length?d.rows:[{[group[0]?.key||"id"]:"No records in selected period"}];
   for(const [rIdx,row] of subset.entries()){
    const lines=group.map(col=>pdfWrap(normal,human(row[col.key],col.type),cellWidth-12,7.6,3));
    const height=Math.max(24,Math.max(...lines.map(l=>l.length))*10+12);
    if(y-height<55){newPage("REGISTER "+(index+1)+" / CONTINUED");title(d.title.toUpperCase());paintHead();}
    if(rIdx%2===1)box(margin,y-height+3,usable,height,paper);
    group.forEach((col,j)=>lines[j].forEach((part,k)=>text(part,margin+j*cellWidth+5,y-10-k*10,7.6,false,ink)));
    y-=height;
   }
   y-=14;
  }
 }
 footer();
 return pdf.save();
}
export async function generateExport(s:Selection):Promise<ExportFile>{
 const format=s.filters.format;
 const prefix="BLUE-SPARK_DEMO_"+slug(s.title)+"_"+s.filters.from+"_"+s.filters.to;
 if(format==="xlsx")return {name:prefix+".xlsx",mime:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",bytes:await renderXlsx(s)};
 if(format==="pdf")return {name:prefix+".pdf",mime:"application/pdf",bytes:await renderPdf(s)};
 if(format==="docx")return {name:prefix+".docx",mime:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",bytes:await renderDocx(s)};
 if(format==="csv"&&s.datasets.length===1)return {name:prefix+".csv",mime:"text/csv; charset=utf-8",bytes:buffer(csvFor(s.datasets[0]))};
 const zip=new JSZip();const manifest:{name:string;bytes:number;sha256:string}[]=[];
 const add=(filename:string,bytes:Uint8Array|string)=>{
  const binary=buffer(bytes);zip.file(filename,binary);manifest.push({name:filename,bytes:binary.length,sha256:createHash("sha256").update(binary).digest("hex")});
 };
 if(format==="zip"){
  add("01_Executive_And_Registers.xlsx",await renderXlsx(s));
  add("02_Board_Dossier.pdf",await renderPdf(s));
  add("03_Editable_Word_Dossier.docx",await renderDocx(s));
 }
 for(const [index,d] of s.datasets.entries()){
  add("registers/"+String(index+1).padStart(2,"0")+"_"+slug(d.title)+".csv",csvFor(d));
 }
 add("README.txt",["BLUE SPARK SYNERGY GROUP",s.title,STAMP,"", "Branch: "+s.filters.branch,
    "Period: "+s.filters.from+" to "+s.filters.to,
    "Exports: "+s.datasets.length+" registers; CSV is UTF-8 and spreadsheet-injection guarded.",
    "The manifest contains SHA-256 digests for archive entries, not digital signatures.",
    "This archive is only fictional development content and cannot be treated as a business backup."].join("\n"));
 zip.file("manifest.json",JSON.stringify({company:"Blue Spark Synergy Group",demo:true,pack:s.title,
  generatedAt:new Date().toISOString(),branch:s.filters.branch,from:s.filters.from,to:s.filters.to,
  datasets:s.datasets.map(d=>({name:d.title,rows:d.rows.length,columns:d.columns.map(c=>c.label)})),
  files:manifest,notice:STAMP},null,2));
 return {name:prefix+"_"+(format==="csv"?"CSV":"MASTER")+".zip",mime:"application/zip",
   bytes:await zip.generateAsync({type:"uint8array",compression:"DEFLATE",compressionOptions:{level:6}})};
}
