const secret=process.env.BLUE_SPARK_SMS_AUTOMATION_KEY;
if(!secret||secret.length<32){console.error("SMS scheduler authentication is unavailable.");process.exit(1);}
try {
 const response=await fetch("https://staff.bluesparksynergygroup.com/api/control/sms-alerts/run",{method:"POST",headers:{authorization:"Bearer "+secret},redirect:"error",signal:AbortSignal.timeout(85000)});
 if(!response.ok)throw Error("Scheduled request failed ("+response.status+").");
 const result=await response.json();
 if(result.ok!==true||!Number.isInteger(result.processed))throw Error("Unexpected scheduler response.");
 console.log("SMS alert check completed; processed:",result.processed);
}catch(e){console.error("SMS scheduler could not complete the check:",e.message);process.exitCode=1;}
