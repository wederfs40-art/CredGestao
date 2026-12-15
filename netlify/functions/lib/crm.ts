import { getDb, getEnv, toNum } from "./db.ts";
import {
  buildWhatsAppLink,
  dispatchWhatsAppMessage,
  formatCurrencyBRL,
  getWhatsAppConfig,
} from "./collections.ts";

export interface EmailProviderConfig {
  provider: "preview_only" | "resend" | "brevo" | "webhook";
  fromName: string;
  fromEmail: string;
  replyTo: string;
  resendApiKey: string;
  brevoApiKey: string;
  webhookUrl: string;
  webhookSecret: string;
  cooldownDays: number;
  autoEnabled: boolean;
}

export interface BrandingSnap {
  tradeName: string;
  legalName: string;
  cnpj: string;
  tagline: string;
  brandInitials: string;
  officialAddress: string;
  officialPhone: string;
  logoDataUrl: string;
  logoDarkDataUrl: string;
  primaryColor: string;
  accentColor: string;
}

export interface CrmVariables {
  nome: string;
  primeiro_nome: string;
  oferta: string;
  score: string;
  classificacao: string;
  empresa: string;
  link: string;
  dias_inativo: string;
}

export function renderCrmText(template: string, vars: CrmVariables): string {
  return String(template || "")
    .replaceAll("{nome}", vars.nome)
    .replaceAll("{primeiro_nome}", vars.primeiro_nome)
    .replaceAll("{oferta}", vars.oferta)
    .replaceAll("{score}", vars.score)
    .replaceAll("{classificacao}", vars.classificacao)
    .replaceAll("{empresa}", vars.empresa)
    .replaceAll("{link}", vars.link)
    .replaceAll("{dias_inativo}", vars.dias_inativo);
}

