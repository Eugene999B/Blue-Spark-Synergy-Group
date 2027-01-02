import assert from "node:assert/strict";
const base=process.env.BLUE_SPARK_TEST_URL||"http://127.0.0.1:3000";
for(const method of ["GET","POST"]){
 const response=await fetch(base+"/api/exports",{method,headers:{"content-type":"application/json"},body:method==="POST"?"{}":undefined});
 assert.equal(response.status,404,method+" should not serve a sample export");
}
console.log("PASS sample exports are disabled");
