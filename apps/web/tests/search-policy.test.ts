import test from "node:test";
import {homepageUnavailable,homepageMaintenanceHeaders,homepageMaintenanceHtml} from "../lib/public-maintenance.ts";
import assert from "node:assert/strict";
import {staffPageBlocked} from "../lib/portal-routing.ts";
import {COMPANY_SEARCH_IMAGES,indexablePage,searchPaths,sitemapXml} from "../lib/search-policy.ts";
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

test("public home sitemap includes only the intended public brand and photograph images",()=>{
 const xml=sitemapXml("https://"+company,searchPaths("company",company,company),COMPANY_SEARCH_IMAGES);
 assert.ok(xml.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'));
 assert.equal((xml.match(/<image:loc>/g)||[]).length,5);
 for(const image of ["/logo-official.svg","/images/brand-logo.png","/images/enterprise-team.webp","/images/enterprise-work.webp","/images/mobile-account.webp"])assert.ok(xml.includes("<image:loc>https://"+company+image+"</image:loc>"));
 assert.ok(!xml.includes("/staff/"));
 assert.ok(!xml.includes("/api/"));
 const customerXml=sitemapXml("https://"+customer,searchPaths("customer",customer,customer),COMPANY_SEARCH_IMAGES);
 assert.ok(!customerXml.includes("<image:loc>"));
});


test("temporary homepage maintenance is reversible and isolated from all other routes",()=>{
 assert.equal(homepageUnavailable("company","/",undefined),true);
 assert.equal(homepageUnavailable("company","/","true"),true);
 assert.equal(homepageUnavailable("company","/","false"),false);
 for(const path of ["/company/help","/company/security","/robots.txt","/sitemap.xml","/api/public-support","/customer/login","/settings"])assert.equal(homepageUnavailable("company",path,undefined),false,path);
 for(const portal of ["staff","customer",undefined])assert.equal(homepageUnavailable(portal,"/",undefined),false);
 assert.equal(homepageMaintenanceHeaders["Cache-Control"],"no-store");
 assert.equal(homepageMaintenanceHeaders["Retry-After"],"3600");
 assert.ok(homepageMaintenanceHtml.includes("Website temporarily unavailable"));
});

test("public and customer portals do not expose staff workspace redirects",()=>{
 for(const host of ["company","customer"] as const){
  for(const path of ["/settings","/staff/login","/staff/recovery","/staff/invitation","/operations","/workspace/customers","/exports"])assert.equal(staffPageBlocked(host,"staff",path),true,path);
  assert.equal(staffPageBlocked(host,"staff","/verify/document-token"),false);
  assert.equal(staffPageBlocked(host,"customer","/customer/login"),false);
  assert.equal(staffPageBlocked(host,"company","/company/help"),false);
 }
 assert.equal(staffPageBlocked("staff","staff","/settings"),false);
 assert.equal(staffPageBlocked(undefined,"staff","/settings"),false);
});
