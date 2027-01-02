import {canExport,type ExportKind} from "./reporting.ts";
export type ReportKind=ExportKind|"financial-statements"|"repayments"|"disbursements"|"customers";
export type ReportFormat="pdf"|"xlsx"|"docx"|"csv";
export type Cell=string|number|boolean|null;
export type Column={id:string;label:string;type:"text"|"money"|"count"|"date"|"datetime"|"percent";wide?:boolean};
export type Metric={label:string;value:number;type:"money"|"count"};
export type ChartData={title:string;unit:"money"|"count";points:{label:string;value:number}[]};
export type ReportFilter={kind:ReportKind;from?:string;to?:string;branchId?:string;status?:string;query?:string;source?:"all"|"real"|"test";columns?:string[]};
export type ReportPacket={kind:ReportKind;title:string;description:string;organization:string;scope:string;period:string;generatedAt:string;classification:string;includesTest:boolean;notes:string[];filters:{label:string;value:string}[];columns:Column[];availableColumns:Column[];rows:Cell[][];rowCount:number;sourceCount:number;metrics:Metric[];charts:ChartData[]};
const appStatuses=["Draft / returned","Branch review","Head Office review","Approved, not released","Declined","Cancelled before release","Released account","Settled account"];
const transactionTypes=["Release","Repayment","Collateral return","Reversal"];
type Definition={title:string;category:"Lending"|"Finance"|"Operations"|"Administration";description:string;dateBasis:string|null;branch:boolean;statuses:string[];statusLabel?:string;notes?:string};
export const reportDefinitions:Record<ReportKind,Definition>={
 portfolio:{title:"Portfolio overview",category:"Lending",description:"Loan files grouped by current stage and branch, with requested principal.",dateBasis:"Application creation date",branch:true,statuses:appStatuses,notes:"Stage and account status are current; filtered by original application creation date. Requested principal is not cash received or income."},
 applications:{title:"Loan applications",category:"Lending",description:"Loan amounts, pricing and approval stages.",dateBasis:"Application creation date",branch:true,statuses:appStatuses,notes:"Applications are not posted cash movements. Customer phones and identity details are omitted."},
 "loan-accounts":{title:"Loan accounts",category:"Lending",description:"Released accounts, current balances and refundable collateral.",dateBasis:"Loan release date",branch:true,statuses:["Active","Settled"],notes:"Date range selects loans by release date; balances are current, not reconstructed historical balances."},
 arrears:{title:"Arrears & risk",category:"Lending",description:"Overdue amounts, days past due and upcoming obligations.",dateBasis:"Loan release date",branch:true,statuses:["Overdue","Current","Settled"],notes:"Current arrears snapshot for the selected release-date cohort. This is not a historical arrears valuation."},
 repayments:{title:"Repayment register",category:"Lending",description:"Confirmed payments and repayment reversals.",dateBasis:"Actual transaction date",branch:true,statuses:["Repayment","Reversal"],statusLabel:"Transaction type",notes:"Confirmed repayments and imported historical payments; historical method is not represented as a cash or bank movement. Corrections are negative on their posting date."},
 disbursements:{title:"Disbursement register",category:"Lending",description:"Confirmed external loan releases and corrections by payment method.",dateBasis:"Actual release date",branch:true,statuses:["Cash","Bank","Momo","Cheque"],statusLabel:"Payment method",notes:"Recorded external releases and negative corrections, not payment instructions or money transfers."},
 collections:{title:"Collection activity",category:"Lending",description:"Follow-ups, contact outcomes and promised repayments.",dateBasis:"Follow-up recorded date",branch:true,statuses:["Contacted","Promise","Dispute","No response"],statusLabel:"Outcome",notes:"Promised repayment is not confirmed income."},
 products:{title:"Loan types & historical products",category:"Operations",description:"Available loan types and retained historical product versions.",dateBasis:null,branch:false,statuses:["Available","Draft","Pending","Approved","Retired"],notes:"Current loan types have no fixed rates. Individual loan terms are found in Loan applications; historical product versions retain their original settings."},
 customers:{title:"Customer register",category:"Operations",description:"Customer references, branches, registration and verification status.",dateBasis:"Registration date",branch:true,statuses:["Active","Inactive"],notes:"Customer names, phone numbers, identity numbers and addresses are excluded."},
 "financial-statements":{title:"Financial statements",category:"Finance",description:"Posted operating results, balances and account movements.",dateBasis:"Accounting period",branch:true,statuses:[],notes:"Cash-recognition loan ledger and posted journals; not statutory financial statements. Opening balances precede the period; closing balances include entries through its end."},
 "loan-transactions":{title:"Confirmed transactions",category:"Finance",description:"All confirmed external loan transactions and corrections.",dateBasis:"Actual transaction date",branch:true,statuses:transactionTypes,statusLabel:"Transaction type",notes:"Positive amounts represent original posted transaction values; reversals are shown as negative corrections. Different transaction types are not added as cash flow."},
 "posted-ledger":{title:"Posted loan ledger",category:"Finance",description:"Confirmed debit and credit lines with accounts and references.",dateBasis:"Actual transaction date",branch:true,statuses:transactionTypes,statusLabel:"Transaction type",notes:"Debit and credit lines are posted loan ledger entries; general journals are available separately."},
 journals:{title:"Journal register",category:"Finance",description:"Journal lines, review states and external references.",dateBasis:"Accounting date",branch:true,statuses:["Pending","Reviewed","Posted","Returned"],notes:"Unposted journals do not affect financial statements."},
 reconciliation:{title:"Reconciliation register",category:"Finance",description:"Confirmed transaction comparisons and statement matches.",dateBasis:"Actual transaction date",branch:true,statuses:["Matched","Pending","Exception","Returned","Unreconciled"],notes:"Multiple comparison records may exist per transaction. Amounts are not totalled across duplicate comparisons."},
 accounts:{title:"Chart of accounts",category:"Finance",description:"Current account codes, names, classifications and active status.",dateBasis:null,branch:false,statuses:["Active","Inactive"],notes:"Institution-wide chart of accounts; not a date-based transaction report."},
 staff:{title:"Staff directory",category:"Administration",description:"Authorized staff directory, role, branch and account status.",dateBasis:null,branch:true,statuses:["Active","Suspended"],notes:"Current staff directory. Mobile numbers, credentials and private profile details are omitted."},
 audit:{title:"Audit history",category:"Administration",description:"Recent recorded system actions and timestamps.",dateBasis:"Event timestamp",branch:false,statuses:[],notes:"Only audit history retained by the system is available; date filtering cannot recover older discarded events."},
 sms:{title:"SMS history",category:"Administration",description:"Masked SMS verification, invitations and service notice outcomes.",dateBasis:"Message request / update date",branch:false,statuses:["Sending","Sent","Accepted","Failed","Rejected","Unknown","Verified","Expired","Queued","Skipped","Cancelled"],notes:"Gateway acceptance is not confirmation of handset delivery. Verification codes and tokens are excluded."}
};
export const reportKinds=Object.keys(reportDefinitions) as ReportKind[];
export function canBuildReport(kind:string,p:readonly string[],roleId:string):kind is ReportKind{
 if(roleId==="shareholder")return false;
 if(kind==="financial-statements")return p.includes("finance.read");
 if(kind==="repayments"||kind==="disbursements")return p.includes("finance.read");
 if(kind==="customers")return p.includes("customers.read")||p.includes("customers.write")||p.includes("lending.originate")||p.includes("lending.branch_review")||p.includes("lending.head_office");
 return canExport(kind,p,roleId);
}
export const formatNames:Record<ReportFormat,string>={pdf:"PDF report",xlsx:"Excel workbook",docx:"Word report",csv:"CSV data"};
export const maxRows:Record<ReportFormat,number>={pdf:2000,docx:2000,xlsx:20000,csv:20000};
export const dayNow=()=>new Date().toISOString().slice(0,10);
export function displayCell(v:Cell,kind:Column["type"]|"money"|"count",currency="GH₵"):string{
 if(v===null||v==="")return "—";
 if(kind==="money"&&typeof v==="number")return currency+" "+(v/100).toLocaleString("en-GB",{minimumFractionDigits:2,maximumFractionDigits:2});
 if(typeof v==="boolean")return v?"Yes":"No";
 if(kind==="count"&&typeof v==="number")return v.toLocaleString("en-GB");
 if(kind==="percent"&&typeof v==="number")return v.toLocaleString("en-GB",{maximumFractionDigits:4})+"%";
 if(kind==="datetime"&&typeof v==="string")return v.replace("T"," ").slice(0,16)+" UTC";
 return String(v);
}
