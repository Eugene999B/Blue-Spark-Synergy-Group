// Only non-sensitive gateway metadata is retained; never persist provider bodies.
export type SmsGatewayOutcome={status:"accepted"|"rejected"|"unknown";providerId?:string;reason?:string};
export function parseSmsGatewayResponse(httpStatus:number,body:unknown):SmsGatewayOutcome{
 if([400,401,403,422,429].includes(httpStatus))return {status:"rejected",reason:"Gateway refused the request ("+httpStatus+")."};
 if(httpStatus<200||httpStatus>=300)return {status:"unknown",reason:"Gateway response uncertain. Check the Arkesel report."};
 if(!body||typeof body!=="object")return {status:"unknown",reason:"Gateway response uncertain. Check the Arkesel report."};
 const result=body as {status?:unknown;data?:unknown};
 if(result.status!=="success")return {status:"unknown",reason:"Gateway acceptance not confirmed. Check the Arkesel report."};
 const item=Array.isArray(result.data)?result.data.length===1?result.data[0]:undefined:result.data;
 const id=item&&typeof item==="object"?(item as {id?:unknown}).id:undefined;
 return {status:"accepted",providerId:typeof id==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(id)?id:undefined};
}
