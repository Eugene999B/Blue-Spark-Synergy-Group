import {captureSmsAlerts} from "./sms-alerts";
import {compactStaffInvitations} from "./staff-invite-privacy";
import {encryptFile,decryptFile} from "./case-files";
import { randomBytes, scrypt, timingSafeEqual, createHmac } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { emptyState, publishedCompany, type ControlState, type Organization, type AuditEvent } from "./engine";

const FILE = process.env.BLUE_SPARK_CONTROL_FILE || "/tmp/bluespark-control.json";
let chain: Promise<unknown> = Promise.resolve();
let dummyHashPromise: Promise<string> | null = null;

export type EvidenceVault={put:(id:string,bytes:Buffer)=>Promise<void>;get:(id:string)=>Promise<Buffer>};
export function locked<T>(work: (state: ControlState, vault?:EvidenceVault) => Promise<T> | T): Promise<T> {
  const run = chain.then(async () => {
    const url = process.env.BLUE_SPARK_DATABASE_URL;
    if (url) return databaseTransaction(url, work);
    if (process.env.RAILWAY_SERVICE_NAME || process.env.NODE_ENV === "production" && process.env.BLUE_SPARK_LOCAL_TEST !== "true") throw new Error("Institution database is unavailable.");
    const state = await load();
    const previous=new Set(state.audit), before=new Map(state.applications.map(a=>[a.id,a.status]));
    const pending=new Map<string,Buffer>();
    const fixtureVault=process.env.BLUE_SPARK_LOCAL_TEST==="true"&&process.env.BLUE_SPARK_FIXTURE_TESTS==="true"&&!process.env.RAILWAY_SERVICE_NAME?{
     put:async(id:string,bytes:Buffer)=>{if(!/^[A-Za-z0-9-]{1,100}$/.test(id)||pending.has(id))throw new Error("Invalid local fixture evidence ID.");pending.set(id,encryptFile(id,bytes));},
     get:async(id:string)=>{if(!/^[A-Za-z0-9-]{1,100}$/.test(id))throw new Error("Invalid local fixture evidence ID.");return decryptFile(id,pending.get(id)||await readFile(FILE+".vault/"+id));}
    }:undefined;
    const result = await work(state,fixtureVault);
    if(pending.size){await mkdir(FILE+".vault",{recursive:true,mode:0o700});for(const [id,bytes] of pending)await writeFile(FILE+".vault/"+id,bytes,{mode:0o600,flag:"wx"});}
    captureSmsAlerts(state,state.audit.filter(e=>!previous.has(e)),before);
    state.audit=state.audit.slice(0,500);
    await save(state);
    return result;
  });
  chain = run.then(() => undefined, () => undefined);
  return run;
}
/** Snapshot for read-only requests and optimistic pricing outside write transactions. */
export async function readControl<T>(work:(state:ControlState)=>T|Promise<T>):Promise<T>{
  const url=process.env.BLUE_SPARK_DATABASE_URL;
  if(!url){
    if(process.env.RAILWAY_SERVICE_NAME||process.env.NODE_ENV==="production"&&process.env.BLUE_SPARK_LOCAL_TEST!=="true")throw new Error("Institution database is unavailable.");
    return work(await load());
  }
  const {Client}=await import("pg");const client=new Client({connectionString:url,connectionTimeoutMillis:5000});
  await client.connect();
  try{
    const table=await client.query<{exists:boolean}>("select to_regclass('bluespark_control') is not null as exists");
    if(!table.rows[0]?.exists)return work(emptyState());
    const result=await client.query<{document:ControlState}>("select document from bluespark_control where id=1");
    return work(result.rows[0]?normalize(result.rows[0].document):emptyState());
  }finally{await client.end();}
}
export function dummyPasswordHash(): Promise<string> {
  dummyHashPromise ??= hashPassword("not-a-real-password");
  return dummyHashPromise;
}

async function load(): Promise<ControlState> {
  try {
    return normalize(JSON.parse(await readFile(FILE, "utf8")) as ControlState);
  } catch (error) {
    if((error as NodeJS.ErrnoException).code==="ENOENT")return emptyState();
    throw new Error("Local institution record could not be read; it has not been overwritten.",{cause:error});
  }
}
async function save(state: ControlState): Promise<void> {
  await mkdir(dirname(FILE), { recursive: true });
  const temporary = FILE + ".tmp";
  await writeFile(temporary, JSON.stringify(state), { mode: 0o600 });
  await rename(temporary, FILE);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await new Promise<Buffer>((resolve, reject) => scrypt(password, salt, 32, (error, derived) => error ? reject(error) : resolve(derived)));
  return "scrypt$" + salt.toString("base64url") + "$" + key.toString("base64url");
}
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [method, salt, key] = stored.split("$");
  if (method !== "scrypt" || !salt || !key) return false;
  const derived = await new Promise<Buffer>((resolve, reject) => scrypt(password, Buffer.from(salt, "base64url"), 32, (error, out) => error ? reject(error) : resolve(out)));
  const expected = Buffer.from(key, "base64url");
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}

