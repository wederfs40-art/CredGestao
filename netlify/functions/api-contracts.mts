import type { Config, Context } from "@netlify/functions";
import { createHash, randomUUID } from "node:crypto";
import { errorJson, getAdminActor, getDb, json, requireAdmin, toNum } from "./lib/db.ts";
import { generateInstallmentSchedule, recalculateClientScore } from "./lib/scoring.ts";
import {
  buildWhatsAppLink,
  dispatchWhatsAppMessage,
  formatCurrencyBRL,
  getWhatsAppConfig,
  syncOverdueStatuses,
} from "./lib/collections.ts";
import { getPixConfig, settleInstallmentPayment } from "./lib/fintech.ts";
import {
  buildDisbursementEmailHtml,
  dispatchCrmEmail,
  getBrandingSnapshot,
  getEmailProviderConfig,
} from "./lib/crm.ts";

function formatDatePtLong(isoOrDate: string): string {
  const d = new Date(isoOrDate.length === 10 ? `${isoOrDate}T12:00:00` : isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString("pt-BR", { day: "numeric", month: "long" });
}

export default async (req: Request, context: Context) => {
  const authErr = requireAdmin(req);
  if (authErr) return authErr;

  const url = new URL(req.url);
  const path = url.pathname;
  const origin = url.origin;
  const db = getDb();

  try {
    // GET /api/admin/contracts
    if (path === "/api/admin/contracts" && req.method === "GET") {
      await syncOverdueStatuses();
      const contracts = await db.sql<Record<string, unknown>>`
        SELECT
          c.*,
          cl.full_name AS client_name,
          cl.phone AS client_phone,
          cl.cpf AS client_cpf,
          COALESCE((SELECT SUM(i.total_amount - i.paid_amount) FROM installments i WHERE i.contract_id = c.id AND i.status != 'pago'), 0) AS balance_due,
          COALESCE((SELECT SUM(i.paid_amount) FROM installments i WHERE i.contract_id = c.id), 0) AS total_paid,
          COALESCE((SELECT COUNT(*)::int FROM installments i WHERE i.contract_id = c.id AND i.status = 'pago'), 0) AS paid_installments,
          COALESCE((SELECT COUNT(*)::int FROM installments i WHERE i.contract_id = c.id AND i.status = 'atrasado'), 0) AS overdue_installments
        FROM contracts c
        JOIN clients cl ON cl.id = c.client_id
        ORDER BY c.created_at DESC
      `;
      return json({ contracts });
    }

    // POST /api/admin/contracts
    if (path === "/api/admin/contracts" && req.method === "POST") {
      const body = await req.json();
      const pixConfig = await getPixConfig();
      const clientId = Number(body.clientId);
      const principalAmount = toNum(body.principalAmount);
      const interestRateMonthly = toNum(body.interestRateMonthly);
      const lateFeePct =
        body.lateFeePct !== undefined && body.lateFeePct !== ""
          ? toNum(body.lateFeePct)
          : pixConfig.defaultLateFeePct;
      const dailyInterestPct =
        body.dailyInterestPct !== undefined && body.dailyInterestPct !== ""
          ? toNum(body.dailyInterestPct)
          : pixConfig.defaultDailyInterestPct;
      const termMonths = Math.max(1, Math.round(toNum(body.termMonths)));
      const modality = body.modality === "juros_mensais" ? "juros_mensais" : "amortizacao";
      const startDate =
        String(body.startDate || "").slice(0, 10) || new Date().toISOString().slice(0, 10);
      const firstDueDate =
        String(body.firstDueDate || "").slice(0, 10) ||
        new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

      if (!clientId || principalAmount <= 0 || termMonths <= 0) {
        return errorJson("Informe cliente, valor principal positivo e prazo em meses.", 400);
      }

      const contractCode = `CTR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const [contract] = await db.sql<Record<string, unknown>>`
        INSERT INTO contracts (
          client_id, contract_code, principal_amount, interest_rate_monthly,
          late_fee_pct, daily_interest_pct,
          modality, term_months, start_date, first_due_date, purpose, collateral_summary, status, notes
        ) VALUES (
          ${clientId}, ${contractCode}, ${principalAmount}, ${interestRateMonthly},
          ${lateFeePct}, ${dailyInterestPct},
          ${modality}, ${termMonths}, ${startDate}, ${firstDueDate},
          ${body.purpose || "Empréstimo pessoal"}, ${body.collateralSummary || null},
          'ativo', ${body.notes || null}
        )
        RETURNING *
      `;

      const schedule = generateInstallmentSchedule(
        principalAmount,
        interestRateMonthly,
        termMonths,
        modality,
        firstDueDate
      );

      for (const item of schedule) {
        await db.sql`
          INSERT INTO installments (
            contract_id, client_id, installment_number, due_date,
            principal_part, interest_part, total_amount, paid_amount, status
          ) VALUES (
            ${Number(contract.id)}, ${clientId}, ${item.installmentNumber}, ${item.dueDate},
            ${item.principalPart}, ${item.interestPart}, ${item.totalAmount}, 0, 'pendente'
          )
        `;
      }

      await recalculateClientScore(clientId, `Novo contrato ${contractCode} emitido`);

      return json({ ok: true, contract, installments: schedule }, 201);
    }

    // POST /api/admin/contracts/:id/disburse
    // Confirms PIX disbursement, generates QI Tech-style Auth Code + Authorization Term hash, and dispatches Facio-style Email + WhatsApp
    if (path.endsWith("/disburse") && context.params?.id && req.method === "POST") {
      const contractId = Number(context.params.id);
      if (!Number.isFinite(contractId) || contractId <= 0) {
        return errorJson("ID de contrato inválido.", 400);
      }
      const body = await req.json().catch(() => ({}));

      const [row] = await db.sql<Record<string, unknown>>`
        SELECT
          c.*,
          cl.full_name AS client_name,
          cl.cpf AS client_cpf,
          cl.phone AS client_phone,
          cl.email AS client_email,
          cl.access_token AS client_access_token,
          cl.referral_code AS client_referral_code
        FROM contracts c
        JOIN clients cl ON cl.id = c.client_id
        WHERE c.id = ${contractId}
      `;
      if (!row) return errorJson("Contrato não encontrado.", 404);

      const [firstInst] = await db.sql<{ total_amount: number; due_date_str: string }>`
        SELECT total_amount, due_date::text AS due_date_str
        FROM installments
        WHERE contract_id = ${contractId}
        ORDER BY installment_number ASC
        LIMIT 1
      `;

      const branding = await getBrandingSnapshot();
      const disbursedIso = body.disbursedAt
        ? new Date(String(body.disbursedAt)).toISOString()
        : String(row.disbursed_at || new Date().toISOString());
      const disbursementMethod = String(body.disbursementMethod || row.disbursement_method || "PIX");
      const disbursementBank = String(
        body.disbursementBank ?? row.disbursement_bank ?? "Banco do Beneficiário (PIX)"
      ).trim();
      const disbursementAgency = String(body.disbursementAgency ?? row.disbursement_agency ?? "").trim();
      const disbursementAccount = String(body.disbursementAccount ?? row.disbursement_account ?? "").trim();
      const disbursementAccountType = String(
        body.disbursementAccountType || row.disbursement_account_type || "Conta Corrente"
      ).trim();
      const disbursementPixKey = String(body.disbursementPixKey ?? row.disbursement_pix_key ?? "").trim();
      const disbursementOriginBank = String(
        body.disbursementOriginBank ?? row.disbursement_origin_bank ?? `${branding.legalName || branding.tradeName}`
      ).trim();
      const disbursementOriginAccount = String(
        body.disbursementOriginAccount ?? row.disbursement_origin_account ?? "Conta de Pagamento PIX"
      ).trim();
      const paymentAuthorizationMode = String(
        body.paymentAuthorizationMode || row.payment_authorization_mode || "PIX"
      );

      const authCode = String(row.disbursement_auth_code || randomUUID());
      const termCode = String(
        row.authorization_term_code || `TERM-${String(row.contract_code)}-${Date.now().toString().slice(-6)}`
      );
      const termHash = String(
        row.authorization_term_hash ||
          createHash("sha256")
            .update(`${termCode}|${row.contract_code}|${row.client_cpf}|${disbursedIso}|${authCode}`)
            .digest("hex")
            .toUpperCase()
      );

      const [updated] = await db.sql<Record<string, unknown>>`
        UPDATE contracts
        SET
          disbursed_at = ${disbursedIso}::timestamptz,
          disbursement_method = ${disbursementMethod},
          disbursement_bank = ${disbursementBank || null},
          disbursement_agency = ${disbursementAgency || null},
          disbursement_account = ${disbursementAccount || null},
          disbursement_account_type = ${disbursementAccountType || null},
          disbursement_pix_key = ${disbursementPixKey || null},
          disbursement_auth_code = ${authCode},
          disbursement_origin_bank = ${disbursementOriginBank || null},
          disbursement_origin_account = ${disbursementOriginAccount || null},
          authorization_term_code = ${termCode},
          authorization_term_hash = ${termHash},
          payment_authorization_mode = ${paymentAuthorizationMode},
          updated_at = NOW()
        WHERE id = ${contractId}
        RETURNING *
      `;

      // Referral bonus rule
      let referralBonusAmount = 30;
      try {
        const [rulesRow] = await db.sql<{ value: { referralBonusAmount?: number } }>`
          SELECT value FROM app_settings WHERE key = 'enterprise_rules'
        `;
        if (rulesRow?.value?.referralBonusAmount) {
          referralBonusAmount = toNum(rulesRow.value.referralBonusAmount);
        }
      } catch {
        // Default 30
      }

      const portalUrl = `${origin}/cliente/${String(row.client_access_token || "")}`;
      const referralCode = String(row.client_referral_code || "").trim();
      const referralUrl = referralCode
        ? `${origin}/pre-analise?ref=${encodeURIComponent(referralCode)}`
        : `${origin}/pre-analise`;

      const firstDueAmount = toNum(firstInst?.total_amount || row.principal_amount);
      const firstDueDateStr = String(firstInst?.due_date_str || row.first_due_date || "");
      const destinationBankLabel =
        disbursementBank || (disbursementPixKey ? `Chave PIX ${disbursementPixKey}` : "sua conta bancária");

      const emailSubject = `Eba! Seu depósito de ${formatCurrencyBRL(toNum(row.principal_amount))} foi realizado 💰 — ${branding.tradeName}`;
      const emailHtml = buildDisbursementEmailHtml({
        branding,
        clientName: String(row.client_name || ""),
        contractCode: String(row.contract_code || ""),
        principalAmount: toNum(row.principal_amount),
        firstDueAmount,
        disbursedDateLabel: formatDatePtLong(disbursedIso),
        firstDueDateLabel: formatDatePtLong(firstDueDateStr),
        destinationBankLabel,
        paymentMethodLabel: paymentAuthorizationMode,
        authCode,
        portalUrl,
        referralUrl,
        referralBonusAmount,
      });

      const firstName = String(row.client_name || "Cliente").split(" ")[0];
      const whatsappMessage = [
        `Eba, ${firstName}! Seu depósito de ${formatCurrencyBRL(toNum(row.principal_amount))} foi realizado via ${disbursementMethod} 💰`,
        `Contrato: ${String(row.contract_code)} | Autenticação: ${authCode.slice(0, 18)}...`,
        `1º vencimento: ${formatDatePtLong(firstDueDateStr)} (${formatCurrencyBRL(firstDueAmount)}).`,
        `💡 Dica: pagando antes do vencimento você tem desconto proporcional nos juros!`,
        `Baixe seu Contrato, Termo de Autorização e Comprovante PIX no Portal: ${portalUrl}`,
        `🎁 Indique amigos e ganhe ${formatCurrencyBRL(referralBonusAmount)} por indicação aprovada: ${referralUrl}`,
      ].join("\n\n");

      const whatsappUrl = buildWhatsAppLink(String(row.client_phone || ""), whatsappMessage);

      let emailDelivery: { delivered: boolean; status: string; info: string } | null = null;
      let whatsappDelivery: Record<string, unknown> | null = null;

      if (body.sendEmail) {
        const emailCfg = await getEmailProviderConfig();
        const targetEmail = String(body.clientEmail || row.client_email || "").trim();
        emailDelivery = await dispatchCrmEmail({
          config: emailCfg,
          branding,
          toEmail: targetEmail,
          toName: String(row.client_name || ""),
          subject: emailSubject,
          html: emailHtml,
          text: whatsappMessage,
        });
      }

      if (body.sendWhatsApp) {
        const waCfg = await getWhatsAppConfig();
        whatsappDelivery = await dispatchWhatsAppMessage(
          waCfg,
          String(row.client_phone || ""),
          whatsappMessage
        );
      }

      if (body.sendEmail || body.sendWhatsApp) {
        await db.sql`
          UPDATE contracts SET disbursement_notified_at = NOW() WHERE id = ${contractId}
        `;
      }

      return json({
        ok: true,
        contract: updated,
        emailSubject,
        emailHtml,
        emailDelivery,
        whatsappMessage,
        whatsappUrl,
        whatsappDelivery,
      });
    }

    // POST /api/admin/payments
    if (path === "/api/admin/payments" && req.method === "POST") {
      const body = await req.json();
      const installmentId = Number(body.installmentId);
      const amount = toNum(body.amount);

      if (!installmentId || amount <= 0) {
        return errorJson("Informe a parcela e um valor de pagamento positivo.", 400);
      }

      const result = await settleInstallmentPayment({
        installmentId,
        amount,
        paymentDate: body.paymentDate,
        paymentMethod: String(body.paymentMethod || "PIX"),
        notes: String(body.notes || ""),
      });

      // Attribute payment to operator/owner and compute commission if operator
      try {
        const actor = getAdminActor(req);
        const paymentId = Number((result as { payment?: { id?: number } })?.payment?.id || 0);
        if (paymentId && actor) {
          let commissionAmt = 0;
          if (actor.userId) {
            const [uRow] = await db.sql<{ commission_pct?: number }>`
              SELECT commission_pct FROM admin_users WHERE id = ${actor.userId}
            `;
            const pct = toNum(uRow?.commission_pct || 0);
            if (pct > 0) commissionAmt = Math.round(amount * (pct / 100) * 100) / 100;
          }
          await db.sql`
            UPDATE payments
            SET recorded_by_user_id = ${actor.userId},
                recorded_by_name = ${actor.userName},
                commission_amount = ${commissionAmt}
            WHERE id = ${paymentId}
          `;
        }
      } catch {
        // Optional before migration 20261209100000
      }

      return json({ ok: true, ...result }, 201);
    }

    return errorJson("Rota de contratos/pagamentos não encontrada.", 404);
  } catch (err) {
    console.error("api-contracts error:", err);
    return errorJson(`Erro interno: ${err instanceof Error ? err.message : String(err)}`, 500);
  }
};

export const config: Config = {
  path: ["/api/admin/contracts", "/api/admin/contracts/:id/disburse", "/api/admin/payments"],
};

