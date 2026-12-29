import test from "node:test";
import assert from "node:assert/strict";
import {indexablePage,searchPaths,sitemapXml} from "../lib/search-policy.ts";
const company="bluesparksynergygroup.com",customer="customer.bluesparksynergygroup.com",staff="staff.bluesparksynergygroup.com";
test("only official public pages are search indexable",()=>{
 for(const p of ["/","/company/help","/company/security"])assert.ok(indexablePage("company",company,company,p,false));
 assert.ok(indexablePage("customer",customer,customer,"/customer/login",false));
 assert.equal(indexablePage("customer",customer,customer,"/customer/login",true),false);
 for(const p of ["/settings","/staff/login","/operations","/verify/private","/api/control/state","/api/customer","/staff/recovery","/staff/invitation","/customer/account"])for(const [portal,host] of [["company",company],["staff",staff],["customer",customer]])assert.equal(indexablePage(portal,host,host,p,false),false,p);
 assert.equal(indexablePage("staff",staff,staff,"/",false),false);
 assert.equal(indexablePage("company","blue-spark-web-production.up.railway.app",company,"/",false),false);
 assert.equal(indexablePage(undefined,"localhost",undefined,"/",false),false);
});
test("sitemaps list only canonical anonymous public pages",()=>{
 assert.deepEqual(searchPaths("staff",staff,staff),[]);
 assert.deepEqual(searchPaths("customer",customer,customer),["/customer/login"]);
 assert.equal(sitemapXml("https://"+company,searchPaths("company",company,company)).includes("https://"+company+"/company/help"),true);
 assert.equal(sitemapXml("https://"+company,searchPaths("company",company,company)).includes("/staff/"),false);
 assert.deepEqual(searchPaths("company","blue-spark-web-production.up.railway.app",company),[]);
});