async function databaseTransaction<T>(url: string, work: (state: ControlState,vault?:EvidenceVault) => Promise<T> | T): Promise<T> {
  const { Client } = await import("pg");
  const client = new Client({ connectionString: url, connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    await client.query("begin");
    // Serialize initialization and all updates across replicas, not just within one Node process.
    await client.query("select pg_advisory_xact_lock(434534, 1)");
    await client.query("create table if not exists bluespark_control (id integer primary key, document jsonb not null)");
    await client.query("insert into bluespark_control (id, document) values (1, $1::jsonb) on conflict (id) do nothing", [JSON.stringify(emptyState())]);
    const result = await client.query<{ document: ControlState }>("select document from bluespark_control where id = 1 for update");
    const state = normalize(result.rows[0].document);
    await client.query("create table if not exists bluespark_control_audit (seq bigserial primary key, event_text text not null, previous_hash text not null, event_hash text not null unique)");
    await client.query("create or replace function bluespark_audit_immutable() returns trigger language plpgsql as $$ begin raise exception 'Audit events cannot be altered'; end; $$");
    await client.query("do $$ begin if not exists (select 1 from pg_trigger where tgname='bluespark_audit_immutable_trigger' and tgrelid='bluespark_control_audit'::regclass) then create trigger bluespark_audit_immutable_trigger before update or delete or truncate on bluespark_control_audit for each statement execute function bluespark_audit_immutable(); end if; end; $$");
    const tail=await client.query<{event_hash:string}>("select event_hash from bluespark_control_audit order by seq desc limit 1");
    let previous=tail.rows[0]?.event_hash||"GENESIS";const oldAudit=new Set(state.audit);const before=new Map(state.applications.map(a=>[a.id,a.status]));
    const key=Buffer.from(process.env.BLUE_SPARK_CONTROL_KEY||"","base64");if(key.length!==32)throw new Error("Audit signing key unavailable.");
    const append=async(event:AuditEvent)=>{const serialized=JSON.stringify(event);const hash=createHmac("sha256",key).update(previous+"\n"+serialized).digest("hex");await client.query("insert into bluespark_control_audit(event_text,previous_hash,event_hash) values($1,$2,$3)",[serialized,previous,hash]);previous=hash;};
    if(!tail.rows.length)for(const event of [...state.audit].reverse())await append(event);
    const ensure=async()=>{await client.query("create table if not exists bluespark_evidence_vault (id text primary key, payload bytea not null, created_at timestamptz not null default now())");};
    const vault:EvidenceVault={
      put:async(id,bytes)=>{await ensure();await client.query("insert into bluespark_evidence_vault(id,payload) values($1,$2)",[id,encryptFile(id,bytes)]);},
      get:async(id)=>{await ensure();const r=await client.query<{payload:Buffer}>("select payload from bluespark_evidence_vault where id=$1",[id]);if(!r.rows[0])throw new Error("Private file unavailable.");return decryptFile(id,r.rows[0].payload);}
    };
    const response = await work(state,vault);
    const events=state.audit.filter(e=>!oldAudit.has(e));
    captureSmsAlerts(state,events,before);
    for(const event of events.reverse())await append(event);
    state.audit=state.audit.slice(0,500);
    await client.query("update bluespark_control set document = $1::jsonb where id = 1", [JSON.stringify(state)]);
    await client.query("commit");
    return response;
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally { await client.end(); }
}
function normalize(parsed: ControlState): ControlState {
  const base = emptyState();
  const state:ControlState = {
    ...base, ...parsed,
    security: { ...base.security, ...parsed.security, mfaRequiredForStaff: false },
    businessPolicies: parsed.businessPolicies || [],
    usedAdminRecoveryHashes: parsed.usedAdminRecoveryHashes || [],
    customers: parsed.customers || [],
    applications: parsed.applications || [],
    audit: parsed.audit || [],
    invites: (parsed.invites || []).map(i=>i.expiresAt<=Date.now()&&(i.status==="sending"||i.status==="sent")?{...i,status:"expired" as const,tokenHash:"",otp:undefined}:i),
    recoveries: (parsed.recoveries || []).map(i=>i.expiresAt<=Date.now()&&(i.status==="sending"||i.status==="sent")?{...i,status:"expired" as const,tokenHash:""}:i),
    products:(parsed.products||[]).map(p=>({...p,rateBasis:p.rateBasis||"ANNUAL",pricingVerified:p.pricingVerified===true&&!(p.method==="REDUCING"&&p.rateBasis==="FOR_THE_TERM")})),
    roles: parsed.roles?.length ? [...parsed.roles, ...base.roles.filter(r=>!parsed.roles.some(p=>p.id===r.id))].map(r=>r.system?base.roles.find(x=>x.id===r.id)||r:{...r,permissions:r.permissions.includes("lending.originate")?r.permissions.filter(p=>p!=="lending.branch_review"&&p!=="lending.head_office"):r.permissions}) : base.roles
  };
  compactStaffInvitations(state,Buffer.from(process.env.BLUE_SPARK_CONTROL_KEY||"","base64"),Date.now());
  return state;
}

/** Read the business profile without taking a write lock or loading staff/customer records. */
export async function readPublishedCompany(){
  const url=process.env.BLUE_SPARK_DATABASE_URL;
  if(!url)throw new Error("Institution database is unavailable.");
  const {Client}=await import("pg");
  const client=new Client({connectionString:url,connectionTimeoutMillis:2500});
  await client.connect();
  try{
    await client.query("set statement_timeout = 2000");
    const result=await client.query<{organization:Organization}>("select document->'organization' as organization from bluespark_control where id=1");
    return publishedCompany({organization:result.rows[0]?.organization||emptyState().organization});
  }finally{await client.end();}
}
