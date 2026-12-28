import {createHmac,timingSafeEqual,randomBytes} from "node:crypto";
export function bridgeKey():Buffer|null {
 const key=process.env.BLUE_SPARK_CUSTOMER_BRIDGE_KEY||"";return /^[0-9a-f]{64}$/.test(key)?Buffer.from(key,"hex"):null;
}
export function bridgeSignature(key:Buffer,at:string,nonce:string,body:string){return createHmac("sha256",key).update(at+"\n"+nonce+"\n"+body).digest("hex");}
export function validBridge(key:Buffer,at:string,nonce:string,body:string,signature:string,now=Date.now()){
 if(!/^\d{13}$/.test(at)||Math.abs(Number(at)-now)>30000||!/^\w{32,64}$/.test(nonce)||!(/^[a-f0-9]{64}$/.test(signature)))return false;
 return timingSafeEqual(Buffer.from(signature,"hex"),Buffer.from(bridgeSignature(key,at,nonce,body),"hex"));
}
export function bridgeEnvelope(key:Buffer,body:string){const at=String(Date.now()),nonce=randomBytes(24).toString("hex");return {"x-bs-time":at,"x-bs-nonce":nonce,"x-bs-signature":bridgeSignature(key,at,nonce,body)};}
