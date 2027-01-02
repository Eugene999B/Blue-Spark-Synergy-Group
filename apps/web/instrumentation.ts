export async function register(){
 if(process.env.NEXT_RUNTIME==="nodejs"){
 if(process.env.NEXT_PHASE==="phase-production-build")return;
 const mode=process.env.BLUE_SPARK_TEST_DATA,commission=process.env.BLUE_SPARK_CUSTOMER_ONBOARDING==="enable-v1";
 const ownerImport=process.env.BLUE_SPARK_OWNER_IMPORT;
 if(!commission&&!["populate-v1","purge-v1","purge-v2"].includes(mode||"")&&!["prepare-v1","apply-v1","confirm-balance-v1"].includes(ownerImport||""))return;
 // Exact deployment identity: never execute in another service, build, or environment.
 if(process.env.RAILWAY_PROJECT_ID!=="d0498adb-6d56-4769-8274-a4d7b1f70b19"||process.env.RAILWAY_SERVICE_ID!=="9077a430-9da2-40fd-bfbf-4e033a5054f6"||process.env.RAILWAY_ENVIRONMENT_ID!=="4af77b7d-e3c4-4ead-851e-ffa7e5816aa6"||!process.env.BLUE_SPARK_DATABASE_URL){console.error("Blue Spark test data: wrong deployment identity; skipped.");return;}
 try{
  const {locked}=await import("./lib/control/store");
  if(commission){
   const {portal,record}=await import("./lib/control/customer-portal");
   const {customerSmsConfigured}=await import("./lib/control/staff-sms");
   const result=await locked(s=>{
    const p=portal(s);
    if(p.onboardingCommissionedAt)return {changed:false,enabled:p.enabled,allowNew:p.allowNew};
    if(process.env.REAL_CUSTOMER_DATA_ENABLED!=="true"||process.env.FINANCIAL_POSTING_ENABLED==="true"||!customerSmsConfigured()||!s.staff.some(a=>a.roleId==="super"&&a.status==="active"&&!a.id.startsWith("bs-test-v1-")))return {changed:false,reason:"Registration, existing admin, provider credentials or posting safety gate not satisfied"};
    // The owner explicitly approved activating customer verification with their existing approved sender.
    s.smsPolicy??={senderApproved:false};s.smsPolicy.senderApproved=true;
    let branch=s.branches.find(b=>b.active&&!b.id.startsWith("bs-test-v1-"));
    if(!branch){let code="HO";let i=1;while(s.branches.some(b=>b.code===code))code="HO"+i++;branch={id:crypto.randomUUID(),code,name:"Head Office",active:true};s.branches.push(branch);record(s,"system","branch.intake_created",branch.id);}
    p.enabled=true;p.allowNew=true;p.onboardingCommissionedAt=new Date().toISOString();record(s,"system","portal.commissioned","Owner authorized customer registration and SMS verification; financial posting off");
    return {changed:true,enabled:p.enabled,allowNew:p.allowNew,branchCount:s.branches.filter(b=>b.active&&!b.id.startsWith("bs-test-v1-")).length,products:s.products.filter(p=>p.status==="approved"&&p.pricingVerified&&!p.id.startsWith("bs-test-v1-")).length};
   });
   console.info("Blue Spark customer onboarding:",JSON.stringify(result));
  }
  if(["prepare-v1","apply-v1"].includes(ownerImport||"")){
   const {prepareOwnerImport,applyOwnerImport}=await import("./lib/control/owner-legacy-migration");
   try{const result=await locked(s=>ownerImport==="prepare-v1"?prepareOwnerImport(s):applyOwnerImport(s,process.env.BLUE_SPARK_OWNER_IMPORT_PAYLOAD||""));console.info("Blue Spark owner migration:",JSON.stringify(result));}
   catch(e){console.error("Blue Spark owner migration did not complete:",e instanceof Error?e.message.slice(0,170):"unknown error");}
  }
  if(ownerImport==="confirm-balance-v1"){
   const {confirmOwnerPendingBalance}=await import("./lib/control/legacy-balance");
   try{const result=await locked(s=>confirmOwnerPendingBalance(s,JSON.parse(process.env.BLUE_SPARK_OWNER_IMPORT_PAYLOAD||"{}")));console.info("Blue Spark balance confirmation:",JSON.stringify(result));}
   catch(e){console.error("Blue Spark balance confirmation did not complete:",e instanceof Error?e.message.slice(0,120):"unknown error");}
  }
  if(["populate-v1","purge-v1","purge-v2"].includes(mode||"")){const {seedSyntheticData,purgeSyntheticData}=await import("./lib/control/test-data");const result=await locked(s=>mode==="populate-v1"?seedSyntheticData(s):purgeSyntheticData(s));console.info("Blue Spark test data:",JSON.stringify(result));}
 }catch(e){console.error("Blue Spark test data operation did not complete:",e instanceof Error?e.message.slice(0,150):"unknown error");}
 }
}