function escapeHtml(input: string): string {
  return String(input || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getHeroIllustrationSvg(triggerType: string, primaryColor: string, accentColor: string): string {
  if (triggerType === "renewal") {
    return `
      <svg width="160" height="110" viewBox="0 0 160 110" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="56" r="40" fill="${primaryColor}" fill-opacity="0.12"/>
        <rect x="52" y="28" width="56" height="56" rx="18" fill="${primaryColor}"/>
        <circle cx="96" cy="40" r="9" fill="${accentColor}"/>
        <path d="M70 57L77 64L91 49" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M26 36L35 28M128 32L136 42M24 78L36 74M126 78L138 72" stroke="#141418" stroke-width="2.5" stroke-linecap="round"/>
      </svg>`;
  }
  if (triggerType === "abandoned_approval") {
    return `
      <svg width="160" height="110" viewBox="0 0 160 110" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="56" r="40" fill="${accentColor}" fill-opacity="0.16"/>
        <rect x="54" y="26" width="52" height="58" rx="16" fill="${primaryColor}"/>
        <circle cx="80" cy="55" r="16" stroke="#FFFFFF" stroke-width="4"/>
        <path d="M80 46V56L87 60" stroke="${accentColor}" stroke-width="4" stroke-linecap="round"/>
        <path d="M26 44C32 34 40 34 44 42M116 42C122 32 130 34 136 44" stroke="#141418" stroke-width="2.5" stroke-linecap="round"/>
      </svg>`;
  }
  if (triggerType === "score_upgrade") {
    return `
      <svg width="160" height="110" viewBox="0 0 160 110" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="56" r="42" fill="${primaryColor}" fill-opacity="0.12"/>
        <rect x="48" y="30" width="64" height="52" rx="16" fill="${primaryColor}"/>
        <path d="M62 66L74 54L82 60L98 44" stroke="${accentColor}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M89 44H98V53" stroke="${accentColor}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="34" cy="34" r="4" fill="${accentColor}"/>
        <circle cx="128" cy="72" r="5" fill="${primaryColor}"/>
      </svg>`;
  }
  if (triggerType === "vip_recall") {
    return `
      <svg width="160" height="110" viewBox="0 0 160 110" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="56" r="40" fill="${accentColor}" fill-opacity="0.16"/>
        <rect x="52" y="28" width="56" height="56" rx="18" fill="${primaryColor}"/>
        <path d="M83 37L67 59H79L77 75L93 53H81L83 37Z" fill="${accentColor}"/>
        <path d="M28 54H38M122 54H132M34 32L42 38M126 32L118 38" stroke="#141418" stroke-width="2.5" stroke-linecap="round"/>
      </svg>`;
  }
  // Default: Facio-style friendly mascot alert for inactivity
  return `
    <svg width="168" height="112" viewBox="0 0 168 112" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M30 34L44 26L38 44L50 38" stroke="#141418" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M120 26C128 20 138 28 130 36C142 38 140 52 126 50" stroke="#141418" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M22 72C28 62 42 64 38 76C34 86 20 82 26 70" stroke="#141418" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M122 74C132 66 144 68 148 76" stroke="#141418" stroke-width="2.4" stroke-linecap="round"/>
      <rect x="56" y="28" width="56" height="54" rx="16" fill="${primaryColor}" fill-opacity="0.82"/>
      <rect x="64" y="60" width="9" height="9" rx="2" fill="${accentColor}"/>
      <rect x="74" y="42" width="4" height="10" rx="2" fill="#141418"/>
      <rect x="88" y="42" width="4" height="10" rx="2" fill="#141418"/>
      <ellipse cx="83" cy="62" rx="6" ry="4" stroke="#141418" stroke-width="2.6"/>
      <path d="M72 82V94M96 82V94" stroke="#141418" stroke-width="3" stroke-linecap="round"/>
      <path d="M112 52L126 42" stroke="#141418" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
}

/**
 * Generates a responsive, Facio-inspired White-Label HTML email
 * dynamically styled with the tenant's primaryColor, accentColor, logo and legal identity.
 */
export function buildWhiteLabelEmailHtml(params: {
  branding: BrandingSnap;
  triggerType: string;
  headline: string;
  bodyText: string;
  offerAmount: number;
  ctaLabel: string;
  ctaUrl: string;
  psychologicalBadge?: string;
}): string {
  const { branding, triggerType, headline, bodyText, offerAmount, ctaLabel, ctaUrl } = params;
  const primary = branding.primaryColor || "#820AD1";
  const accent = branding.accentColor || "#00B67A";
  const logo = branding.logoDarkDataUrl || branding.logoDataUrl || "";
  const formattedOffer = formatCurrencyBRL(offerAmount);
  const illustration = getHeroIllustrationSvg(triggerType, primary, accent);
  const safeBody = escapeHtml(bodyText).replaceAll("\n", "<br/>");
  const companyFooter = [
    branding.legalName || branding.tradeName,
    branding.cnpj ? `CNPJ ${branding.cnpj}` : "",
    branding.officialAddress || "",
  ]
    .filter(Boolean)
    .join(" • ");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(headline)} — ${escapeHtml(branding.tradeName)}</title>
</head>
<body style="margin:0;padding:0;background-color:${primary};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:${primary};padding:28px 14px 40px;">
    <tr>
      <td align="center">
        <!-- Header Brand -->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;margin-bottom:20px;">
          <tr>
            <td align="center" style="padding:4px 0;">
              ${
                logo
                  ? `<img src="${logo}" alt="${escapeHtml(branding.tradeName)}" style="max-height:42px;max-width:180px;object-fit:contain;border-radius:10px;background:#ffffff;padding:6px 12px;" />`
                  : `<span style="display:inline-block;color:#ffffff;font-size:24px;font-weight:800;letter-spacing:-0.03em;">${escapeHtml(
                      branding.tradeName
                    )}<span style="display:inline-block;width:8px;height:8px;border-radius:3px;background:${accent};margin-left:5px;vertical-align:top;"></span></span>`
              }
            </td>
          </tr>
        </table>

        <!-- Main White Card (Facio-inspired clean focal card) -->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#ffffff;border-radius:18px;box-shadow:0 16px 40px rgba(0,0,0,0.16);overflow:hidden;">
          <tr>
            <td align="center" style="padding:36px 32px 38px;">
              <div style="margin-bottom:14px;">${illustration}</div>

              <h1 style="margin:0 0 14px;font-size:26px;line-height:1.2;font-weight:800;color:#141418;letter-spacing:-0.03em;">
                ${escapeHtml(headline)}
              </h1>

              <p style="margin:0 0 26px;font-size:15px;line-height:1.65;color:#4a4a5a;max-width:440px;">
                ${safeBody}
              </p>

              <!-- Offer Box -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:300px;border:1.5px solid #e6e7ee;border-radius:14px;background:#fafafd;margin:0 auto 28px;">
                <tr>
                  <td align="center" style="padding:20px 18px;">
                    <div style="font-size:13px;font-weight:700;color:#5a5a6d;margin-bottom:6px;">
                      Oferta disponível
                    </div>
                    <div style="font-size:30px;font-weight:800;color:#141418;letter-spacing:-0.03em;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">
                      ${escapeHtml(formattedOffer)}
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Primary Mint/Accent CTA Button -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto;">
                <tr>
                  <td align="center" bgcolor="${accent}" style="border-radius:12px;">
                    <a href="${escapeHtml(ctaUrl)}" target="_blank" style="display:inline-block;padding:15px 40px;font-size:15.5px;font-weight:800;color:#0b2b1e;text-decoration:none;border-radius:12px;">
                      ${escapeHtml(ctaLabel || "Conferir minha oferta")}
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:26px 0 0;font-size:11.5px;line-height:1.5;color:#8c8c9e;">
                Condição sujeita à confirmação cadastral no momento da contratação.
              </p>
            </td>
          </tr>
        </table>

        <!-- Footer -->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;margin-top:18px;">
          <tr>
            <td align="center" style="color:rgba(255,255,255,0.82);font-size:11.5px;line-height:1.55;">
              <div>${escapeHtml(companyFooter)}</div>
              <div style="margin-top:4px;opacity:0.78;">
                &copy; ${new Date().getFullYear()} ${escapeHtml(branding.tradeName)} — Todos os direitos reservados • Desenvolvido por: Weder F. da Silva
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Transactional White-Label Email: "Eba! Seu depósito foi realizado 💰"
 * Inspired by Facio's high-trust disbursement confirmation email with early-payment incentive & referral CTA.
 */
export function buildDisbursementEmailHtml(params: {
  branding: BrandingSnap;
  clientName: string;
  contractCode: string;
  principalAmount: number;
  firstDueAmount: number;
  disbursedDateLabel: string;
  firstDueDateLabel: string;
  destinationBankLabel: string;
  paymentMethodLabel: string;
  authCode: string;
  portalUrl: string;
  referralUrl?: string;
  referralBonusAmount?: number;
}): string {
  const {
    branding,
    clientName,
    contractCode,
    principalAmount,
    firstDueAmount,
    disbursedDateLabel,
    firstDueDateLabel,
    destinationBankLabel,
    paymentMethodLabel,
    authCode,
    portalUrl,
    referralUrl,
    referralBonusAmount = 30,
  } = params;
  const primary = branding.primaryColor || "#2443C4";
  const accent = branding.accentColor || "#00B67A";
  const firstName = escapeHtml(String(clientName || "Cliente").split(" ")[0]);
  const logo = branding.logoDarkDataUrl || branding.logoDataUrl || "";
  const companyFooter = [
    branding.legalName || branding.tradeName,
    branding.cnpj ? `CNPJ ${branding.cnpj}` : "",
    branding.officialAddress || "",
    branding.officialPhone ? `WhatsApp ${branding.officialPhone}` : "",
  ]
    .filter(Boolean)
    .join(" • ");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Eba! Seu depósito foi realizado — ${escapeHtml(branding.tradeName)}</title>
</head>
<body style="margin:0;padding:0;background-color:${primary};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#141418;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:${primary};padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 16px 40px rgba(0,0,0,0.18);">
          <tr>
            <td style="padding:30px 28px 10px;text-align:center;">
              ${
                logo
                  ? `<img src="${logo}" alt="${escapeHtml(branding.tradeName)}" style="max-height:36px;max-width:170px;margin-bottom:14px;display:inline-block;" />`
                  : `<div style="font-size:15px;font-weight:800;color:${primary};margin-bottom:12px;letter-spacing:-0.02em;">${escapeHtml(branding.tradeName)}</div>`
              }
              <h1 style="margin:0 0 12px;font-size:23px;line-height:1.25;font-weight:800;color:#141418;letter-spacing:-0.02em;">
                Eba! Seu depósito foi realizado 💰
              </h1>
              <div style="margin:10px auto 14px;">
                <svg width="110" height="72" viewBox="0 0 110 72" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect x="35" y="14" width="40" height="40" rx="14" fill="${primary}" fill-opacity="0.24" stroke="#141418" stroke-width="2.2"/>
                  <circle cx="48" cy="30" r="2.6" fill="#141418"/>
                  <circle cx="62" cy="30" r="2.6" fill="#141418"/>
                  <path d="M50 40C52.5 43.5 57.5 43.5 60 40" stroke="#141418" stroke-width="2.2" stroke-linecap="round"/>
                  <rect x="14" y="12" width="16" height="10" rx="3" transform="rotate(-18 14 12)" fill="${accent}" stroke="#141418" stroke-width="1.8"/>
                  <rect x="80" y="10" width="16" height="10" rx="3" transform="rotate(18 80 10)" fill="${accent}" stroke="#141418" stroke-width="1.8"/>
                  <path d="M35 34L22 24M75 34L88 24M46 54V63M64 54V63" stroke="#141418" stroke-width="2.2" stroke-linecap="round"/>
                </svg>
              </div>
              <p style="margin:0 0 10px;font-size:14px;line-height:1.55;color:#27272a;">
                Olá, <strong>${firstName}</strong>! Seu crédito foi depositado e irá aparecer na sua conta <strong>${escapeHtml(destinationBankLabel)}</strong> em até <strong>2 horas</strong>.
              </p>
              <p style="margin:0 0 8px;font-size:13.5px;line-height:1.55;color:#27272a;font-weight:700;">
                O Contrato do Crédito, o Termo de Autorização e o Comprovante do Depósito já estão disponíveis no seu Portal Exclusivo.
              </p>
              <p style="margin:0 0 18px;font-size:12.5px;line-height:1.5;color:#52525b;">
                Para acessar e baixar os 3 arquivos PDF com segurança, entre com seu <strong>CPF e código PIN</strong> no botão abaixo.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:0 28px 20px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e4e4e7;border-radius:14px;overflow:hidden;">
                <tr>
                  <td style="padding:14px 18px;border-bottom:1px solid #f1f5f9;">
                    <div style="font-size:12px;color:#71717a;">Crédito disponibilizado em:</div>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:4px;">
                      <tr>
                        <td style="font-size:14px;font-weight:700;color:#141418;">${escapeHtml(disbursedDateLabel)}</td>
                        <td align="right" style="font-size:15px;font-weight:800;color:${accent};">${formatCurrencyBRL(principalAmount)}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding:14px 18px;">
                    <div style="font-size:12px;color:#71717a;">1ª cobrança / vencimento em:</div>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:4px;">
                      <tr>
                        <td style="font-size:14px;font-weight:700;color:#141418;">${escapeHtml(firstDueDateLabel)}</td>
                        <td align="right" style="font-size:15px;font-weight:800;color:#141418;">${formatCurrencyBRL(firstDueAmount)}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding:0 18px 16px;">
                    <div style="background:#e6f9f2;border:1px solid #b8eed9;border-radius:10px;padding:12px 14px;font-size:12.5px;line-height:1.5;color:#0f5132;">
                      <strong>💡 Dica:</strong> Se você pagar seu crédito antes do vencimento, tem desconto proporcional nos encargos. <strong>Pagou antes? Pagou menos juros!</strong>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td style="padding:12px 18px;border-top:1px solid #f1f5f9;">
                    <div style="font-size:12px;color:#71717a;">Método de pagamento:</div>
                    <div style="font-size:13.5px;font-weight:700;color:${primary};margin-top:2px;">${escapeHtml(paymentMethodLabel)}</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding:12px 18px;border-top:1px solid #f1f5f9;">
                    <div style="font-size:12px;color:#71717a;">Número do contrato / Autenticação PIX:</div>
                    <div style="font-size:13.5px;font-weight:800;color:#141418;margin-top:2px;font-family:monospace;">${escapeHtml(contractCode)}</div>
                    <div style="font-size:11px;color:#71717a;margin-top:2px;font-family:monospace;">Auth: ${escapeHtml(authCode)}</div>
                  </td>
                </tr>
              </table>

              <div style="text-align:center;margin:18px 0 6px;">
                <a href="${escapeHtml(portalUrl)}" target="_blank" rel="noreferrer" style="display:inline-block;background:${primary};color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:10px;">
                  Acessar Portal &amp; Baixar 3 Documentos PDF
                </a>
              </div>
            </td>
          </tr>

          ${
            referralUrl
              ? `<tr>
            <td style="padding:0 28px 24px;">
              <div style="background:#e8fbf4;border-radius:14px;padding:20px 18px;text-align:center;">
                <div style="font-size:18px;font-weight:800;color:#141418;line-height:1.25;">
                  Gostou de usar a ${escapeHtml(branding.tradeName)}? Indique a gente e ganhe ${formatCurrencyBRL(referralBonusAmount)}!
                </div>
                <p style="margin:8px 0 14px;font-size:13px;color:#3f3f46;line-height:1.5;">
                  Você ganha <strong>${formatCurrencyBRL(referralBonusAmount)}</strong> de bônus para cada amigo indicado que contratar uma oferta e pagar em dia 😉
                </p>
                <a href="${escapeHtml(referralUrl)}" target="_blank" rel="noreferrer" style="display:inline-block;background:${accent};color:#ffffff;text-decoration:none;font-weight:700;font-size:13.5px;padding:11px 28px;border-radius:9px;">
                  Indicar a ${escapeHtml(branding.tradeName)}
                </a>
              </div>
            </td>
          </tr>`
              : ""
          }

          <tr>
            <td style="padding:14px 28px 24px;text-align:center;font-size:11px;line-height:1.55;color:#71717a;border-top:1px solid #f1f5f9;">
              <div>${escapeHtml(companyFooter)}</div>
              <div style="margin-top:4px;">
                &copy; ${new Date().getFullYear()} ${escapeHtml(branding.tradeName)} — Todos os direitos reservados • Desenvolvido por: Weder F. da Silva
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function getEmailProviderConfig(): Promise<EmailProviderConfig> {
  const db = getDb();
  const defaults: EmailProviderConfig = {
    provider: "preview_only",
    fromName: "",
    fromEmail: "",
    replyTo: "",
    resendApiKey: getEnv("RESEND_API_KEY") || "",
    brevoApiKey: getEnv("BREVO_API_KEY") || "",
    webhookUrl: "",
    webhookSecret: "",
    cooldownDays: 15,
    autoEnabled: false,
  };
  try {
    const [row] = await db.sql<{ value: Partial<EmailProviderConfig> }>`
      SELECT value FROM app_settings WHERE key = 'email_provider'
    `;
    return {
      ...defaults,
      ...(row?.value || {}),
      resendApiKey: row?.value?.resendApiKey || defaults.resendApiKey,
      brevoApiKey: row?.value?.brevoApiKey || defaults.brevoApiKey,
      cooldownDays: Math.max(1, Math.min(90, Number(row?.value?.cooldownDays || 15))),
    };
  } catch {
    return defaults;
  }
}

export async function getBrandingSnapshot(): Promise<BrandingSnap> {
  const db = getDb();
  const fallback: BrandingSnap = {
    tradeName: "CredGestão Crédito Pessoal",
    legalName: "CredGestão Serviços Financeiros LTDA",
    cnpj: "",
    tagline: "Crédito Pessoal Digital",
    brandInitials: "CG",
    officialAddress: "",
    officialPhone: "",
    logoDataUrl: "",
    logoDarkDataUrl: "",
    primaryColor: "#820AD1",
    accentColor: "#00B67A",
  };
  try {
    const rows = await db.sql<{ key: string; value: Record<string, unknown> }>`
      SELECT key, value FROM app_settings WHERE key IN ('branding', 'general')
    `;
    const map: Record<string, Record<string, unknown>> = {};
    for (const r of rows) map[r.key] = r.value || {};
    const b = map.branding || {};
    const g = map.general || {};
    const tradeName = String(b.tradeName || g.companyName || fallback.tradeName);
    return {
      tradeName,
      legalName: String(b.legalName || tradeName),
      cnpj: String(b.cnpj || ""),
      tagline: String(b.tagline || fallback.tagline),
      brandInitials: String(b.brandInitials || "CG"),
      officialAddress: String(b.officialAddress || ""),
      officialPhone: String(b.officialPhone || g.ownerPhone || ""),
      logoDataUrl: String(b.logoDataUrl || g.logoDataUrl || ""),
      logoDarkDataUrl: String(b.logoDarkDataUrl || ""),
      primaryColor: String(b.primaryColor || fallback.primaryColor),
      accentColor: String(b.accentColor || fallback.accentColor),
    };
  } catch {
    return fallback;
  }
}

export async function dispatchCrmEmail(params: {
  config: EmailProviderConfig;
  branding: BrandingSnap;
  toEmail: string;
  toName: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ delivered: boolean; status: string; info: string }> {
  const { config, branding, toEmail, toName, subject, html, text } = params;

  if (!toEmail || !toEmail.includes("@")) {
    return { delivered: false, status: "sem_email", info: "Destinatário sem e-mail cadastrado." };
  }

  const fromName = config.fromName || branding.tradeName;
  const fromEmail = config.fromEmail || "ofertas@credgestao.com.br";

  if (config.provider === "resend" && config.resendApiKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.resendApiKey}`,
      },
      body: JSON.stringify({
        from: `${fromName} <${fromEmail}>`,
        to: [toEmail],
        reply_to: config.replyTo || undefined,
        subject,
        html,
        text,
      }),
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => "");
      return {
        delivered: false,
        status: "erro_api",
        info: `Resend HTTP ${res.status}: ${errTxt.slice(0, 140)}`,
      };
    }
    return { delivered: true, status: "enviado_resend", info: "Enviado via Resend API." };
  }

  if (config.provider === "brevo" && config.brevoApiKey) {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": config.brevoApiKey,
      },
      body: JSON.stringify({
        sender: { name: fromName, email: fromEmail },
        to: [{ email: toEmail, name: toName }],
        replyTo: config.replyTo ? { email: config.replyTo } : undefined,
        subject,
        htmlContent: html,
        textContent: text,
      }),
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => "");
      return {
        delivered: false,
        status: "erro_api",
        info: `Brevo HTTP ${res.status}: ${errTxt.slice(0, 140)}`,
      };
    }
    return { delivered: true, status: "enviado_brevo", info: "Enviado via Brevo API." };
  }

  if (config.provider === "webhook" && config.webhookUrl) {
    const res = await fetch(config.webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(config.webhookSecret ? { "X-Webhook-Secret": config.webhookSecret } : {}),
      },
      body: JSON.stringify({
        fromName,
        fromEmail,
        replyTo: config.replyTo || "",
        toEmail,
        toName,
        subject,
        html,
        text,
      }),
    });
    if (!res.ok) {
      return {
        delivered: false,
        status: "erro_api",
        info: `Webhook HTTP ${res.status}`,
      };
    }
    return { delivered: true, status: "enviado_webhook", info: "Enviado via Webhook SMTP." };
  }

  return {
    delivered: false,
    status: "preview_registrado",
    info: "Modo Preview/Manual ativo: HTML gerado e pronto para copiar ou configurar Resend/Brevo.",
  };
}

