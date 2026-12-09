import { getDatabase } from "@netlify/database";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

let cachedDb: ReturnType<typeof getDatabase> | null = null;

export function getDb() {
  if (!cachedDb) {
    cachedDb = getDatabase();
  }
  return cachedDb;
}

export function getEnv(key: string): string | undefined {
  try {
    if (typeof Netlify !== "undefined" && Netlify?.env?.get) {
      return Netlify.env.get(key);
    }
  } catch {
    // Fallback below
  }
  return process.env[key];
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export function errorJson(message: string, status = 400): Response {
  return json({ error: message }, status);
}

export function formatDbError(err: unknown): string {
  const e = err as { message?: string; code?: string; cause?: { message?: string; code?: string } };
  const pgCode = e?.cause?.code || e?.code || "";
  const causeMsg = e?.cause?.message || "";
  const baseMsg = e?.message || String(err);

  if (pgCode === "42P01" || causeMsg.includes("does not exist")) {
    return `Banco de dados local desatualizado (${causeMsg || pgCode}). Execute "npx netlify database migrations apply" no terminal do projeto e tente novamente.`;
  }
  if (pgCode === "42703") {
    return `Coluna ausente no banco local (${causeMsg}). Execute "npx netlify database migrations apply" no terminal do projeto.`;
  }
  if (causeMsg) {
    return `${causeMsg} (${baseMsg.slice(0, 140)})`;
  }
  return baseMsg;
}

function getSigningSecret(): string {
  return getEnv("SESSION_SECRET") || "credgestao-default-session-secret-change-in-prod";
}

export function signToken(payload: Record<string, unknown>, ttlSeconds = 60 * 60 * 24 * 7): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString("base64url");
  const sig = createHmac("sha256", getSigningSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyToken<T extends Record<string, unknown>>(token: string | null | undefined): T | null {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", getSigningSecret()).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof parsed.exp === "number" && parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed as T;
  } catch {
    return null;
  }
}

export function getBearerToken(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (auth && auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return null;
}

export interface AdminActor {
  role: "admin" | "master";
  adminRole: "owner" | "operator";
  userId: number | null;
  userName: string;
}

export function getAdminActor(req: Request): AdminActor | null {
  const token = getBearerToken(req);
  const payload = verifyToken<{
    role?: string;
    adminRole?: string;
    userId?: number;
    userName?: string;
  }>(token);
  if (!payload || (payload.role !== "admin" && payload.role !== "master")) {
    return null;
  }
  const adminRole: "owner" | "operator" =
    payload.role === "master" || payload.adminRole !== "operator" ? "owner" : "operator";
  return {
    role: payload.role === "master" ? "master" : "admin",
    adminRole,
    userId: typeof payload.userId === "number" ? payload.userId : null,
    userName: String(payload.userName || (adminRole === "owner" ? "Gestor (Dono)" : "Operador")),
  };
}

export function requireAdmin(req: Request): Response | null {
  const actor = getAdminActor(req);
  if (!actor) {
    return errorJson("Acesso administrativo não autorizado. Faça login novamente.", 401);
  }
  return null;
}

export function requireOwner(req: Request): Response | null {
  const actor = getAdminActor(req);
  if (!actor) {
    return errorJson("Acesso administrativo não autorizado. Faça login novamente.", 401);
  }
  if (actor.adminRole !== "owner") {
    return errorJson(
      "Acesso restrito ao Gestor/Dono da empresa. Operadores não têm permissão para visualizar lucro, equipe, configurações ou exportar a base.",
      403
    );
  }
  return null;
}

export function requireMaster(req: Request): Response | null {
  const token = getBearerToken(req);
  const payload = verifyToken<{ role?: string }>(token);
  if (!payload || payload.role !== "master") {
    return errorJson("Acesso restrito ao Painel Master (exclusivo dos administradores da plataforma).", 401);
  }
  return null;
}

export function verifyClientSession(
  req: Request,
  accessToken: string
): { clientId: number } | Response {
  const token = getBearerToken(req);
  const payload = verifyToken<{ role?: string; clientId?: number; accessToken?: string }>(token);
  if (!payload || payload.role !== "client" || !payload.clientId || payload.accessToken !== accessToken) {
    return errorJson("Sessão do cliente inválida ou expirada. Faça login com CPF e PIN.", 401);
  }
  return { clientId: payload.clientId };
}

export function normalizeCpf(cpf: string): string {
  return String(cpf || "").replace(/\D/g, "");
}

export function formatCpf(cpf: string): string {
  const digits = normalizeCpf(cpf);
  if (digits.length !== 11) return cpf;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

export function generatePin(): string {
  const n = Math.floor(100000 + Math.random() * 900000);
  return String(n);
}

export function generateToken(prefix: string): string {
  return `${prefix}-${randomBytes(6).toString("hex")}`;
}

export function generateReferralCode(fullName: string): string {
  const clean = String(fullName || "VIP")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase()
    .slice(0, 6) || "VIP";
  const suffix = Math.floor(100 + Math.random() * 900);
  return `${clean}${suffix}`;
}

export function toNum(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

export function getSiteOrigin(req: Request): string {
  const envUrl = getEnv("URL");
  if (envUrl && envUrl.startsWith("http")) return envUrl.replace(/\/$/, "");
  try {
    const u = new URL(req.url);
    return u.origin;
  } catch {
    return "";
  }
}
