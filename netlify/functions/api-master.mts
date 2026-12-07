import type { Config, Context } from "@netlify/functions";
import {
  errorJson,
  formatDbError,
  getDb,
  getEnv,
  json,
  requireMaster,
  signToken,
} from "./lib/db.ts";

export type LayoutVariant =
  | "nufacil_split"
  | "banco_editorial"
  | "fintech_compact"
  | "private_executive"
  | "app_modern";

const VALID_LAYOUTS: LayoutVariant[] = [
  "nufacil_split",
  "banco_editorial",
  "fintech_compact",
  "private_executive",
  "app_modern",
];

function sanitizeLayout(val: unknown): LayoutVariant {
  return VALID_LAYOUTS.includes(val as LayoutVariant) ? (val as LayoutVariant) : "nufacil_split";
}

export interface BrandingConfig {
  tradeName: string;
  legalName: string;
  cnpj: string;
  tagline: string;
  brandInitials: string;
  officialEmail: string;
  officialPhone: string;
  officialAddress: string;
  websiteUrl: string;
  logoDataUrl: string;
  logoDarkDataUrl: string;
  themePreset: string;
  layoutVariant: LayoutVariant;
  colorMode: "light" | "dark";
  primaryColor: string;
  accentColor: string;
  borderStyle: "pill" | "modern" | "corporate";
  sidebarStyle: "clean" | "branded";
  allowUserDarkToggle: boolean;
  licenseStatus: "ativa" | "suspensa";
  suspensionMessage: string;
  supportPhone: string;
  supportLabel: string;
  privacyPolicyText: string;
}

export const DEFAULT_BRANDING: BrandingConfig = {
  tradeName: "CredGestão Crédito Pessoal",
  legalName: "CredGestão Serviços Financeiros LTDA",
  cnpj: "",
  tagline: "Crédito Pessoal Digital",
  brandInitials: "CG",
  officialEmail: "",
  officialPhone: "",
  officialAddress: "",
  websiteUrl: "",
  logoDataUrl: "",
  logoDarkDataUrl: "",
  themePreset: "nufacil_light",
  layoutVariant: "nufacil_split",
  colorMode: "light",
  primaryColor: "#820AD1",
  accentColor: "#00B67A",
  borderStyle: "pill",
  sidebarStyle: "clean",
  allowUserDarkToggle: true,
  licenseStatus: "ativa",
  suspensionMessage:
    "Sistema temporariamente suspenso por pendência administrativa. Entre em contato com o suporte técnico para regularização imediata.",
  supportPhone: "5594991024289",
  supportLabel: "Suporte Técnico CredGestão",
  privacyPolicyText: "",
};

