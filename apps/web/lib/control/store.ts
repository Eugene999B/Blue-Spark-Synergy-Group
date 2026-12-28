import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { emptyState, publishedCompany, type ControlState, type Organization } from "./engine";

const FILE = process.env.BLUE_SPARK_CONTROL_FILE || "/tmp/bluespark-control.json";
let chain: Promise<unknown> = Promise.resolve();
let dummyHashPromise: Promise<string> | null = null;

export function locked<T>(work: (state: ControlState) => Promise<T> | T): Promise<T> {
  const run = chain.then(async () => {
    const url = process.env.BLUE_SPARK_DATABASE_URL;
    if (url) return databaseTransaction(url, work);
    if (process.env.RAILWAY_SERVICE_NAME || process.env.NODE_ENV === "production" && process.env.BLUE_SPARK_LOCAL_TEST !== "true") throw new Error("Institution database is unavailable.");
    const state = await load();
    const result = await work(state);
    await save(state);
    return result;
  });
  chain = run.then(() => undefined, () => undefined);
  return run;
}
export function dummyPasswordHash(): Promise<string> {
  dummyHashPromise ??= hashPassword("not-a-real-password");
  return dummyHashPromise;
}

async function load(): Promise<ControlState> {
  try {
    return normalize(JSON.parse(await readFile(FILE, "utf8")) as ControlState);
  } catch {
    return emptyState();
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

async function databaseTransaction<T>(url: string, work: (state: ControlState) => Promise<T> | T): Promise<T> {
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
    const response = await work(state);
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
  return {
    ...base, ...parsed,
    security: { ...base.security, ...parsed.security, mfaRequiredForStaff: true },
    customers: parsed.customers || [],
    applications: parsed.applications || [],
    audit: parsed.audit || [],
    invites: (parsed.invites || []).map(i=>i.expiresAt<=Date.now()&&(i.status==="sending"||i.status==="sent")?{...i,status:"expired" as const,tokenHash:""}:i),
    recoveries: (parsed.recoveries || []).map(i=>i.expiresAt<=Date.now()&&(i.status==="sending"||i.status==="sent")?{...i,status:"expired" as const,tokenHash:""}:i),
    roles: parsed.roles?.length ? parsed.roles : base.roles
  };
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
