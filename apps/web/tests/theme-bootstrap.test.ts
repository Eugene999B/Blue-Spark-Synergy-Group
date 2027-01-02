import assert from "node:assert/strict";
import {test} from "node:test";
import {runInNewContext} from "node:vm";
import {themeBootstrap} from "../lib/theme-bootstrap.ts";

type Store=Map<string,string>;
function browser(hostname:string,storage:Store,cookies:Store,blocked=false){
 const root={dataset:{bsTheme:"dark"},style:{colorScheme:"dark"}};
 const meta={content:"dark",setAttribute(_name:string,value:string){this.content=value;}};
 const document={documentElement:root,querySelector:()=>meta,get cookie(){if(blocked)throw Error("Cookie denied");return [...cookies].map(([k,v])=>k+"="+v).join(";");},set cookie(value:string){if(blocked)throw Error("Cookie denied");const [first,...rest]=value.split(";"),[k,v]=first.split("=");if(rest.some(s=>s.trim()==="Max-Age=0"))cookies.delete(k);else cookies.set(k,v);}};
 const localStorage={getItem(k:string){if(blocked)throw Error("Storage denied");return storage.get(k)||null;},setItem(k:string,v:string){if(blocked)throw Error("Storage denied");storage.set(k,v);},removeItem(k:string){if(blocked)throw Error("Storage denied");storage.delete(k);}};
 const window={dispatchEvent:()=>undefined,blueSparkThemeV3:undefined as undefined|{sync:()=>string;select:(t:"light"|"dark")=>string}};
 runInNewContext(themeBootstrap,{location:{hostname},document,localStorage,window,Event:class{},Date,Number});
 return {root,meta,controller:window.blueSparkThemeV3!};
}

test("upgrade resets legacy dark preference and preserves new explicit choice across official portals",()=>{
 const legacy="blue-spark-theme",v2="blue-spark-theme-v2",cookies=new Map([[legacy,"dark"],[v2,"dark.1798700000000"],["session-test","intact"]]),storage=new Map([[legacy,"dark"],[v2,"dark.1798700000000"],["layout-test","deck"]]);
 const site=browser("bluesparksynergygroup.com",storage,cookies);
 assert.equal(site.root.dataset.bsTheme,"light");assert.equal(site.meta.content,"only light");assert.equal(site.root.style.colorScheme,"only light");assert.equal(storage.has(legacy),false);assert.equal(cookies.has(legacy),false);assert.equal(storage.has(v2),false);assert.equal(cookies.has(v2),false);assert.equal(cookies.get("session-test"),"intact");assert.equal(storage.get("layout-test"),"deck");
 site.controller.select("dark");assert.equal(site.root.dataset.bsTheme,"dark");assert.equal(site.meta.content,"dark");
 const staff=browser("staff.bluesparksynergygroup.com",new Map([[legacy,"dark"],[v2,"light.1798700000000"]]),cookies);
 assert.equal(staff.root.dataset.bsTheme,"dark");
 staff.controller.select("light");assert.equal(site.controller.sync(),"light");
 const customer=browser("customer.bluesparksynergygroup.com",new Map(),cookies);
 assert.equal(customer.root.dataset.bsTheme,"light");assert.equal(customer.meta.content,"only light");
});
test("local-only hosts reset old preference, persist new choice and never use system dark mode",()=>{
 const storage=new Map([["blue-spark-theme","dark"],["blue-spark-theme-v2","dark.1798700000000"]]),cookies=new Map<string,string>();
 const old=browser("blue-spark-web-production.up.railway.app",storage,cookies);
 assert.equal(old.root.dataset.bsTheme,"light");old.controller.select("dark");
 assert.equal(browser("blue-spark-web-production.up.railway.app",storage,cookies).root.dataset.bsTheme,"dark");
});
test("theme switch still works when cookies and local storage are disabled",()=>{
 const page=browser("staff.bluesparksynergygroup.com",new Map(),new Map(),true);
 assert.equal(page.root.dataset.bsTheme,"light");page.controller.select("dark");assert.equal(page.controller.sync(),"dark");page.controller.select("light");assert.equal(page.controller.sync(),"light");
});

test("an older open tab cannot restore a preference from the superseded reset version",()=>{
 const v2="blue-spark-theme-v2",storage=new Map([[v2,"dark.1798700000000"]]),cookies=new Map([[v2,"dark.1798700000000"]]);
 const page=browser("staff.bluesparksynergygroup.com",storage,cookies);
 assert.equal(page.controller.sync(),"light");
 storage.set(v2,"dark.9999999999999");cookies.set(v2,"dark.9999999999999");
 assert.equal(page.controller.sync(),"light");
 page.controller.select("dark");
 assert.equal(browser("customer.bluesparksynergygroup.com",new Map([[v2,"light.9999999999999"]]),cookies).controller.sync(),"dark");
});
