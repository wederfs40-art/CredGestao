import type { Config, Context } from "@netlify/functions";
import {
  errorJson,
  formatCpf,
  generatePin,
  generateToken,
  getDb,
  getSiteOrigin,
  json,
  normalizeCpf,
  requireAdmin,
  toNum,
} from "./lib/db.ts";
import { recalculateClientScore } from "./lib/scoring.ts";
import { syncOverdueStatuses } from "./lib/collections.ts";
import { calculateLateCharges, getPixConfig } from "./lib/fintech.ts";

export default async (req: Request, context: Context) => {
  const authErr = requireAdmin(req);
  if (authErr) return authErr;

  const url = new URL(req.url);
  const path = url.pathname;
  const db = getDb();
  const origin = getSiteOrigin(req);

  try {
    // GET /api/admin/clients
    if (path === "/api/admin/clients" && req.method === "GET") {
      await syncOverdueStatuses();

      const clients = await db.sql<Record<string, unknown>>`
        SELECT
          cl.*,
          COALESCE((
            SELECT SUM(i.total_amount - i.paid_amount)
            FROM installments i
            JOIN contracts c ON c.id = i.contract_id
            WHERE i.client_id = cl.id AND i.status != 'pago' AND c.status IN ('ativo', 'inadimplente')
          ), 0) AS used_limit,
          COALESCE((
            SELECT COUNT(*)::int FROM contracts c WHERE c.client_id = cl.id AND c.status IN ('ativo', 'inadimplente')
          ), 0) AS active_contracts_count,
          COALESCE((
            SELECT COUNT(*)::int FROM contracts c WHERE c.client_id = cl.id AND c.status = 'quitado'
          ), 0) AS closed_contracts_count,
          COALESCE((
            SELECT COUNT(*)::int FROM installments i WHERE i.client_id = cl.id AND i.status = 'atrasado'
          ), 0) AS overdue_count
        FROM clients cl
        ORDER BY cl.created_at DESC
      `;

      return json({
        clients: clients.map((cl) => {
          const effectiveLimit =
            cl.manual_credit_limit !== null && cl.manual_credit_limit !== undefined
              ? toNum(cl.manual_credit_limit)
              : toNum(cl.suggested_limit_auto);
          const usedLimit = toNum(cl.used_limit);
          const availableLimit = Math.max(0, Math.round((effectiveLimit - usedLimit) * 100) / 100);
          return {
            ...cl,
            effective_classification: cl.manual_classification || cl.classification_auto,
            effective_credit_limit: effectiveLimit,
            used_limit: usedLimit,
            available_limit: availableLimit,
            portal_url: `${origin}/cliente/${cl.access_token}`,
          };
        }),
      });
    }

    // POST /api/admin/clients (create client directly)
    if (path === "/api/admin/clients" && req.method === "POST") {
      const body = await req.json();
      const fullName = String(body.fullName || "").trim();
      const cpfClean = normalizeCpf(String(body.cpf || ""));
      const phone = String(body.phone || "").trim();
      if (!fullName || cpfClean.length < 11 || !phone) {
        return errorJson("Nome completo, CPF válido e telefone são obrigatórios.", 400);
      }
      const formattedCpf = formatCpf(cpfClean);
      const accessToken = generateToken("cli");
      const accessPin = generatePin();

      const [created] = await db.sql<Record<string, unknown>>`
        INSERT INTO clients (
          access_token, full_name, cpf, birth_date, phone, address, access_pin,
          company_name, profession, employment_type, employment_months,
          monthly_income, other_income, monthly_expenses, existing_debt_payments, collateral_summary, notes
        ) VALUES (
          ${accessToken}, ${fullName}, ${formattedCpf}, ${body.birthDate || null},
          ${phone}, ${body.address || null}, ${accessPin},
          ${body.companyName || null}, ${body.profession || null}, ${body.employmentType || null},
          ${Math.max(0, Math.round(toNum(body.employmentMonths)))},
          ${toNum(body.monthlyIncome)}, ${toNum(body.otherIncome)},
          ${toNum(body.monthlyExpenses)}, ${toNum(body.existingDebtPayments)},
          ${body.collateralSummary || null}, ${body.notes || null}
        )
        RETURNING *
      `;

      await recalculateClientScore(Number(created.id), "Cadastro inicial do cliente");

      const [updated] = await db.sql<Record<string, unknown>>`
        SELECT * FROM clients WHERE id = ${Number(created.id)}
      `;

      return json(
        {
          client: {
            ...updated,
            portal_url: `${origin}/cliente/${updated.access_token}`,
          },
        },
        201
      );
    }

    const clientId = Number(context.params?.id);
    if (!Number.isFinite(clientId) || clientId <= 0) {
      return errorJson("ID de cliente inválido.", 400);
    }

    // GET /api/admin/clients/:id
    if (!path.endsWith("/override") && !path.endsWith("/recalculate") && !path.endsWith("/reset-pin") && req.method === "GET") {
      await syncOverdueStatuses();

      const [client] = await db.sql<Record<string, unknown>>`
        SELECT * FROM clients WHERE id = ${clientId}
      `;
      if (!client) return errorJson("Cliente não encontrado.", 404);

      const pixConfig = await getPixConfig();
      const contracts = await db.sql<Record<string, unknown>>`
        SELECT * FROM contracts WHERE client_id = ${clientId} ORDER BY created_at DESC
      `;
      const installmentsRaw = await db.sql<Record<string, unknown>>`
        SELECT
          i.*,
          i.due_date::text AS due_date_str,
          (CURRENT_DATE - i.due_date)::int AS days_overdue,
          c.late_fee_pct,
          c.daily_interest_pct
        FROM installments i
        JOIN contracts c ON c.id = i.contract_id
        WHERE i.client_id = ${clientId}
        ORDER BY i.due_date ASC, i.installment_number ASC
      `;
      const installments: Array<Record<string, unknown>> = installmentsRaw.map((i) => {
        const baseRemaining = Math.max(0, toNum(i.total_amount) - toNum(i.paid_amount));
        const late =
          i.status === "pago"
            ? { lateFeeAmount: 0, lateInterestAmount: 0, updatedTotalDue: 0 }
            : calculateLateCharges(
                baseRemaining,
                Number(i.days_overdue || 0),
                toNum(i.late_fee_pct ?? pixConfig.defaultLateFeePct),
                toNum(i.daily_interest_pct ?? pixConfig.defaultDailyInterestPct)
              );
        return {
          ...i,
          base_remaining: baseRemaining,
          late_fee_amount: late.lateFeeAmount,
          late_interest_amount: late.lateInterestAmount,
          updated_total_due: late.updatedTotalDue,
        };
      });
      const payments = await db.sql<Record<string, unknown>>`
        SELECT p.*, p.payment_date::text AS payment_date_str, c.contract_code, i.installment_number
        FROM payments p
        JOIN contracts c ON c.id = p.contract_id
        JOIN installments i ON i.id = p.installment_id
        WHERE p.client_id = ${clientId}
        ORDER BY p.payment_date DESC, p.created_at DESC
      `;
      const scoreHistory = await db.sql<Record<string, unknown>>`
        SELECT * FROM score_history WHERE client_id = ${clientId} ORDER BY recorded_at ASC
      `;
      const documents = await db.sql<Record<string, unknown>>`
        SELECT id, owner_type, owner_id, category, file_name, mime_type, file_size, uploaded_at
        FROM documents
        WHERE (owner_type = 'client' AND owner_id = ${clientId})
           OR (owner_type = 'contract' AND owner_id IN (SELECT id FROM contracts WHERE client_id = ${clientId}))
        ORDER BY uploaded_at DESC
      `;
      const collectionLogs = await db.sql<Record<string, unknown>>`
        SELECT cl.*, c.contract_code, i.installment_number
        FROM collection_logs cl
        JOIN contracts c ON c.id = cl.contract_id
        JOIN installments i ON i.id = cl.installment_id
        WHERE cl.client_id = ${clientId}
        ORDER BY cl.sent_at DESC
      `;

      const usedLimit = installments
        .filter((i) => i.status !== "pago")
        .reduce((acc, i) => acc + toNum(i.updated_total_due), 0);

      const effectiveLimit =
        client.manual_credit_limit !== null && client.manual_credit_limit !== undefined
          ? toNum(client.manual_credit_limit)
          : toNum(client.suggested_limit_auto);

      return json({
        client: {
          ...client,
          effective_classification: client.manual_classification || client.classification_auto,
          effective_credit_limit: effectiveLimit,
          used_limit: Math.round(usedLimit * 100) / 100,
          available_limit: Math.max(0, Math.round((effectiveLimit - usedLimit) * 100) / 100),
          portal_url: `${origin}/cliente/${client.access_token}`,
        },
        contracts: contracts.map((c) => {
          const cInsts = installments.filter((i) => Number(i.contract_id) === Number(c.id));
          const balanceDue = cInsts
            .filter((i) => i.status !== "pago")
            .reduce((acc, i) => acc + toNum(i.updated_total_due), 0);
          const totalLateCharges = cInsts
            .filter((i) => i.status !== "pago")
            .reduce((acc, i) => acc + toNum(i.late_fee_amount) + toNum(i.late_interest_amount), 0);
          const totalPaid = cInsts.reduce((acc, i) => acc + toNum(i.paid_amount), 0);
          const totalContract = cInsts.reduce((acc, i) => acc + toNum(i.total_amount), 0);
          return {
            ...c,
            balance_due: Math.round(balanceDue * 100) / 100,
            total_late_charges: Math.round(totalLateCharges * 100) / 100,
            total_paid: Math.round(totalPaid * 100) / 100,
            total_contract_value: Math.round(totalContract * 100) / 100,
            installments: cInsts,
          };
        }),
        payments,
        scoreHistory,
        documents,
        collectionLogs,
      });
    }

    // PUT /api/admin/clients/:id/override (Manual override of credit limit & classification)
    if (path.endsWith("/override") && req.method === "PUT") {
      const body = await req.json();
      const clearOverride = Boolean(body.clearOverride);

      if (clearOverride) {
        await db.sql`
          UPDATE clients
          SET manual_classification = NULL,
              manual_credit_limit = NULL,
              manual_override_reason = NULL,
              updated_at = NOW()
          WHERE id = ${clientId}
        `;
      } else {
        const manualClassification = body.manualClassification ? String(body.manualClassification) : null;
        const manualLimit =
          body.manualCreditLimit !== null && body.manualCreditLimit !== undefined && body.manualCreditLimit !== ""
            ? toNum(body.manualCreditLimit)
            : null;
        const reason = String(body.reason || "Ajuste manual pelo gestor");

        await db.sql`
          UPDATE clients
          SET manual_classification = ${manualClassification},
              manual_credit_limit = ${manualLimit},
              manual_override_reason = ${reason},
              updated_at = NOW()
          WHERE id = ${clientId}
        `;
      }

      const [updated] = await db.sql<Record<string, unknown>>`
        SELECT * FROM clients WHERE id = ${clientId}
      `;
      return json({ ok: true, client: updated });
    }

    // POST /api/admin/clients/:id/recalculate
    if (path.endsWith("/recalculate") && req.method === "POST") {
      const result = await recalculateClientScore(clientId, "Recálculo manual solicitado no painel");
      return json({ ok: true, result });
    }

    // POST /api/admin/clients/:id/reset-pin
    if (path.endsWith("/reset-pin") && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const newPin =
        body.pin && /^\d{6}$/.test(String(body.pin)) ? String(body.pin) : generatePin();
      await db.sql`
        UPDATE clients SET access_pin = ${newPin}, updated_at = NOW() WHERE id = ${clientId}
      `;
      return json({ ok: true, accessPin: newPin });
    }

    return errorJson("Operação de cliente não suportada.", 404);
  } catch (err) {
    console.error("api-clients error:", err);
    return errorJson(`Erro interno: ${err instanceof Error ? err.message : String(err)}`, 500);
  }
};

export const config: Config = {
  path: [
    "/api/admin/clients",
    "/api/admin/clients/:id",
    "/api/admin/clients/:id/override",
    "/api/admin/clients/:id/recalculate",
    "/api/admin/clients/:id/reset-pin",
  ],
};
