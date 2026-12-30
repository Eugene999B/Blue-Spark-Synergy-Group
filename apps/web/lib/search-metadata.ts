import type {Metadata} from "next";
import {COMPANY_ORIGIN} from "./portal-origins";
export function publicMetadata(title:string,description:string,canonical:string,verify=false):Metadata{
 const token=process.env.GOOGLE_SITE_VERIFICATION?.trim();
 const homepage=canonical===COMPANY_ORIGIN+"/";
 const image=COMPANY_ORIGIN+(homepage?"/images/enterprise-team.webp":"/images/mobile-account.webp");
 const imageAlt=homepage?"Illustrative photograph of two business professionals":"Illustrative photograph of a woman using a mobile phone";
 return {title,description,alternates:{canonical},openGraph:{title,description,url:canonical,siteName:"Blue Spark Synergy Group",locale:"en_GH",type:"website",images:[{url:image,alt:imageAlt}]},twitter:{card:"summary_large_image",title,description,images:[image]},...(verify&&token&&/^[A-Za-z0-9_-]{10,200}$/.test(token)?{verification:{google:token}}:{})};
}
