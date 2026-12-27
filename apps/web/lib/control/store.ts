import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { emptyState, type ControlState } from "./engine";

const FILE = process.env.BLUE_SPARK_CONTROL_FILE || "/tmp/bluespark-control.json";
let chain: Promise<unknown> = Promise.resolve();
let dummyHashPromise: Promise<string> | null = null;

export function locked<T>(work: (state: ControlState) => Promise<T> | T): Promise<T> {
  const run = chain.then(async () => {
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
  const fromDb = await readDatabase();
  if (fromDb) return fromDb;
  try {
    return normalize(JSON.parse(await readFile(FILE, "utf8")) as ControlState);
  } catch {
    return emptyState();
  }
}
async function save(state: ControlState): Promise<void> {
  if (await writeDatabase(state)) return;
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

async function database(): Promise<{ query: (sql: string, params?: unknown[]) => Promise<{ rows: { document?: ControlState }[] }>; end: () => Promise<void> } | null> {
  const url = process.env.BLUE_SPARK_DATABASE_URL;
  if (!url) return null;
  const { Client } = await import("pg") as unknown as { Client: new (config: { connectionString: string }) => { connect: () => Promise<void>; query: (sql: string, params?: unknown[]) => Promise<{ rows: { document?: ControlState }[] }>; end: () => Promise<void> } };
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}
async function readDatabase(): Promise<ControlState | null> {
  const client = await database();
  if (!client) return null;
  try {
    await client.query("create table if not exists bluespark_control (id integer primary key, document jsonb not null)");
    const result = await client.query("select document from bluespark_control where id = 1");
    return normalize(result.rows[0]?.document ?? emptyState());
  } finally { await client.end(); }
}
async function writeDatabase(state: ControlState): Promise<boolean> {
  const client = await database();
  if (!client) return false;
  try {
    await client.query("create table if not exists bluespark_control (id integer primary key, document jsonb not null)");
    await client.query("insert into bluespark_control (id, document) values (1, $1::jsonb) on conflict (id) do update set document = excluded.document", [JSON.stringify(state)]);
    return true;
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
    roles: parsed.roles?.length ? parsed.roles : base.roles
  };
}
