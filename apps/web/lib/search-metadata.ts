import type {Metadata} from "next";
import {COMPANY_ORIGIN} from "./portal-origins";
export function publicMetadata(title:string,description:string,canonical:string,verify=false):Metadata{
 const token=process.env.GOOGLE_SITE_VERIFICATION?.trim();
 return {title,description,alternates:{canonical},openGraph:{title,description,url:canonical,siteName:"Blue Spark Synergy Group",locale:"en_GH",type:"website",images:[{url:COMPANY_ORIGIN+"/images/ghana-tailoring.webp",alt:"Ghanaian tailoring and textile enterprise"}]},twitter:{card:"summary_large_image",title,description,images:[COMPANY_ORIGIN+"/images/ghana-tailoring.webp"]},...(verify&&token&&/^[A-Za-z0-9_-]{10,200}$/.test(token)?{verification:{google:token}}:{})};
}