export async function dispatchCrmWhatsApp(phone: string, message: string): Promise<{
  delivered: boolean;
  status: string;
  waLink: string;
  info: string;
}> {
  const waLink = buildWhatsAppLink(phone, message);
  const waConfig = await getWhatsAppConfig();
  if (waConfig.provider === "wa_link") {
    return {
      delivered: true,
      status: "link_gerado",
      waLink,
      info: "Link direto do WhatsApp gerado.",
    };
  }
  const result = await dispatchWhatsAppMessage(waConfig, phone, message);
  const delivered = result.deliveryStatus === "enviado";
  return {
    delivered,
    status: delivered ? `enviado_${waConfig.provider}` : result.deliveryStatus || "erro_api",
    waLink: result.waUrl || waLink,
    info: delivered
      ? `Enviado via ${waConfig.provider}.`
      : result.detail || "Falha no provedor WhatsApp.",
  };
}

// Creative Copywriting Library (3 rotating high-conversion variations per trigger + optional AI)
export const CREATIVE_COPY_VARIATIONS: Record<
  string,
  Array<{
    angle: string;
    emailSubject: string;
    emailHeadline: string;
    emailBody: string;
    emailCtaLabel: string;
    whatsappTemplate: string;
  }>
> = {
  inactivity: [
    {
      angle: "Aversão à Perda (Estilo Facio)",
      emailSubject: "🚨 Alerta de inatividade: {primeiro_nome}, sua oferta de {oferta} pode expirar",
      emailHeadline: "Alerta de inatividade 🚨",
      emailBody:
        "Vimos que você ainda não usou suas ofertas na {empresa}. Não fique sujeito a ficar sem elas por falta de uso. Você tem {oferta} disponíveis — clique abaixo e confira!",
      emailCtaLabel: "Garantir minha oferta",
      whatsappTemplate:
        "🚨 *Alerta de inatividade — {empresa}*\n\nOi {primeiro_nome}! Vimos que você ainda não utilizou a oferta pré-aprovada de *{oferta}* no seu CPF.\n\nNão corra o risco de perder essa condição por falta de uso. Confira em 1 clique:\n{link}",
    },
    {
      angle: "Curiosidade + Exclusividade",
      emailSubject: "👀 {primeiro_nome}, você viu o que liberamos no seu CPF hoje?",
      emailHeadline: "Separamos algo exclusivo para você 👀",
      emailBody:
        "Faz alguns dias que você não acessa seu portal da {empresa}. Enquanto isso, seu histórico positivo manteve {oferta} pré-liberados para cair no PIX em minutos.",
      emailCtaLabel: "Abrir minha oferta",
      whatsappTemplate:
        "👀 *Oi {primeiro_nome}, tudo bem?*\n\nFaz um tempinho que não nos falamos aqui na *{empresa}*, mas deixamos uma condição especial de *{oferta}* separada no seu perfil.\n\nQuer dar uma olhada sem compromisso?\n{link}",
    },
    {
      angle: "Última Chamada de Revisão de Limite",
      emailSubject: "⏰ Aviso importante: revisão do seu limite de {oferta} esta semana",
      emailHeadline: "Revisão de limite programada ⏰",
      emailBody:
        "Nossa política de crédito revisa periodicamente limites não utilizados. Antes da próxima atualização, você ainda pode aproveitar os {oferta} já aprovados na {empresa}.",
      emailCtaLabel: "Usar meu limite agora",
      whatsappTemplate:
        "⏰ *Aviso rápido da {empresa}, {primeiro_nome}:*\n\nEsta semana revisamos limites inativos. Como seu histórico é ótimo, você ainda tem *{oferta}* ativos para usar via PIX se precisar.\n\nAcesse seu portal:\n{link}",
    },
  ],
  renewal: [
    {
      angle: "Reconhecimento VIP (Bom Pagador)",
      emailSubject: "🏆 {primeiro_nome}, sua pontualidade liberou {oferta} extras na hora!",
      emailHeadline: "Você desbloqueou uma condição VIP 🏆",
      emailBody:
        "Clientes pontuais como você são prioridade na {empresa}. Como você já quitou a maior parte do seu contrato em dia, liberamos {oferta} de margem pré-aprovada para renovação imediata via PIX.",
      emailCtaLabel: "Simular minha renovação",
      whatsappTemplate:
        "🏆 *Parabéns pela pontualidade, {primeiro_nome}!*\n\nSeu histórico exemplar na *{empresa}* liberou *{oferta}* de margem VIP para renovação rápida via PIX, sem preencher ficha novamente.\n\nSimule aqui:\n{link}",
    },
    {
      angle: "Privilégio de Fila Zero",
      emailSubject: "✨ Sem análise do zero: {oferta} prontos para você renovar",
      emailHeadline: "Renovação com fila zero ✨",
      emailBody:
        "Você já provou sua credibilidade com a {empresa}. Por isso, não precisa passar por toda a análise novamente: {oferta} já estão prontos para liberação prioritária no seu portal.",
      emailCtaLabel: "Quero renovar agora",
      whatsappTemplate:
        "✨ *Oi {primeiro_nome}!* Como você vem pagando tudo em dia na *{empresa}*, ganhou *fila zero* na renovação: até *{oferta}* disponíveis com liberação expressa no PIX.\n\nConfira no seu link:\n{link}",
    },
  ],
  abandoned_approval: [
    {
      angle: "Escassez de Reserva no CPF",
      emailSubject: "⏳ {primeiro_nome}, sua reserva de {oferta} vence em breve",
      emailHeadline: "Seu limite reservado está esperando ⏳",
      emailBody:
        "Sua análise na {empresa} foi aprovada e deixamos {oferta} reservados no seu CPF, mas ainda não recebemos sua confirmação final. Clique abaixo antes que a reserva volte para a fila geral.",
      emailCtaLabel: "Confirmar minha reserva",
      whatsappTemplate:
        "⏳ *{primeiro_nome}, sua reserva de {oferta} na {empresa} vence em breve!*\n\nSua análise já foi aprovada — falta só a sua confirmação para enviarmos o contrato digital e liberar no PIX.\n\nToque aqui para concluir:\n{link}",
    },
    {
      angle: "Empatia + Facilidade",
      emailSubject: "🤝 Ficou alguma dúvida sobre sua aprovação de {oferta}?",
      emailHeadline: "Sua aprovação continua de pé 🤝",
      emailBody:
        "Notamos que você recebeu aprovação de {oferta} na {empresa}, mas ainda não concluiu. Se quiser ajustar prazo ou valor das parcelas, estamos prontos para personalizar para caber no seu bolso.",
      emailCtaLabel: "Ajustar e finalizar",
      whatsappTemplate:
        "🤝 *Oi {primeiro_nome}!* Vi que sua proposta de *{oferta}* na *{empresa}* foi aprovada mas ainda não fechamos.\n\nFicou alguma dúvida no valor da parcela? Podemos ajustar o prazo para ficar confortável pra você!\n{link}",
    },
  ],
  score_upgrade: [
    {
      angle: "Status + Score Destaque",
      emailSubject: "🚀 {primeiro_nome}, seu Score {score} liberou um novo patamar de {oferta}",
      emailHeadline: "Seu perfil subiu de nível 🚀",
      emailBody:
        "Com Score interno de {score}/1.000 ({classificacao}), você entrou para a faixa preferencial da {empresa}. Seu limite de {oferta} já está pré-liberado com atendimento prioritário.",
      emailCtaLabel: "Ver meu novo limite",
      whatsappTemplate:
        "🚀 *Notícia excelente, {primeiro_nome}!*\n\nSeu Score interno na *{empresa}* alcançou *{score}/1.000 ({classificacao})* e destravou até *{oferta}* em condições preferenciais.\n\nVeja no seu portal:\n{link}",
    },
  ],
  vip_recall: [
    {
      angle: "Conveniência Instantânea no PIX",
      emailSubject: "⚡ {primeiro_nome}, deixamos uma condição especial separada no seu CPF",
      emailHeadline: "Oferta especial separada para você ⚡",
      emailBody:
        "Precisando reforçar o caixa ou tirar um projeto do papel? Como cliente verificado na {empresa}, você tem até {oferta} pré-disponíveis para cair no seu PIX hoje mesmo.",
      emailCtaLabel: "Ver condição no PIX",
      whatsappTemplate:
        "⚡ *Oi {primeiro_nome}!* Passando com uma condição relâmpago da *{empresa}*: como seu cadastro já está aprovado, deixamos *{oferta}* pré-disponíveis para cair no PIX hoje.\n\nConfira aqui:\n{link}",
    },
  ],
};

