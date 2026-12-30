// Temporary, reversible public homepage maintenance. Only the company landing
// page is affected, including the original Railway company hostname.
export function homepageUnavailable(portal:string|undefined,path:string,override:string|undefined):boolean{
 return portal==="company"&&path==="/"&&override?.trim().toLowerCase()!=="false";
}
export const homepageMaintenanceHeaders={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Retry-After":"3600"};
export const homepageMaintenanceHtml='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Temporarily unavailable | Blue Spark Synergy Group</title><style>body{margin:0;display:grid;min-height:100vh;min-height:100dvh;place-items:center;padding:24px;box-sizing:border-box;background:#f5f8fc;color:#173456;font:16px/1.6 system-ui,sans-serif}main{max-width:430px;text-align:center}h1{font-size:clamp(26px,5vw,36px);line-height:1.2;margin:0 0 14px}p{margin:0;color:#53677d}</style></head><body><main><h1>Website temporarily unavailable</h1><p>Blue Spark Synergy Group is making updates. Please check back later.</p></main></body></html>';
