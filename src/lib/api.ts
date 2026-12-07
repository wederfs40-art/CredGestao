const ADMIN_TOKEN_KEY = "credgestao_admin_token";
const MASTER_TOKEN_KEY = "credgestao_master_token";
const PORTAL_TOKEN_PREFIX = "credgestao_portal_token_";

export function getAdminToken(): string | null {
  return localStorage.getItem(ADMIN_TOKEN_KEY);
}

export function setAdminToken(token: string) {
  localStorage.setItem(ADMIN_TOKEN_KEY, token);
}

export function clearAdminToken() {
  localStorage.removeItem(ADMIN_TOKEN_KEY);
}

export function getMasterToken(): string | null {
  return localStorage.getItem(MASTER_TOKEN_KEY);
}

export function setMasterToken(token: string) {
  localStorage.setItem(MASTER_TOKEN_KEY, token);
}

export function clearMasterToken() {
  localStorage.removeItem(MASTER_TOKEN_KEY);
}

export function getPortalToken(accessToken: string): string | null {
  return localStorage.getItem(`${PORTAL_TOKEN_PREFIX}${accessToken}`);
}

export function setPortalToken(accessToken: string, jwt: string) {
  localStorage.setItem(`${PORTAL_TOKEN_PREFIX}${accessToken}`, jwt);
}

export function clearPortalToken(accessToken: string) {
  localStorage.removeItem(`${PORTAL_TOKEN_PREFIX}${accessToken}`);
}

export async function apiFetch<T = any>(
  url: string,
  options: RequestInit & {
    authMode?: "admin" | "master" | "portal" | "none";
    portalAccessToken?: string;
  } = {}
): Promise<T> {
  const { authMode = "admin", portalAccessToken, headers, ...rest } = options;
  const reqHeaders = new Headers(headers || {});

  if (!(rest.body instanceof FormData) && !reqHeaders.has("content-type")) {
    reqHeaders.set("content-type", "application/json");
  }

  if (authMode === "admin") {
    const token = getAdminToken();
    if (token) reqHeaders.set("authorization", `Bearer ${token}`);
  } else if (authMode === "master") {
    const token = getMasterToken();
    if (token) reqHeaders.set("authorization", `Bearer ${token}`);
  } else if (authMode === "portal" && portalAccessToken) {
    const token = getPortalToken(portalAccessToken);
    if (token) reqHeaders.set("authorization", `Bearer ${token}`);
  }

  const res = await fetch(url, { ...rest, headers: reqHeaders });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || `Erro HTTP ${res.status}`);
    (err as any).status = res.status;
    throw err;
  }
  return data as T;
}

export function maskCnpj(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

export function formatBRL(value: unknown): string {
  const n = Number(value || 0);
  return (Number.isFinite(n) ? n : 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function formatDateBR(dateStr: unknown): string {
  if (!dateStr) return "—";
  const clean = String(dateStr).slice(0, 10);
  const [y, m, d] = clean.split("-");
  if (!y || !m || !d) return String(dateStr);
  return `${d}/${m}/${y}`;
}

export function formatDateTimeBR(dateStr: unknown): string {
  if (!dateStr) return "—";
  const dt = new Date(String(dateStr));
  if (Number.isNaN(dt.getTime())) return String(dateStr);
  return dt.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function maskCpf(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

export function isValidCpf(raw: string): boolean {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(digits[i]) * (10 - i);
  let check1 = (sum * 10) % 11;
  if (check1 === 10) check1 = 0;
  if (check1 !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(digits[i]) * (11 - i);
  let check2 = (sum * 10) % 11;
  if (check2 === 10) check2 = 0;
  return check2 === Number(digits[10]);
}

export function maskCep(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

export function maskPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 13);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 11) return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  return `+${digits.slice(0, 2)} (${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9)}`;
}

export function buildWhatsAppUrl(phone: string, text: string): string {
  const digits = String(phone || "").replace(/\D/g, "");
  const full = digits.startsWith("55") && digits.length >= 12 ? digits : `55${digits}`;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

export function getDocumentDownloadUrl(docId: number, token: string | null): string {
  return `/api/files/${docId}${token ? `?token=${encodeURIComponent(token)}` : ""}`;
}

export function translateCategory(cat: string): string {
  const map: Record<string, string> = {
    kyc_selfie: "Selfie de Verificação de Identidade (KYC)",
    identificacao: "Documento de Identificação (RG/CNH)",
    renda: "Comprovante de Renda",
    residencia: "Comprovante de Residência",
    garantia: "Foto / Documento da Garantia",
    contrato: "Contrato Assinado / Anexo",
    outro: "Outro Documento",
  };
  return map[cat] || cat;
}