function sanitizeHex(color: unknown, fallback: string): string {
  const s = String(color || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : fallback;
}

async function loadMergedBranding(): Promise<BrandingConfig> {
  const db = getDb();
  let rows: Array<{ key: string; value: Record<string, unknown> }> = [];
  try {
    rows = await db.sql<{ key: string; value: Record<string, unknown> }>`
      SELECT key, value FROM app_settings WHERE key IN ('branding', 'general')
    `;
  } catch {
    return DEFAULT_BRANDING;
  }

  const map: Record<string, Record<string, unknown>> = {};
  for (const r of rows) map[r.key] = r.value || {};
  const b = map.branding || {};
  const g = map.general || {};

  const tradeName = String(b.tradeName || g.companyName || DEFAULT_BRANDING.tradeName);
  const logoDataUrl = String(b.logoDataUrl || g.logoDataUrl || "");

  return {
    tradeName,
    legalName: String(b.legalName || tradeName),
    cnpj: String(b.cnpj || ""),
    tagline: String(b.tagline || DEFAULT_BRANDING.tagline),
    brandInitials: String(b.brandInitials || tradeName.slice(0, 2).toUpperCase() || "CG").slice(0, 3).toUpperCase(),
    officialEmail: String(b.officialEmail || ""),
    officialPhone: String(b.officialPhone || g.ownerPhone || ""),
    officialAddress: String(b.officialAddress || ""),
    websiteUrl: String(b.websiteUrl || ""),
    logoDataUrl,
    logoDarkDataUrl: String(b.logoDarkDataUrl || ""),
    themePreset: String(b.themePreset || DEFAULT_BRANDING.themePreset),
    layoutVariant: sanitizeLayout(b.layoutVariant),
    colorMode: b.colorMode === "dark" ? "dark" : "light",
    primaryColor: sanitizeHex(b.primaryColor, DEFAULT_BRANDING.primaryColor),
    accentColor: sanitizeHex(b.accentColor, DEFAULT_BRANDING.accentColor),
    borderStyle:
      b.borderStyle === "modern" || b.borderStyle === "corporate" ? b.borderStyle : "pill",
    sidebarStyle: b.sidebarStyle === "branded" ? "branded" : "clean",
    allowUserDarkToggle:
      b.allowUserDarkToggle !== undefined ? Boolean(b.allowUserDarkToggle) : true,
    licenseStatus: b.licenseStatus === "suspensa" ? "suspensa" : "ativa",
    suspensionMessage: String(b.suspensionMessage || DEFAULT_BRANDING.suspensionMessage),
    supportPhone: String(b.supportPhone || DEFAULT_BRANDING.supportPhone),
    supportLabel: String(b.supportLabel || DEFAULT_BRANDING.supportLabel),
    privacyPolicyText: String(b.privacyPolicyText || g.privacyPolicyText || ""),
  };
}

export default async (req: Request, _context: Context) => {
  const url = new URL(req.url);
  const path = url.pathname;
  const db = getDb();

  try {
    // PUBLIC: GET /api/public/branding (loaded at app startup to apply white-label identity & theme)
    if (path === "/api/public/branding" && req.method === "GET") {
      const branding = await loadMergedBranding();
      return json({ branding });
    }

    // POST /api/master/login (Exclusive Super-Admin login — separate from client /admin password!)
    if (path === "/api/master/login" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const password = String(body.password || "").trim();

      let storedPassword = "";
      try {
        const [row] = await db.sql<{ value: { masterPassword?: string } }>`
          SELECT value FROM app_settings WHERE key = 'master_auth'
        `;
        storedPassword = String(row?.value?.masterPassword || "");
      } catch {
        // Fallback below
      }

      const envMaster = getEnv("MASTER_PASSWORD");
      const expected = envMaster || storedPassword || "master2026";

      if (!password || password !== expected) {
        return errorJson("Senha Master incorreta. Acesso exclusivo dos proprietários da plataforma.", 401);
      }

      const token = signToken({ role: "master" }, 60 * 60 * 24 * 3);
      return json({ token, role: "master" });
    }

    // Protected Master Routes below
    const authErr = requireMaster(req);
    if (authErr) return authErr;

    // GET /api/master/me
    if (path === "/api/master/me" && req.method === "GET") {
      const branding = await loadMergedBranding();
      return json({ authenticated: true, role: "master", branding });
    }

    // GET /api/master/branding
    if (path === "/api/master/branding" && req.method === "GET") {
      const branding = await loadMergedBranding();
      const [stats] = await db.sql<Record<string, unknown>>`
        SELECT
          (SELECT COUNT(*)::int FROM clients) AS clients_count,
          (SELECT COUNT(*)::int FROM contracts) AS contracts_count,
          (SELECT COUNT(*)::int FROM pre_analyses) AS pre_analyses_count
      `;
      return json({ branding, stats });
    }

    // PUT /api/master/branding
    if (path === "/api/master/branding" && req.method === "PUT") {
      const body = await req.json().catch(() => ({}));
      const current = await loadMergedBranding();
      const b = body.branding || body;

      const updated: BrandingConfig = {
        tradeName: String(b.tradeName ?? current.tradeName).trim() || DEFAULT_BRANDING.tradeName,
        legalName: String(b.legalName ?? current.legalName).trim(),
        cnpj: String(b.cnpj ?? current.cnpj).trim(),
        tagline: String(b.tagline ?? current.tagline).trim() || DEFAULT_BRANDING.tagline,
        brandInitials:
          String(b.brandInitials ?? current.brandInitials)
            .trim()
            .toUpperCase()
            .slice(0, 3) || "CG",
        officialEmail: String(b.officialEmail ?? current.officialEmail).trim(),
        officialPhone: String(b.officialPhone ?? current.officialPhone).trim(),
        officialAddress: String(b.officialAddress ?? current.officialAddress).trim(),
        websiteUrl: String(b.websiteUrl ?? current.websiteUrl).trim(),
        logoDataUrl:
          b.logoDataUrl !== undefined
            ? String(b.logoDataUrl || "").slice(0, 450_000)
            : current.logoDataUrl,
        logoDarkDataUrl:
          b.logoDarkDataUrl !== undefined
            ? String(b.logoDarkDataUrl || "").slice(0, 450_000)
            : current.logoDarkDataUrl,
        themePreset: String(b.themePreset ?? current.themePreset),
        layoutVariant: sanitizeLayout(b.layoutVariant ?? current.layoutVariant),
        colorMode: b.colorMode === "dark" ? "dark" : "light",
        primaryColor: sanitizeHex(b.primaryColor ?? current.primaryColor, DEFAULT_BRANDING.primaryColor),
        accentColor: sanitizeHex(b.accentColor ?? current.accentColor, DEFAULT_BRANDING.accentColor),
        borderStyle:
          b.borderStyle === "modern" || b.borderStyle === "corporate" ? b.borderStyle : "pill",
        sidebarStyle: b.sidebarStyle === "branded" ? "branded" : "clean",
        allowUserDarkToggle:
          b.allowUserDarkToggle !== undefined
            ? Boolean(b.allowUserDarkToggle)
            : current.allowUserDarkToggle,
        licenseStatus: b.licenseStatus === "suspensa" ? "suspensa" : "ativa",
        suspensionMessage: String(b.suspensionMessage ?? current.suspensionMessage).trim(),
        supportPhone: String(b.supportPhone ?? current.supportPhone).trim(),
        supportLabel: String(b.supportLabel ?? current.supportLabel).trim(),
        privacyPolicyText: String(b.privacyPolicyText ?? current.privacyPolicyText),
      };

      // Persist white-label branding
      await db.sql`
        INSERT INTO app_settings (key, value, updated_at)
        VALUES ('branding', ${JSON.stringify(updated)}::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
      `;

      // Synchronize general settings (companyName, logoDataUrl, ownerPhone, privacyPolicyText, optional client admin password reset)
      const [existingGen] = await db.sql<{ value: Record<string, unknown> }>`
        SELECT value FROM app_settings WHERE key = 'general'
      `;
      const syncedGen: Record<string, unknown> = {
        ...(existingGen?.value || {}),
        companyName: updated.tradeName,
        logoDataUrl: updated.logoDataUrl,
        privacyPolicyText: updated.privacyPolicyText,
      };
      if (updated.officialPhone) {
        syncedGen.ownerPhone = updated.officialPhone;
      }
      if (body.resetClientAdminPassword && String(body.resetClientAdminPassword).trim().length >= 4) {
        syncedGen.adminPassword = String(body.resetClientAdminPassword).trim();
      }
      await db.sql`
        INSERT INTO app_settings (key, value, updated_at)
        VALUES ('general', ${JSON.stringify(syncedGen)}::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
      `;

      // Optional update of Master Super-Admin password
      if (body.newMasterPassword && String(body.newMasterPassword).trim().length >= 6) {
        await db.sql`
          INSERT INTO app_settings (key, value, updated_at)
          VALUES ('master_auth', ${JSON.stringify({ masterPassword: String(body.newMasterPassword).trim() })}::jsonb, NOW())
          ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
        `;
      }

      return json({ ok: true, branding: updated });
    }

    return errorJson("Rota Master não encontrada.", 404);
  } catch (err) {
    console.error("api-master error:", err);
    return errorJson(`Erro interno: ${formatDbError(err)}`, 500);
  }
};

export const config: Config = {
  path: [
    "/api/public/branding",
    "/api/master/login",
    "/api/master/me",
    "/api/master/branding",
  ],
};
