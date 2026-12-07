import { getDb, toNum } from "./db.ts";

export function formatCurrencyBRL(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatDateBR(isoDate: string): string {
  if (!isoDate) return "";
  const clean = String(isoDate).slice(0, 10);
  const [y, m, d] = clean.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function normalizePhoneBR(phone: string): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const cleanPhone = normalizePhoneBR(phone);
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export interface TemplateVariables {
  nome: string;
  valor: string;
  vencimento: string;
  dias_atraso: string;
  contrato: string;
  parcela: string;
  link_cliente: string;
  pin: string;
}

export function renderCollectionTemplate(template: string, vars: TemplateVariables): string {
  return template
    .replaceAll("{nome}", vars.nome)
    .replaceAll("{valor}", vars.valor)
    .replaceAll("{vencimento}", vars.vencimento)
    .replaceAll("{dias_atraso}", vars.dias_atraso)
    .replaceAll("{contrato}", vars.contrato)
    .replaceAll("{parcela}", vars.parcela)
    .replaceAll("{link_cliente}", vars.link_cliente)
    .replaceAll("{pin}", vars.pin);
}

export interface WhatsAppConfig {
  provider: "wa_link" | "evolution" | "zapi" | "meta";
  autoEnabled?: boolean;
  enforceBusinessHours?: boolean;
  startHourBrt?: number;
  endHourBrt?: number;
  allowWeekends?: boolean;
  notifyAdminOnNewPreAnalysis?: boolean;
  evolutionUrl?: string;
  evolutionInstance?: string;
  evolutionApiKey?: string;
  zapiInstance?: string;
  zapiToken?: string;
  zapiClientToken?: string;
  metaPhoneNumberId?: string;
  metaAccessToken?: string;
}

export function checkBusinessHoursBrt(config: WhatsAppConfig): {
  allowed: boolean;
  currentHourBrt: number;
  isWeekend: boolean;
  reason?: string;
} {
  const startH = Number.isFinite(Number(config.startHourBrt)) ? Number(config.startHourBrt) : 8;
  const endH = Number.isFinite(Number(config.endHourBrt)) ? Number(config.endHourBrt) : 18;
  const enforce = config.enforceBusinessHours !== undefined ? Boolean(config.enforceBusinessHours) : true;
  const allowWeekends = Boolean(config.allowWeekends);

  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    hour: "numeric",
    hour12: false,
    weekday: "short",
  }).formatToParts(now);

  const hourPart = Number(parts.find((p) => p.type === "hour")?.value ?? 12);
  const weekdayPart = String(parts.find((p) => p.type === "weekday")?.value ?? "Mon");
  const isWeekend = weekdayPart === "Sat" || weekdayPart === "Sun";

  if (!enforce) {
    return { allowed: true, currentHourBrt: hourPart, isWeekend };
  }
  if (isWeekend && !allowWeekends) {
    return {
      allowed: false,
      currentHourBrt: hourPart,
      isWeekend,
      reason: `Envios automáticos bloqueados nos fins de semana pela trava de horário comercial (CDC).`,
    };
  }
  if (hourPart < startH || hourPart >= endH) {
    return {
      allowed: false,
      currentHourBrt: hourPart,
      isWeekend,
      reason: `Fora da janela permitida de cobrança (${String(startH).padStart(2, "0")}h às ${String(endH).padStart(2, "0")}h BRT — agora são ${String(hourPart).padStart(2, "0")}h BRT).`,
    };
  }

  return { allowed: true, currentHourBrt: hourPart, isWeekend };
}

