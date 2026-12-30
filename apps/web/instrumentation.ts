export async function register(){
 if(process.env.NEXT_RUNTIME==="nodejs"){
 if(process.env.NEXT_PHASE==="phase-production-build")return;
 const mode=process.env.BLUE_SPARK_TEST_DATA;
 if(!["populate-v1","purge-v1"].includes(mode||""))return;
 // Exact deployment identity: never execute in another service, build, or environment.
 if(process.env.RAILWAY_PROJECT_ID!=="d0498adb-6d56-4769-8274-a4d7b1f70b19"||process.env.RAILWAY_SERVICE_ID!=="9077a430-9da2-40fd-bfbf-4e033a5054f6"||process.env.RAILWAY_ENVIRONMENT_ID!=="4af77b7d-e3c4-4ead-851e-ffa7e5816aa6"||!process.env.BLUE_SPARK_DATABASE_URL){console.error("Blue Spark test data: wrong deployment identity; skipped.");return;}
 try{
  const {locked}=await import("./lib/control/store");
  const {seedSyntheticData,purgeSyntheticData}=await import("./lib/control/test-data");
  const result=await locked(s=>mode==="populate-v1"?seedSyntheticData(s):purgeSyntheticData(s));
  console.info("Blue Spark test data:",JSON.stringify(result));
 }catch(e){console.error("Blue Spark test data operation did not complete:",e instanceof Error?e.message.slice(0,150):"unknown error");}
 }
}
