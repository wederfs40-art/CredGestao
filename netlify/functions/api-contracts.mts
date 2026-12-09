import type { Config, Context } from "@netlify/functions";
import { errorJson, getAdminActor, getDb, json, requireAdmin, toNum } from "./lib/db.ts";
import { generateInstallmentSchedule, recalculateClientScore } from "./lib/scoring.ts";
import { syncOverdueStatuses } from "./lib/collections.ts";
import { getPixConfig, settleInstallmentPayment } from "./lib/fintech.ts";

export default async (req: Request, _context: Context) => {
  const authErr = requireAdmin(req);
  if (authErr) return authErr;

  const url = new URL(req.url);
  const path = url.pathname;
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
  path: ["/api/admin/contracts", "/api/admin/payments"],
};