export async function notifyAdminNewPreAnalysis(
  siteOrigin: string,
  info: {
    protocolCode: string;
    fullName: string;
    phone: string;
    requestedAmount: number;
    preliminaryScore: number;
    verdict: string;
  }
) {
  try {
    const db = getDb();
    const waConfig = await getWhatsAppConfig();
    if (waConfig.notifyAdminOnNewPreAnalysis === false) return;
    if (waConfig.provider === "wa_link") return; // Only auto-push when an API provider is configured

    const [genRow] = await db.sql<{ value: { ownerPhone?: string; companyName?: string } }>`
      SELECT value FROM app_settings WHERE key = 'general'
    `;
    const ownerPhone = String(genRow?.value?.ownerPhone || "").trim();
    if (!ownerPhone) return;

    const verdictLabel =
      info.verdict === "favoravel"
        ? "Perfil Favorável"
        : info.verdict === "alto_risco"
        ? "Alto Risco"
        : "Exige Atenção";

    const msg =
      `🔔 *Nova Pré-Análise Recebida*\n` +
      `Protocolo: ${info.protocolCode}\n` +
      `Interessado: ${info.fullName} (${info.phone})\n` +
      `Valor pedido: ${formatCurrencyBRL(info.requestedAmount)}\n` +
      `Nota preliminar: ${info.preliminaryScore}/1.000 (${verdictLabel})\n\n` +
      `Abrir no painel: ${siteOrigin}/admin/pre-analises`;

    await dispatchWhatsAppMessage(waConfig, ownerPhone, msg);
  } catch (err) {
    console.warn("notifyAdminNewPreAnalysis skipped:", err);
  }
}

export async function dispatchWhatsAppMessage(
  config: WhatsAppConfig,
  phone: string,
  message: string
): Promise<{ channel: string; deliveryStatus: string; waUrl: string; detail?: string }> {
  const normalizedPhone = normalizePhoneBR(phone);
  const waUrl = buildWhatsAppLink(normalizedPhone, message);

  if (config.provider === "evolution" && config.evolutionUrl && config.evolutionInstance && config.evolutionApiKey) {
    try {
      const base = config.evolutionUrl.replace(/\/$/, "");
      const res = await fetch(`${base}/message/sendText/${config.evolutionInstance}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          apikey: config.evolutionApiKey,
        },
        body: JSON.stringify({
          number: normalizedPhone,
          text: message,
        }),
      });
      if (res.ok) {
        return { channel: "evolution_api", deliveryStatus: "enviado_api", waUrl };
      }
      return {
        channel: "evolution_api",
        deliveryStatus: "erro_api",
        waUrl,
        detail: `HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        channel: "evolution_api",
        deliveryStatus: "erro_api",
        waUrl,
        detail: String(err),
      };
    }
  }

  if (config.provider === "zapi" && config.zapiInstance && config.zapiToken) {
    try {
      const headers: Record<string, string> = { "content-type": "application/json" };
      if (config.zapiClientToken) headers["Client-Token"] = config.zapiClientToken;
      const res = await fetch(
        `https://api.z-api.io/instances/${config.zapiInstance}/token/${config.zapiToken}/send-text`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            phone: normalizedPhone,
            message,
          }),
        }
      );
      if (res.ok) {
        return { channel: "zapi", deliveryStatus: "enviado_api", waUrl };
      }
      return { channel: "zapi", deliveryStatus: "erro_api", waUrl, detail: `HTTP ${res.status}` };
    } catch (err) {
      return { channel: "zapi", deliveryStatus: "erro_api", waUrl, detail: String(err) };
    }
  }

  if (config.provider === "meta" && config.metaPhoneNumberId && config.metaAccessToken) {
    try {
      const res = await fetch(
        `https://graph.facebook.com/v20.0/${config.metaPhoneNumberId}/messages`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            Authorization: `Bearer ${config.metaAccessToken}`,
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: normalizedPhone,
            type: "text",
            text: { body: message },
          }),
        }
      );
      if (res.ok) {
        return { channel: "meta_cloud_api", deliveryStatus: "enviado_api", waUrl };
      }
      return { channel: "meta_cloud_api", deliveryStatus: "erro_api", waUrl, detail: `HTTP ${res.status}` };
    } catch (err) {
      return { channel: "meta_cloud_api", deliveryStatus: "erro_api", waUrl, detail: String(err) };
    }
  }

  return {
    channel: "whatsapp_link",
    deliveryStatus: "registrado_envio",
    waUrl,
  };
}

