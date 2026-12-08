import type { Config, Context } from "@netlify/functions";
import { errorJson, formatDbError, getDb, json, requireAdmin, toNum } from "./lib/db.ts";
import {
  checkBusinessHoursBrt,
  formatCurrencyBRL,
  getWhatsAppConfig,
} from "./lib/collections.ts";
import {
  buildWhiteLabelEmailHtml,
  CrmVariables,
  dispatchCrmEmail,
  dispatchCrmWhatsApp,
  generateAiCreativeCopy,
  getBrandingSnapshot,
  getEmailProviderConfig,
  renderCrmText,
  roundOfferAmount,
} from "./lib/crm.ts";

interface CrmCampaignRow {
  id: number;
  trigger_key: string;
  name: string;
  trigger_type: string;
  psychological_trigger: string;
  min_days_inactive: number;
  min_score: number;
  email_subject: string;
  email_headline: string;
  email_body: string;
  email_cta_label: string;
  whatsapp_template: string;
  active: boolean;
  sort_order: number;
}

interface OpportunityItem {
  id: string;
  targetType: "client" | "pre_analysis";
  targetId: number;
  name: string;
  firstName: string;
  cpf: string;
  phone: string;
  email: string;
  score: number;
  classification: string;
  offerAmount: number;
  daysInactive: number;
  triggerType: string;
  recommendedCampaignKey: string;
  reasonBadge: string;
  reasonDetail: string;
  ctaUrl: string;
  lastDispatchedAt: string | null;
  inCooldown: boolean;
}

function firstNameOf(fullName: string): string {
  return String(fullName || "").trim().split(/\s+/)[0] || "Cliente";
}

