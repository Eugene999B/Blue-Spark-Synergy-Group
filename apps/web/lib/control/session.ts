import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import {validStaffAssignment,type Staff,type ControlState} from "./engine";

const COOKIE = "__Host-bs-control";
function key(): Buffer {
  const raw = process.env.BLUE_SPARK_CONTROL_KEY || (!process.env.RAILWAY_SERVICE_NAME ? process.env.BLUE_SPARK_SESSION_KEY || "" : "");
  if (raw) {
    const buffer = Buffer.from(raw, "base64");
    if (buffer.length === 32) return buffer;
  }
  if (process.env.RAILWAY_SERVICE_NAME) throw new Error("BLUE_SPARK_CONTROL_KEY must be 32 bytes of base64 on the staff service.");
  const globalKey = globalThis as typeof globalThis & { __blueSparkControlKey?: Buffer };
  if (!globalKey.__blueSparkControlKey) globalKey.__blueSparkControlKey = randomBytes(32);
  return globalKey.__blueSparkControlKey;
}
function sessionTag(staff: Staff) { return createHmac("sha256", key()).update(staff.passwordHash + ":" + (staff.sessionVersion || "")).digest("base64url"); }
export function seal(staff: Staff, minutes: number, mustChangePassword: boolean): string {
  const body = Buffer.from(JSON.stringify({ staffId: staff.id, exp: Date.now() + minutes * 60_000, pwd: mustChangePassword, tag: sessionTag(staff) })).toString("base64url");
  const mac = createHmac("sha256", key()).update(body).digest("base64url");
  return body + "." + mac;
}
export function open(token: string | undefined): { staffId: string; exp: number; pwd: boolean; tag: string } | null {
  if (!token) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = createHmac("sha256", key()).update(body).digest("base64url");
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { staffId: string; exp: number; pwd: boolean; tag: string };
    if (!payload.staffId || !Number.isFinite(payload.exp) || payload.exp <= Date.now() || typeof payload.tag !== "string") return null;
    return payload;
  } catch { return null; }
}
export async function readSession() {
  const jar = await cookies();
  return open(jar.get(COOKIE)?.value);
}
export async function sessionStaff(state: ControlState): Promise<Staff | null> {
  const session = await readSession();
  if (!session) return null;
  const staff = state.staff.find(s => s.id === session.staffId && s.status === "active");
  return staff && validStaffAssignment(state,staff) && sessionTag(staff) === session.tag ? staff : null;
}
export function cookie(token: string, minutes: number) {
  return { name: COOKIE, value: token, options: { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/", maxAge: minutes * 60 } };
}
export function clearCookie() {
  return { name: COOKIE, value: "", options: { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/", maxAge: 0 } };
}
