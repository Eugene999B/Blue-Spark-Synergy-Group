import {createHmac} from "node:crypto";
import type {ControlState} from "./engine";

const HOUR=3_600_000, DAY=24*HOUR;
type Bucket={total:number;targets:Record<string,number>};
export type StaffInviteQuota={buckets:Record<string,Bucket>};
const bucketStart=(now:number)=>Math.floor(now/HOUR)*HOUR;
const targetKey=(key:Buffer,phone:string)=>createHmac("sha256",key).update("staff-invite-quota:"+phone).digest("hex");

function add(quota:StaffInviteQuota,key:Buffer,phone:string,now:number){
 const bucket=quota.buckets[String(bucketStart(now))]??={total:0,targets:{}};
 const target=targetKey(key,phone);
 bucket.total++;bucket.targets[target]=(bucket.targets[target]||0)+1;
}

// The rate limiter stores only time-bucketed counts and keyed, non-readable recipient identifiers.
// No invite IDs, names, raw numbers, roles, tokens, profile details or ownership references survive.
export function compactStaffInvitations(state:ControlState,key:Buffer,now:number){
 if(key.length===32){
  if(!state.staffInviteQuota){
   state.staffInviteQuota={buckets:{}};
   // Preserve the old rate limit when migrating legacy records, including recently revoked ones.
   for(const invite of state.invites)if(invite.issuedAt>now-DAY&&invite.issuedAt<=now)add(state.staffInviteQuota,key,invite.phone,invite.issuedAt);
  }
  // Retain the oldest partially overlapping hour conservatively; expire all older counters.
  const cutoff=bucketStart(now-DAY);
  for(const hour of Object.keys(state.staffInviteQuota.buckets))if(Number(hour)<cutoff||Number(hour)>bucketStart(now))delete state.staffInviteQuota.buckets[hour];
 }
 state.invites=state.invites.filter(i=>i.status!=="revoked");
}

/** Called within the same write transaction as reservation, using the normalized destination. */
export function consumeStaffInviteQuota(state:ControlState,key:Buffer,phone:string,now:number){
 if(key.length!==32)throw Error("Invitation security key unavailable.");
 compactStaffInvitations(state,key,now);
 const quota=state.staffInviteQuota!,target=targetKey(key,phone),buckets=Object.values(quota.buckets);
 if(buckets.reduce((n,b)=>n+b.total,0)>=30||buckets.reduce((n,b)=>n+(b.targets[target]||0),0)>=5)throw Error("Invitation limit reached. Try again later.");
 add(quota,key,phone,now);
}