async function computeOpportunities(origin: string) {
  const db = getDb();
  const emailCfg = await getEmailProviderConfig();
  const cooldownDays = emailCfg.cooldownDays || 15;

  const campaigns = await db.sql<CrmCampaignRow>`
    SELECT * FROM crm_campaigns ORDER BY sort_order ASC, id ASC
  `;

  const byType = new Map<string, CrmCampaignRow>();
  for (const c of campaigns) {
    if (!byType.has(c.trigger_type)) byType.set(c.trigger_type, c);
  }

  // Load clients with contract & installment rollups
  const clients = await db.sql<Record<string, unknown>>`
    SELECT
      c.id,
      c.access_token,
      c.full_name,
      c.cpf,
      c.phone,
      c.email,
      c.score_auto,
      c.classification_auto,
      c.manual_classification,
      c.suggested_limit_auto,
      c.manual_credit_limit,
      c.created_at,
      COALESCE(SUM(CASE WHEN ct.status = 'ativo' THEN ct.principal_amount ELSE 0 END), 0) AS active_principal,
      COUNT(CASE WHEN ct.status = 'ativo' THEN 1 END)::int AS active_contracts,
      COUNT(CASE WHEN ct.status = 'quitado' THEN 1 END)::int AS paid_off_contracts,
      COUNT(CASE WHEN i.status <> 'pago' AND i.due_date < CURRENT_DATE THEN 1 END)::int AS overdue_installments,
      COUNT(CASE WHEN ct.status = 'ativo' AND i.id IS NOT NULL THEN 1 END)::int AS active_total_inst,
      COUNT(CASE WHEN ct.status = 'ativo' AND i.status = 'pago' THEN 1 END)::int AS active_paid_inst,
      MAX(p.payment_date) AS last_payment_date,
      MAX(ct.start_date) AS last_contract_date,
      (SELECT MAX(d.sent_at) FROM crm_dispatches d WHERE d.client_id = c.id) AS last_dispatched_at
    FROM clients c
    LEFT JOIN contracts ct ON ct.client_id = c.id
    LEFT JOIN installments i ON i.contract_id = ct.id
    LEFT JOIN payments p ON p.client_id = c.id
    GROUP BY c.id
    ORDER BY c.score_auto DESC, c.id DESC
  `;

  const preAnalyses = await db.sql<Record<string, unknown>>`
    SELECT
      pa.id,
      pa.protocol_code,
      pa.full_name,
      pa.cpf,
      pa.phone,
      pa.email,
      pa.preliminary_score,
      pa.composite_score,
      pa.suggested_limit,
      pa.requested_amount,
      pa.verdict,
      pa.status,
      pa.created_at,
      (SELECT MAX(d.sent_at) FROM crm_dispatches d WHERE d.pre_analysis_id = pa.id) AS last_dispatched_at
    FROM pre_analyses pa
    WHERE pa.converted_client_id IS NULL
      AND pa.status IN ('nova', 'em_analise', 'aprovada')
      AND pa.verdict IN ('favoravel', 'atencao')
    ORDER BY COALESCE(pa.composite_score, pa.preliminary_score) DESC, pa.created_at DESC
    LIMIT 40
  `;

  const opportunities: OpportunityItem[] = [];
  const nowMs = Date.now();

  for (const row of clients) {
    const overdue = Number(row.overdue_installments || 0);
    if (overdue > 0) continue; // Never pitch new credit to overdue clients!

    const score = Number(row.score_auto || 500);
    const classification = String(row.manual_classification || row.classification_auto || "Regular");
    if (classification === "Alto risco" || score < 500) continue;

    const totalLimit = toNum(row.manual_credit_limit ?? row.suggested_limit_auto);
    const activePrincipal = toNum(row.active_principal);
    const availableMargin = roundOfferAmount(Math.max(0, totalLimit - activePrincipal));
    const activeContracts = Number(row.active_contracts || 0);
    const paidOffContracts = Number(row.paid_off_contracts || 0);
    const activeTotalInst = Number(row.active_total_inst || 0);
    const activePaidInst = Number(row.active_paid_inst || 0);
    const paidRatio = activeTotalInst > 0 ? activePaidInst / activeTotalInst : 0;

    const refDateStr =
      (row.last_payment_date as string) ||
      (row.last_contract_date as string) ||
      (row.created_at as string);
    const refMs = refDateStr ? new Date(refDateStr).getTime() : nowMs;
    const daysInactive = Math.max(0, Math.floor((nowMs - refMs) / 86_400_000));

    const lastDispStr = row.last_dispatched_at ? String(row.last_dispatched_at) : null;
    const daysSinceDisp = lastDispStr
      ? Math.floor((nowMs - new Date(lastDispStr).getTime()) / 86_400_000)
      : 9999;
    const inCooldown = daysSinceDisp < cooldownDays;

    const portalUrl = `${origin}/cliente/${String(row.access_token || "")}`;

    // Priority 1: Inactive good payer with no active contract (Facio-style win-back!)
    if (activeContracts === 0 && totalLimit >= 300) {
      const camp = byType.get("inactivity") || campaigns[0];
      opportunities.push({
        id: `client-${row.id}`,
        targetType: "client",
        targetId: Number(row.id),
        name: String(row.full_name),
        firstName: firstNameOf(String(row.full_name)),
        cpf: String(row.cpf || ""),
        phone: String(row.phone || ""),
        email: String(row.email || ""),
        score,
        classification,
        offerAmount: roundOfferAmount(totalLimit),
        daysInactive,
        triggerType: "inactivity",
        recommendedCampaignKey: camp?.trigger_key || "inatividade_bom_pagador",
        reasonBadge: paidOffContracts > 0 ? "Bom pagador inativo" : "Limite sem uso",
        reasonDetail:
          paidOffContracts > 0
            ? `${paidOffContracts} contrato(s) quitado(s), sem atrasos e há ${daysInactive} dia(s) sem novo empréstimo.`
            : `Cadastro aprovado sem contrato ativo há ${daysInactive} dia(s).`,
        ctaUrl: portalUrl,
        lastDispatchedAt: lastDispStr,
        inCooldown,
      });
      continue;
    }

    // Priority 2: Active client who paid >= 50% on time -> Renewal VIP offer
    if (activeContracts > 0 && paidRatio >= 0.5 && totalLimit >= 500) {
      const renewalOffer = roundOfferAmount(Math.max(availableMargin, totalLimit * 0.6));
      if (renewalOffer >= 300) {
        const camp = byType.get("renewal") || campaigns[0];
        opportunities.push({
          id: `client-${row.id}`,
          targetType: "client",
          targetId: Number(row.id),
          name: String(row.full_name),
          firstName: firstNameOf(String(row.full_name)),
          cpf: String(row.cpf || ""),
          phone: String(row.phone || ""),
          email: String(row.email || ""),
          score,
          classification,
          offerAmount: renewalOffer,
          daysInactive,
          triggerType: "renewal",
          recommendedCampaignKey: camp?.trigger_key || "renovacao_70",
          reasonBadge: `Renovação (${Math.round(paidRatio * 100)}% pago)`,
          reasonDetail: `Pagou ${activePaidInst}/${activeTotalInst} parcelas em dia. Elegível para renovação ou crédito adicional.`,
          ctaUrl: portalUrl,
          lastDispatchedAt: lastDispStr,
          inCooldown,
        });
        continue;
      }
    }

    // Priority 3: High Score VIP with free available margin (e.g. Carlos Mendes!)
    if (availableMargin >= 500 && score >= 680) {
      const camp = byType.get("score_upgrade") || byType.get("vip_recall") || campaigns[0];
      opportunities.push({
        id: `client-${row.id}`,
        targetType: "client",
        targetId: Number(row.id),
        name: String(row.full_name),
        firstName: firstNameOf(String(row.full_name)),
        cpf: String(row.cpf || ""),
        phone: String(row.phone || ""),
        email: String(row.email || ""),
        score,
        classification,
        offerAmount: availableMargin,
        daysInactive,
        triggerType: score >= 750 ? "score_upgrade" : "vip_recall",
        recommendedCampaignKey: camp?.trigger_key || "aumento_limite_score",
        reasonBadge: `Margem Livre • Score ${score}`,
        reasonDetail: `Limite total ${formatCurrencyBRL(totalLimit)} com ${formatCurrencyBRL(
          availableMargin
        )} livres e 0 parcelas em atraso.`,
        ctaUrl: portalUrl,
        lastDispatchedAt: lastDispStr,
        inCooldown,
      });
    }
  }

  // Priority 4: Favorable / Approved Pre-Analyses not yet converted
  for (const pa of preAnalyses) {
    const score = Number(pa.composite_score ?? pa.preliminary_score ?? 0);
    const offerAmount = roundOfferAmount(
      Math.min(
        toNum(pa.suggested_limit || pa.requested_amount),
        Math.max(toNum(pa.suggested_limit), 500)
      )
    );
    if (offerAmount < 300 || score < 500) continue;

    const createdMs = pa.created_at ? new Date(String(pa.created_at)).getTime() : nowMs;
    const daysWaiting = Math.max(0, Math.floor((nowMs - createdMs) / 86_400_000));
    const lastDispStr = pa.last_dispatched_at ? String(pa.last_dispatched_at) : null;
    const daysSinceDisp = lastDispStr
      ? Math.floor((nowMs - new Date(lastDispStr).getTime()) / 86_400_000)
      : 9999;

    const camp = byType.get("abandoned_approval") || campaigns[0];
    opportunities.push({
      id: `pre-${pa.id}`,
      targetType: "pre_analysis",
      targetId: Number(pa.id),
      name: String(pa.full_name),
      firstName: firstNameOf(String(pa.full_name)),
      cpf: String(pa.cpf || ""),
      phone: String(pa.phone || ""),
      email: String(pa.email || ""),
      score,
      classification: pa.verdict === "favoravel" ? "Favorável" : "Atenção",
      offerAmount,
      daysInactive: daysWaiting,
      triggerType: "abandoned_approval",
      recommendedCampaignKey: camp?.trigger_key || "oferta_pre_aprovada",
      reasonBadge: `Pré-Análise ${String(pa.protocol_code)}`,
      reasonDetail: `Ficha com perfil ${
        pa.verdict === "favoravel" ? "favorável" : "elegível"
      } aguardando fechamento há ${daysWaiting} dia(s).`,
      ctaUrl: `${origin}/pre-analise`,
      lastDispatchedAt: lastDispStr,
      inCooldown: daysSinceDisp < cooldownDays,
    });
  }

  return { opportunities, campaigns, emailCfg };
}