export async function getWhatsAppConfig(): Promise<WhatsAppConfig> {
  const db = getDb();
  const [row] = await db.sql<{ value: WhatsAppConfig }>`
    SELECT value FROM app_settings WHERE key = 'whatsapp'
  `;
  return row?.value || { provider: "wa_link", autoEnabled: true };
}

export async function syncOverdueStatuses() {
  const db = getDb();
  // Mark past-due unpaid installments as atrasado
  await db.sql`
    UPDATE installments
    SET status = 'atrasado'
    WHERE status IN ('pendente', 'parcial')
      AND due_date < CURRENT_DATE
  `;
  // Mark contracts with overdue installments as inadimplente
  await db.sql`
    UPDATE contracts c
    SET status = 'inadimplente', updated_at = NOW()
    WHERE c.status = 'ativo'
      AND EXISTS (
        SELECT 1 FROM installments i
        WHERE i.contract_id = c.id AND i.status = 'atrasado'
      )
  `;
  // Restore contracts to ativo if no overdue installments remain and unpaid still exist
  await db.sql`
    UPDATE contracts c
    SET status = 'ativo', updated_at = NOW()
    WHERE c.status = 'inadimplente'
      AND NOT EXISTS (
        SELECT 1 FROM installments i
        WHERE i.contract_id = c.id AND i.status = 'atrasado'
      )
      AND EXISTS (
        SELECT 1 FROM installments i
        WHERE i.contract_id = c.id AND i.status != 'pago'
      )
  `;
}

export interface CollectionQueueItem {
  installmentId: number;
  contractId: number;
  contractCode: string;
  clientId: number;
  clientName: string;
  clientPhone: string;
  installmentNumber: number;
  dueDate: string;
  remainingAmount: number;
  daysOverdue: number;
  ruleId: number;
  stageKey: string;
  stageName: string;
  tone: string;
  messagePreview: string;
  waUrl: string;
  alreadySentToday: boolean;
}