export async function generateAiCreativeCopy(params: {
  triggerType: string;
  psychologicalTrigger: string;
  companyName: string;
}): Promise<{
  source: "gemini" | "openai" | "library";
  angle: string;
  emailSubject: string;
  emailHeadline: string;
  emailBody: string;
  emailCtaLabel: string;
  whatsappTemplate: string;
}> {
  const db = getDb();
  let geminiKey = getEnv("GEMINI_API_KEY") || "";
  let openaiKey = getEnv("OPENAI_API_KEY") || "";
  try {
    const [row] = await db.sql<{ value: { geminiApiKey?: string; openaiApiKey?: string } }>`
      SELECT value FROM app_settings WHERE key = 'credit_analysis'
    `;
    geminiKey = row?.value?.geminiApiKey || geminiKey;
    openaiKey = row?.value?.openaiApiKey || openaiKey;
  } catch {
    // ignore
  }

  const prompt = `Você é um copywriter especialista em fintechs brasileiras de crédito pessoal (estilo Nubank e Facio).
Crie UMA campanha criativa de reativação/oferta usando o gatilho psicológico "${params.psychologicalTrigger}" para o cenário "${params.triggerType}" da empresa "${params.companyName}".
Use obrigatoriamente os placeholders exatos: {primeiro_nome}, {oferta}, {empresa}, {link} (e opcionalmente {score}, {classificacao}).
Regras: português do Brasil natural, persuasivo, ético, curto, sem spam excessivo, alta taxa de clique.
Responda APENAS um JSON válido com as chaves exatas:
{"angle":"...","emailSubject":"...","emailHeadline":"...","emailBody":"...","emailCtaLabel":"...","whatsappTemplate":"..."}`;

  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          geminiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.9 },
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const parsed = JSON.parse(raw);
        if (parsed.emailSubject && parsed.whatsappTemplate) {
          return {
            source: "gemini",
            angle: String(parsed.angle || "Copy IA Gemini"),
            emailSubject: String(parsed.emailSubject),
            emailHeadline: String(parsed.emailHeadline || "Oferta disponível"),
            emailBody: String(parsed.emailBody || ""),
            emailCtaLabel: String(parsed.emailCtaLabel || "Ver minha oferta"),
            whatsappTemplate: String(parsed.whatsappTemplate),
          };
        }
      }
    } catch {
      // fall through
    }
  }

  if (openaiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.9,
          response_format: { type: "json_object" },
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const raw = data?.choices?.[0]?.message?.content || "";
        const parsed = JSON.parse(raw);
        if (parsed.emailSubject && parsed.whatsappTemplate) {
          return {
            source: "openai",
            angle: String(parsed.angle || "Copy IA OpenAI"),
            emailSubject: String(parsed.emailSubject),
            emailHeadline: String(parsed.emailHeadline || "Oferta disponível"),
            emailBody: String(parsed.emailBody || ""),
            emailCtaLabel: String(parsed.emailCtaLabel || "Ver minha oferta"),
            whatsappTemplate: String(parsed.whatsappTemplate),
          };
        }
      }
    } catch {
      // fall through
    }
  }

  // High-conversion curated library fallback (rotates randomly among tested psychological copies)
  const pool =
    CREATIVE_COPY_VARIATIONS[params.triggerType] || CREATIVE_COPY_VARIATIONS.inactivity;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  return {
    source: "library",
    ...pick,
  };
}

export function roundOfferAmount(val: number): number {
  const n = Math.max(0, toNum(val));
  if (n < 300) return Math.round(n / 50) * 50;
  return Math.round(n / 100) * 100;
}