export default async (req: Request, _context: Context) => {
  const authErr = requireAdmin(req);
  if (authErr) return authErr;

  const url = new URL(req.url);
  const path = url.pathname;
  const origin = url.origin;
  const db = getDb();

  try {
    // GET /api/admin/crm/opportunities
    if (path === "/api/admin/crm/opportunities" && req.method === "GET") {
      const { opportunities, campaigns, emailCfg } = await computeOpportunities(origin);
      const [statsRow] = await db.sql<Record<string, unknown>>`
        SELECT
          COUNT(*) FILTER (WHERE sent_at >= NOW() - INTERVAL '30 days')::int AS dispatches_30d,
          COUNT(*) FILTER (WHERE channel IN ('email', 'both') AND sent_at >= NOW() - INTERVAL '30 days')::int AS email_30d,
          COUNT(*) FILTER (WHERE channel IN ('whatsapp', 'both') AND sent_at >= NOW() - INTERVAL '30 days')::int AS whatsapp_30d
        FROM crm_dispatches
      `;
      const readyCount = opportunities.filter((o) => !o.inCooldown).length;
      const totalPotential = opportunities.reduce((acc, o) => acc + o.offerAmount, 0);

      return json({
        opportunities,
        campaigns,
        emailConfig: {
          ...emailCfg,
          resendApiKey: emailCfg.resendApiKey ? "••••••••" : "",
          brevoApiKey: emailCfg.brevoApiKey ? "••••••••" : "",
        },
        summary: {
          totalOpportunities: opportunities.length,
          readyToContact: readyCount,
          totalPotentialOffer: totalPotential,
          dispatches30d: Number(statsRow?.dispatches_30d || 0),
          email30d: Number(statsRow?.email_30d || 0),
          whatsapp30d: Number(statsRow?.whatsapp_30d || 0),
        },
      });
    }

    // PUT /api/admin/crm/campaigns/:id
    const campMatch = path.match(/^\/api\/admin\/crm\/campaigns\/(\d+)$/);
    if (campMatch && req.method === "PUT") {
      const id = Number(campMatch[1]);
      const body = await req.json().catch(() => ({}));
      const [updated] = await db.sql<CrmCampaignRow>`
        UPDATE crm_campaigns
        SET
          name = COALESCE(${body.name ?? null}, name),
          psychological_trigger = COALESCE(${body.psychological_trigger ?? null}, psychological_trigger),
          min_days_inactive = COALESCE(${body.min_days_inactive !== undefined ? Number(body.min_days_inactive) : null}, min_days_inactive),
          min_score = COALESCE(${body.min_score !== undefined ? Number(body.min_score) : null}, min_score),
          email_subject = COALESCE(${body.email_subject ?? null}, email_subject),
          email_headline = COALESCE(${body.email_headline ?? null}, email_headline),
          email_body = COALESCE(${body.email_body ?? null}, email_body),
          email_cta_label = COALESCE(${body.email_cta_label ?? null}, email_cta_label),
          whatsapp_template = COALESCE(${body.whatsapp_template ?? null}, whatsapp_template),
          active = COALESCE(${body.active !== undefined ? Boolean(body.active) : null}, active),
          updated_at = NOW()
        WHERE id = ${id}
        RETURNING *
      `;
      if (!updated) return errorJson("Campanha não encontrada.", 404);
      return json({ campaign: updated });
    }

    // POST /api/admin/crm/generate-copy
    if (path === "/api/admin/crm/generate-copy" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const branding = await getBrandingSnapshot();
      const generated = await generateAiCreativeCopy({
        triggerType: String(body.triggerType || "inactivity"),
        psychologicalTrigger: String(body.psychologicalTrigger || "Aversão à Perda + Urgência"),
        companyName: branding.tradeName,
      });
      return json({ generated });
    }

    // POST /api/admin/crm/preview
    if (path === "/api/admin/crm/preview" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const branding = await getBrandingSnapshot();

      let campaign: Partial<CrmCampaignRow> = body.campaign || {};
      if (!campaign.email_headline && body.triggerKey) {
        const [found] = await db.sql<CrmCampaignRow>`
          SELECT * FROM crm_campaigns WHERE trigger_key = ${String(body.triggerKey)} LIMIT 1
        `;
        if (found) campaign = found;
      }

      const recipientName = String(body.recipientName || "Carlos Eduardo Mendes");
      const offerAmount = roundOfferAmount(toNum(body.offerAmount || 3500));
      const ctaUrl = String(body.ctaUrl || `${origin}/pre-analise`);
      const vars: CrmVariables = {
        nome: recipientName,
        primeiro_nome: firstNameOf(recipientName),
        oferta: formatCurrencyBRL(offerAmount),
        score: String(body.score || 840),
        classificacao: String(body.classification || "Excelente"),
        empresa: branding.tradeName,
        link: ctaUrl,
        dias_inativo: String(body.daysInactive || 21),
      };

      const subject = renderCrmText(
        campaign.email_subject || "🚨 {primeiro_nome}, você tem {oferta} disponíveis",
        vars
      );
      const headline = renderCrmText(campaign.email_headline || "Alerta de inatividade 🚨", vars);
      const bodyText = renderCrmText(campaign.email_body || "", vars);
      const ctaLabel = renderCrmText(campaign.email_cta_label || "Abrir oferta", vars);
      const whatsappMessage = renderCrmText(campaign.whatsapp_template || "", vars);

      const emailHtml = buildWhiteLabelEmailHtml({
        branding,
        triggerType: String(campaign.trigger_type || "inactivity"),
        headline,
        bodyText,
        offerAmount,
        ctaLabel,
        ctaUrl,
      });

      return json({
        subject,
        headline,
        bodyText,
        ctaLabel,
        whatsappMessage,
        emailHtml,
      });
    }

    // POST /api/admin/crm/send (single dispatch: whatsapp | email | both)
    if (path === "/api/admin/crm/send" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const channel = (["whatsapp", "email", "both"].includes(body.channel)
        ? body.channel
        : "whatsapp") as "whatsapp" | "email" | "both";
      const targetType = body.targetType === "pre_analysis" ? "pre_analysis" : "client";
      const targetId = Number(body.targetId || 0);
      const triggerKey = String(body.triggerKey || "inatividade_bom_pagador");

      if (!targetId) return errorJson("Destinatário inválido.", 400);

      const [campaign] = await db.sql<CrmCampaignRow>`
        SELECT * FROM crm_campaigns WHERE trigger_key = ${triggerKey} LIMIT 1
      `;
      if (!campaign) return errorJson("Campanha não encontrada.", 404);

      const branding = await getBrandingSnapshot();
      const emailCfg = await getEmailProviderConfig();

      let recipientName = String(body.recipientName || "");
      let recipientPhone = String(body.recipientPhone || "");
      let recipientEmail = String(body.recipientEmail || "").trim();
      let score = Number(body.score || 700);
      let classification = String(body.classification || "Bom");
      let ctaUrl = String(body.ctaUrl || `${origin}/pre-analise`);

      if (targetType === "client") {
        const [cl] = await db.sql<Record<string, unknown>>`
          SELECT id, full_name, phone, email, access_token, score_auto, classification_auto, manual_classification
          FROM clients WHERE id = ${targetId}
        `;
        if (!cl) return errorJson("Cliente não encontrado.", 404);
        recipientName = String(cl.full_name);
        recipientPhone = recipientPhone || String(cl.phone || "");
        if (recipientEmail && recipientEmail !== String(cl.email || "")) {
          await db.sql`UPDATE clients SET email = ${recipientEmail} WHERE id = ${targetId}`;
        } else {
          recipientEmail = String(cl.email || "");
        }
        score = Number(cl.score_auto || 700);
        classification = String(cl.manual_classification || cl.classification_auto || "Bom");
        ctaUrl = `${origin}/cliente/${String(cl.access_token)}`;
      } else {
        const [pa] = await db.sql<Record<string, unknown>>`
          SELECT id, full_name, phone, email, preliminary_score, composite_score, verdict
          FROM pre_analyses WHERE id = ${targetId}
        `;
        if (!pa) return errorJson("Pré-análise não encontrada.", 404);
        recipientName = String(pa.full_name);
        recipientPhone = recipientPhone || String(pa.phone || "");
        if (recipientEmail && recipientEmail !== String(pa.email || "")) {
          await db.sql`UPDATE pre_analyses SET email = ${recipientEmail} WHERE id = ${targetId}`;
        } else {
          recipientEmail = String(pa.email || "");
        }
        score = Number(pa.composite_score ?? pa.preliminary_score ?? 650);
        classification = pa.verdict === "favoravel" ? "Favorável" : "Atenção";
        ctaUrl = `${origin}/pre-analise`;
      }

      const offerAmount = roundOfferAmount(toNum(body.offerAmount || 1000));
      const vars: CrmVariables = {
        nome: recipientName,
        primeiro_nome: firstNameOf(recipientName),
        oferta: formatCurrencyBRL(offerAmount),
        score: String(score),
        classificacao: classification,
        empresa: branding.tradeName,
        link: ctaUrl,
        dias_inativo: String(body.daysInactive || 15),
      };

      const subject = renderCrmText(body.customSubject || campaign.email_subject, vars);
      const headline = renderCrmText(body.customHeadline || campaign.email_headline, vars);
      const bodyText = renderCrmText(body.customBody || campaign.email_body, vars);
      const ctaLabel = renderCrmText(body.customCtaLabel || campaign.email_cta_label, vars);
      const whatsappMessage = renderCrmText(
        body.customWhatsapp || campaign.whatsapp_template,
        vars
      );
      const emailHtml = buildWhiteLabelEmailHtml({
        branding,
        triggerType: campaign.trigger_type,
        headline,
        bodyText,
        offerAmount,
        ctaLabel,
        ctaUrl,
      });

      let waResult: { delivered: boolean; status: string; waLink: string; info: string } | null =
        null;
      let emailResult: { delivered: boolean; status: string; info: string } | null = null;

      if (channel === "whatsapp" || channel === "both") {
        waResult = await dispatchCrmWhatsApp(recipientPhone, whatsappMessage);
      }

      if (channel === "email" || channel === "both") {
        emailResult = await dispatchCrmEmail({
          config: emailCfg,
          branding,
          toEmail: recipientEmail,
          toName: recipientName,
          subject,
          html: emailHtml,
          text: `${headline}\n\n${bodyText}\n\nOferta disponível: ${formatCurrencyBRL(
            offerAmount
          )}\nAcesse: ${ctaUrl}`,
        });
      }

      const combinedStatus =
        channel === "whatsapp"
          ? waResult?.status || "enviado"
          : channel === "email"
          ? emailResult?.status || "enviado"
          : `${waResult?.status || "wa"} | ${emailResult?.status || "email"}`;

      const [logRow] = await db.sql<Record<string, unknown>>`
        INSERT INTO crm_dispatches (
          campaign_id, trigger_key, target_type,
          client_id, pre_analysis_id,
          recipient_name, recipient_phone, recipient_email,
          offer_amount, channel, delivery_status, subject_sent, message_sent
        ) VALUES (
          ${campaign.id}, ${campaign.trigger_key}, ${targetType},
          ${targetType === "client" ? targetId : null},
          ${targetType === "pre_analysis" ? targetId : null},
          ${recipientName}, ${recipientPhone}, ${recipientEmail || null},
          ${offerAmount}, ${channel}, ${combinedStatus}, ${subject}, ${whatsappMessage}
        )
        RETURNING *
      `;

      return json({
        ok: true,
        dispatch: logRow,
        whatsapp: waResult,
        email: emailResult,
        emailHtml,
        subject,
        whatsappMessage,
      });
    }

    // POST /api/admin/crm/send-batch
    if (path === "/api/admin/crm/send-batch" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const channel = (["whatsapp", "email", "both"].includes(body.channel)
        ? body.channel
        : "both") as "whatsapp" | "email" | "both";
      const ignoreHours = Boolean(body.ignoreBusinessHours);

      if (channel === "whatsapp" || channel === "both") {
        const waCfg = await getWhatsAppConfig();
        const hours = checkBusinessHoursBrt(waCfg);
        if (!hours.allowed && !ignoreHours) {
          return errorJson(
            hours.reason || "Fora do horário comercial permitido para envios em lote.",
            400
          );
        }
      }

      const { opportunities, campaigns, emailCfg } = await computeOpportunities(origin);
      const branding = await getBrandingSnapshot();
      const campMap = new Map<string, CrmCampaignRow>();
      for (const c of campaigns) campMap.set(c.trigger_key, c);

      const eligible = opportunities.filter((o) => !o.inCooldown).slice(0, 25);
      let sentCount = 0;

      for (const opp of eligible) {
        const camp = campMap.get(opp.recommendedCampaignKey) || campaigns[0];
        if (!camp || !camp.active) continue;

        const vars: CrmVariables = {
          nome: opp.name,
          primeiro_nome: opp.firstName,
          oferta: formatCurrencyBRL(opp.offerAmount),
          score: String(opp.score),
          classificacao: opp.classification,
          empresa: branding.tradeName,
          link: opp.ctaUrl,
          dias_inativo: String(opp.daysInactive),
        };
        const subject = renderCrmText(camp.email_subject, vars);
        const headline = renderCrmText(camp.email_headline, vars);
        const bodyText = renderCrmText(camp.email_body, vars);
        const ctaLabel = renderCrmText(camp.email_cta_label, vars);
        const waMsg = renderCrmText(camp.whatsapp_template, vars);
        const html = buildWhiteLabelEmailHtml({
          branding,
          triggerType: camp.trigger_type,
          headline,
          bodyText,
          offerAmount: opp.offerAmount,
          ctaLabel,
          ctaUrl: opp.ctaUrl,
        });

        let statusParts: string[] = [];
        if ((channel === "whatsapp" || channel === "both") && opp.phone) {
          const wr = await dispatchCrmWhatsApp(opp.phone, waMsg);
          statusParts.push(wr.status);
        }
        if ((channel === "email" || channel === "both") && opp.email) {
          const er = await dispatchCrmEmail({
            config: emailCfg,
            branding,
            toEmail: opp.email,
            toName: opp.name,
            subject,
            html,
            text: `${headline}\n\n${bodyText}\n\nOferta: ${formatCurrencyBRL(
              opp.offerAmount
            )}\n${opp.ctaUrl}`,
          });
          statusParts.push(er.status);
        }

        if (statusParts.length > 0) {
          await db.sql`
            INSERT INTO crm_dispatches (
              campaign_id, trigger_key, target_type,
              client_id, pre_analysis_id,
              recipient_name, recipient_phone, recipient_email,
              offer_amount, channel, delivery_status, subject_sent, message_sent
            ) VALUES (
              ${camp.id}, ${camp.trigger_key}, ${opp.targetType},
              ${opp.targetType === "client" ? opp.targetId : null},
              ${opp.targetType === "pre_analysis" ? opp.targetId : null},
              ${opp.name}, ${opp.phone}, ${opp.email || null},
              ${opp.offerAmount}, ${channel}, ${statusParts.join(" | ")}, ${subject}, ${waMsg}
            )
          `;
          sentCount++;
        }
      }

      return json({
        ok: true,
        processed: sentCount,
        message: `${sentCount} campanha(s) de reativação processada(s) com sucesso.`,
      });
    }

    // GET /api/admin/crm/dispatches
    if (path === "/api/admin/crm/dispatches" && req.method === "GET") {
      const dispatches = await db.sql<Record<string, unknown>>`
        SELECT
          d.*,
          c.name AS campaign_name,
          c.psychological_trigger
        FROM crm_dispatches d
        LEFT JOIN crm_campaigns c ON c.id = d.campaign_id
        ORDER BY d.sent_at DESC
        LIMIT 100
      `;
      return json({ dispatches });
    }

    // PUT /api/admin/crm/email-settings
    if (path === "/api/admin/crm/email-settings" && req.method === "PUT") {
      const body = await req.json().catch(() => ({}));
      const current = await getEmailProviderConfig();

      const updated = {
        provider: ["preview_only", "resend", "brevo", "webhook"].includes(body.provider)
          ? body.provider
          : current.provider,
        fromName: String(body.fromName ?? current.fromName).trim(),
        fromEmail: String(body.fromEmail ?? current.fromEmail).trim(),
        replyTo: String(body.replyTo ?? current.replyTo).trim(),
        resendApiKey:
          body.resendApiKey && !String(body.resendApiKey).includes("••••")
            ? String(body.resendApiKey).trim()
            : current.resendApiKey,
        brevoApiKey:
          body.brevoApiKey && !String(body.brevoApiKey).includes("••••")
            ? String(body.brevoApiKey).trim()
            : current.brevoApiKey,
        webhookUrl: String(body.webhookUrl ?? current.webhookUrl).trim(),
        webhookSecret: String(body.webhookSecret ?? current.webhookSecret).trim(),
        cooldownDays: Math.max(1, Math.min(90, Number(body.cooldownDays ?? current.cooldownDays))),
        autoEnabled:
          body.autoEnabled !== undefined ? Boolean(body.autoEnabled) : current.autoEnabled,
      };

      await db.sql`
        INSERT INTO app_settings (key, value, updated_at)
        VALUES ('email_provider', ${JSON.stringify(updated)}::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
      `;

      return json({ ok: true });
    }

    return errorJson("Rota CRM não encontrada.", 404);
  } catch (err) {
    console.error("api-crm error:", err);
    return errorJson(`Erro interno CRM: ${formatDbError(err)}`, 500);
  }
};

export const config: Config = {
  path: [
    "/api/admin/crm/opportunities",
    "/api/admin/crm/campaigns/:id",
    "/api/admin/crm/generate-copy",
    "/api/admin/crm/preview",
    "/api/admin/crm/send",
    "/api/admin/crm/send-batch",
    "/api/admin/crm/dispatches",
    "/api/admin/crm/email-settings",
  ],
};