export async function buildCollectionQueue(siteOrigin: string): Promise<CollectionQueueItem[]> {
  const db = getDb();
  await syncOverdueStatuses();

  const rules = await db.sql<Record<string, unknown>>`
    SELECT * FROM collection_rules WHERE active = TRUE ORDER BY sort_order ASC
  `;

  const openInstallments = await db.sql<Record<string, unknown>>`
    SELECT
      i.id AS installment_id,
      i.contract_id,
      i.client_id,
      i.installment_number,
      i.due_date::text AS due_date,
      i.total_amount,
      i.paid_amount,
      (CURRENT_DATE - i.due_date) AS days_overdue,
      c.contract_code,
      cl.full_name AS client_name,
      cl.phone AS client_phone,
      cl.access_token,
      cl.access_pin
    FROM installments i
    JOIN contracts c ON c.id = i.contract_id
    JOIN clients cl ON cl.id = i.client_id
    WHERE i.status != 'pago'
      AND c.status IN ('ativo', 'inadimplente')
    ORDER BY i.due_date ASC
  `;

  const sentTodayRows = await db.sql<{ installment_id: number; rule_id: number }>`
    SELECT installment_id, rule_id
    FROM collection_logs
    WHERE sent_at::date = CURRENT_DATE
  `;
  const sentTodaySet = new Set(sentTodayRows.map((r) => `${r.installment_id}:${r.rule_id}`));

  const queue: CollectionQueueItem[] = [];

  for (const row of openInstallments) {
    const days = Number(row.days_overdue);
    const matchingRule = rules.find((rule) => {
      const minD = Number(rule.min_days_overdue);
      const maxD = rule.max_days_overdue !== null && rule.max_days_overdue !== undefined ? Number(rule.max_days_overdue) : 99999;
      return days >= minD && days <= maxD;
    });
    if (!matchingRule) continue;

    const remaining = Math.max(0, toNum(row.total_amount) - toNum(row.paid_amount));
    if (remaining <= 0.01) continue;

    const clientLink = `${siteOrigin}/cliente/${row.access_token}`;
    const messagePreview = renderCollectionTemplate(String(matchingRule.message_template), {
      nome: String(row.client_name),
      valor: formatCurrencyBRL(remaining),
      vencimento: formatDateBR(String(row.due_date)),
      dias_atraso: String(Math.max(0, days)),
      contrato: String(row.contract_code),
      parcela: String(row.installment_number),
      link_cliente: clientLink,
      pin: String(row.access_pin),
    });

    queue.push({
      installmentId: Number(row.installment_id),
      contractId: Number(row.contract_id),
      contractCode: String(row.contract_code),
      clientId: Number(row.client_id),
      clientName: String(row.client_name),
      clientPhone: String(row.client_phone),
      installmentNumber: Number(row.installment_number),
      dueDate: String(row.due_date),
      remainingAmount: remaining,
      daysOverdue: days,
      ruleId: Number(matchingRule.id),
      stageKey: String(matchingRule.stage_key),
      stageName: String(matchingRule.name),
      tone: String(matchingRule.tone),
      messagePreview,
      waUrl: buildWhatsAppLink(String(row.client_phone), messagePreview),
      alreadySentToday: sentTodaySet.has(`${row.installment_id}:${matchingRule.id}`),
    });
  }

  return queue;
}

export async function runCollectionCycle(
  siteOrigin: string,
  options?: {
    onlyInstallmentId?: number;
    force?: boolean;
    customMessage?: string;
    ignoreScheduleWindow?: boolean;
  }
) {
  const db = getDb();
  const waConfig = await getWhatsAppConfig();

  // Enforce business hours (CDC) on batch/scheduled runs unless bypassed
  if (!options?.onlyInstallmentId && !options?.ignoreScheduleWindow) {
    const windowCheck = checkBusinessHoursBrt(waConfig);
    if (!windowCheck.allowed) {
      return {
        processed: 0,
        totalInQueue: 0,
        provider: waConfig.provider,
        skippedBySchedule: true,
        scheduleMessage: windowCheck.reason,
        results: [],
      };
    }
  }

  const queue = await buildCollectionQueue(siteOrigin);

  const targets = queue.filter((item) => {
    if (options?.onlyInstallmentId && item.installmentId !== options.onlyInstallmentId) {
      return false;
    }
    if (!options?.force && item.alreadySentToday) {
      return false;
    }
    return true;
  });

  const results: Array<Record<string, unknown>> = [];

  for (const item of targets) {
    const msg = options?.customMessage || item.messagePreview;
    const dispatch = await dispatchWhatsAppMessage(waConfig, item.clientPhone, msg);

    const [log] = await db.sql<Record<string, unknown>>`
      INSERT INTO collection_logs (
        client_id, contract_id, installment_id, rule_id,
        stage_name, tone, message_sent, channel, delivery_status, pending_status
      ) VALUES (
        ${item.clientId}, ${item.contractId}, ${item.installmentId}, ${item.ruleId},
        ${item.stageName}, ${item.tone}, ${msg}, ${dispatch.channel}, ${dispatch.deliveryStatus}, 'em_aberto'
      )
      RETURNING *
    `;
    results.push({
      log,
      waUrl: dispatch.waUrl,
      clientName: item.clientName,
      stageName: item.stageName,
      deliveryStatus: dispatch.deliveryStatus,
    });
  }

  return {
    processed: results.length,
    totalInQueue: queue.length,
    provider: waConfig.provider,
    results,
  };
}
