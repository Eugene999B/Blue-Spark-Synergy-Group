import { STAFF_ORIGIN } from "../portal-origins.ts";

// Keep the reference name as a greeting only; it is not the account's verified name.
// Single-line letters, numbers and ordinary name punctuation prevent extra instructions/links.
export function staffInvitationIntro(referenceName?:string):string {
  const name=(referenceName||"").normalize("NFC").replace(/’/g,"'").replace(new RegExp("[^\\p{L}\\p{M}\\p{N} .'-]","gu")," ").replace(/\s+/g," ").trim().slice(0,80).trim();
  const greeting=name&&name!=="Invited account"?"Dear "+name+",":"Hello,";
  return greeting+" welcome to Blue Spark Synergy Group. Click this link to activate your account within 4 hours:";
}

export function staffInvitationMessage(referenceName:string|undefined,token:string):string {
  if(!/^[a-f0-9]{64}$/.test(token))throw Error("Invalid invitation token.");
  return staffInvitationIntro(referenceName)+"\n"+STAFF_ORIGIN+"/staff/invitation#"+token;
}

const gsmBasic=new Set(Array.from("@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"));
const gsmExtended=new Set(Array.from("^{}\\[~]|€\f"));

// Segment estimates reflect GSM-7 / Unicode concatenation; the provider bills actual segments.
export function invitationSmsSegments(message:string):number {
  let units=0;
  for(const char of message){
    if(gsmBasic.has(char))units++;
    else if(gsmExtended.has(char))units+=2;
    else return message.length<=70?1:Math.ceil(message.length/67);
  }
  return units<=160?1:Math.ceil(units/153);
}
