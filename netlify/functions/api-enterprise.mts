import type { Config, Context } from "@netlify/functions";
import {
  errorJson,
  formatCpf,
  formatDbError,
  getAdminActor,
  getDb,
  json,
  normalizeCpf,
  requireAdmin,
  requireOwner,
  toNum,
  verifyClientSession,
} from "./lib/db.ts";
import { calculateLateCharges, generatePixBrCode, getPixConfig } from "./lib/fintech.ts";
import { runInternalAntifraudCheck } from "./lib/antifraud.ts";
import { recalculateClientScore } from "./lib/scoring.ts";

export interface EnterpriseRules {
  referralEnabled: boolean;
  referralMinScore: number;
  referralBonusAmount: number;
  referralLimitBoost: number;
  renegotiationEnabled: boolean;
  renegotiationMinDaysOverdue: number;
  renegotiationMaxLateDiscountPct: number;
  renegotiationMaxInstallments: number;
  renegotiationMinDownPaymentPct: number;
  antifraudAutoBlockBlacklist: boolean;
}

export const DEFAULT_ENTERPRISE_RULES: EnterpriseRules = {
  referralEnabled: true,
  referralMinScore: 650,
  referralBonusAmount: 100,
  referralLimitBoost: 500,
  renegotiationEnabled: true,
  renegotiationMinDaysOverdue: 5,
  renegotiationMaxLateDiscountPct: 50,
  renegotiationMaxInstallments: 6,
  renegotiationMinDownPaymentPct: 25,
  antifraudAutoBlockBlacklist: true,
};

async function getEnterpriseRules(): Promise<EnterpriseRules> {
  const db = getDb();
  try {
    const [row] = await db.sql<{ value: Partial<EnterpriseRules> }>`
      SELECT value FROM app_settings WHERE key = 'enterprise_rules'
    `;
    return { ...DEFAULT_ENTERPRISE_RULES, ...(row?.value || {}) };
  } catch {
    return DEFAULT_ENTERPRISE_RULES;
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export default async (req: Request, _context: Context) => {
  const url = new URL(req.url);
  const path = url.pathname;
  const db = getDb();

  try {
    // =========================================================================
    // PORTAL CLIENT SELF-SERVICE RENEGOTIATION
    // =========================================================================
    const portalOptsMatch = path.match(/^\/api\/portal\/([^/]+)\/renegotiation\/options$/);
    if (portalOptsMatch && req.method === "GET") {
      const accessToken = decodeURIComponent(portalOptsMatch[1]);
      const session = verifyClientSession(req, accessToken);
      if (session instanceof Response) return session;

      const rules = await getEnterpriseRules();
      if (!rules.renegotiationEnabled) {
        return json({ enabled: false, proposals: [] });
      }

      const contracts = await db.sql<Record<string, unknown>>`
        SELECT id, contract_code, principal_amount, late_fee_pct, daily_interest_pct, status
        FROM contracts
        WHERE client_id = ${session.clientId} AND status IN ('ativo', 'inadimplente')
        ORDER BY id DESC
      `;

      const proposals: Array<Record<string, unknown>> = [];

      for (const ct of contracts) {
        const insts = await db.sql<Record<string, unknown>>`
          SELECT id, installment_number, due_date, total_amount, paid_amount, status,
                 (CURRENT_DATE - due_date)::int AS days_overdue
          FROM installments
          WHERE contract_id = ${Number(ct.id)} AND status <> 'pago'
          ORDER BY installment_number ASC
        `;
        if (insts.length === 0) continue;

        let maxDays = 0;
        let principalRemaining = 0;
        let lateChargesTotal = 0;

        for (const inst of insts) {
          const baseRem = Math.max(0, toNum(inst.total_amount) - toNum(inst.paid_amount));
          const days = Number(inst.days_overdue || 0);
          if (days > maxDays) maxDays = days;
          const charges = calculateLateCharges(
            baseRem,
            days,
            toNum(ct.late_fee_pct || 2),
            toNum(ct.daily_interest_pct || 0.0333)
          );
          principalRemaining += charges.baseRemaining;
          lateChargesTotal += charges.lateFeeAmount + charges.lateInterestAmount;
        }

        if (maxDays < rules.renegotiationMinDaysOverdue) continue;

        principalRemaining = round2(principalRemaining);
        lateChargesTotal = round2(lateChargesTotal);
        const totalWithCharges = round2(principalRemaining + lateChargesTotal);

        const cashDiscountPct = Math.min(90, Math.max(0, rules.renegotiationMaxLateDiscountPct));
        const cashDiscountAmt = round2(lateChargesTotal * (cashDiscountPct / 100));
        const cashTotal = round2(totalWithCharges - cashDiscountAmt);

        const instDiscountPct = Math.round(cashDiscountPct * 0.5);
        const instDiscountAmt = round2(lateChargesTotal * (instDiscountPct / 100));
        const instTotal = round2(totalWithCharges - instDiscountAmt);
        const maxTerm = Math.max(2, Math.min(12, rules.renegotiationMaxInstallments));
        const downPct = Math.max(10, Math.min(60, rules.renegotiationMinDownPaymentPct));
        const downPayment = round2(instTotal * (downPct / 100));
        const remainingAfterDown = round2(instTotal - downPayment);
        const monthlyParcel = round2(remainingAfterDown / maxTerm);

        const [existingPending] = await db.sql<Record<string, unknown>>`
          SELECT * FROM renegotiations
          WHERE client_id = ${session.clientId} AND contract_id = ${Number(ct.id)} AND status = 'pendente'
          ORDER BY id DESC LIMIT 1
        `;

        proposals.push({
          contractId: Number(ct.id),
          contractCode: String(ct.contract_code),
          maxDaysOverdue: maxDays,
          openInstallmentsCount: insts.length,
          principalRemaining,
          lateChargesTotal,
          totalWithCharges,
          avistaOption: {
            discountPct: cashDiscountPct,
            discountAmount: cashDiscountAmt,
            agreedTotal: cashTotal,
          },
          parceladoOption: {
            discountPct: instDiscountPct,
            discountAmount: instDiscountAmt,
            agreedTotal: instTotal,
            downPayment,
            downPaymentPct: downPct,
            installmentsCount: maxTerm,
            monthlyParcel,
          },
          pendingAgreement: existingPending || null,
        });
      }

      return json({ enabled: true, rules, proposals });
    }

    const portalAcceptMatch = path.match(/^\/api\/portal\/([^/]+)\/renegotiation\/accept$/);
    if (portalAcceptMatch && req.method === "POST") {
      const accessToken = decodeURIComponent(portalAcceptMatch[1]);
      const session = verifyClientSession(req, accessToken);
      if (session instanceof Response) return session;

      const body = await req.json().catch(() => ({}));
      const contractId = Number(body.contractId || 0);
      const optionType = body.optionType === "parcelado" ? "parcelado" : "avista_pix";
      const requestedInstallments = Math.max(2, Math.min(12, Number(body.installmentsCount || 3)));
      if (!contractId) return errorJson("Contrato inválido.", 400);

      const rules = await getEnterpriseRules();
      const [ct] = await db.sql<Record<string, unknown>>`
        SELECT id, contract_code, late_fee_pct, daily_interest_pct
        FROM contracts
        WHERE id = ${contractId} AND client_id = ${session.clientId}
      `;
      if (!ct) return errorJson("Contrato não encontrado.", 404);

      const insts = await db.sql<Record<string, unknown>>`
        SELECT total_amount, paid_amount, (CURRENT_DATE - due_date)::int AS days_overdue
        FROM installments
        WHERE contract_id = ${contractId} AND status <> 'pago'
      `;
      if (insts.length === 0) return errorJson("Este contrato não possui parcelas em aberto.", 400);

      let principalRemaining = 0;
      let lateChargesTotal = 0;
      for (const inst of insts) {
        const baseRem = Math.max(0, toNum(inst.total_amount) - toNum(inst.paid_amount));
        const charges = calculateLateCharges(
          baseRem,
          Number(inst.days_overdue || 0),
          toNum(ct.late_fee_pct || 2),
          toNum(ct.daily_interest_pct || 0.0333)
        );
        principalRemaining += charges.baseRemaining;
        lateChargesTotal += charges.lateFeeAmount + charges.lateInterestAmount;
      }

      principalRemaining = round2(principalRemaining);
      lateChargesTotal = round2(lateChargesTotal);
      const totalWithCharges = round2(principalRemaining + lateChargesTotal);

      const discountPct =
        optionType === "avista_pix"
          ? rules.renegotiationMaxLateDiscountPct
          : Math.round(rules.renegotiationMaxLateDiscountPct * 0.5);
      const discountAmount = round2(lateChargesTotal * (discountPct / 100));
      const agreedTotal = round2(totalWithCharges - discountAmount);
      const installmentsCount =
        optionType === "avista_pix"
          ? 1
          : Math.min(requestedInstallments, rules.renegotiationMaxInstallments);
      const downPayment =
        optionType === "avista_pix"
          ? agreedTotal
          : round2(agreedTotal * (rules.renegotiationMinDownPaymentPct / 100));

      const pixCfg = await getPixConfig();
      const txid = `ACORDO${contractId}${Date.now().toString().slice(-6)}`;
      const pixCopyPaste = generatePixBrCode({
        pixKey: pixCfg.pixKey,
        merchantName: pixCfg.merchantName,
        merchantCity: pixCfg.merchantCity,
        amount: downPayment,
        txid,
        description: `Acordo ${String(ct.contract_code)}`,
      });

      const [created] = await db.sql<Record<string, unknown>>`
        INSERT INTO renegotiations (
          client_id, contract_id, option_type,
          original_principal, original_late_charges,
          discount_pct, discount_amount, agreed_total,
          down_payment_amount, installments_count, pix_copy_paste, status, notes
        ) VALUES (
          ${session.clientId}, ${contractId}, ${optionType},
          ${principalRemaining}, ${lateChargesTotal},
          ${discountPct}, ${discountAmount}, ${agreedTotal},
          ${downPayment}, ${installmentsCount}, ${pixCopyPaste}, 'pendente',
          ${optionType === "avista_pix" ? "Quitação à vista via PIX (Self-Service)" : `Entrada PIX + ${installmentsCount}x (Self-Service)`}
        )
        RETURNING *
      `;

      return json({ ok: true, agreement: created }, 201);
    }

    // =========================================================================
    // ADMIN ROUTES BELOW
    // =========================================================================
    const authErr = requireAdmin(req);
    if (authErr) return authErr;

    // 1. REAL PROFIT / DRE & CASHFLOW FORECAST (OWNER ONLY!)
    if (path === "/api/admin/finance/dre" && req.method === "GET") {
      const ownerErr = requireOwner(req);
      if (ownerErr) return ownerErr;

      const [portfolio] = await db.sql<Record<string, unknown>>`
        SELECT
          COALESCE(SUM(CASE WHEN status IN ('ativo', 'inadimplente') THEN principal_amount ELSE 0 END), 0) AS principal_deployed_active,
          COALESCE(SUM(principal_amount), 0) AS principal_deployed_all,
          COUNT(*) FILTER (WHERE status = 'ativo')::int AS active_contracts,
          COUNT(*) FILTER (WHERE status = 'inadimplente')::int AS defaulted_contracts,
          COUNT(*) FILTER (WHERE status = 'quitado')::int AS paid_off_contracts
        FROM contracts
      `;

      const [installmentSummary] = await db.sql<Record<string, unknown>>`
        SELECT
          COALESCE(SUM(CASE WHEN status <> 'pago' THEN principal_part ELSE 0 END), 0) AS capital_on_street,
          COALESCE(SUM(CASE WHEN status <> 'pago' THEN interest_part ELSE 0 END), 0) AS interest_receivable,
          COALESCE(SUM(CASE WHEN status = 'pago' THEN principal_part ELSE 0 END), 0) AS capital_recovered_total,
          COALESCE(SUM(CASE WHEN status = 'pago' THEN interest_part ELSE 0 END), 0) AS interest_profit_total,
          COALESCE(SUM(CASE WHEN status = 'pago' AND paid_at >= DATE_TRUNC('month', CURRENT_DATE) THEN interest_part ELSE 0 END), 0) AS interest_profit_month,
          COALESCE(SUM(CASE WHEN status = 'pago' AND paid_at >= DATE_TRUNC('month', CURRENT_DATE) THEN paid_amount ELSE 0 END), 0) AS total_received_month,
          COALESCE(SUM(CASE WHEN status <> 'pago' AND due_date < CURRENT_DATE - INTERVAL '30 days' THEN (total_amount - paid_amount) ELSE 0 END), 0) AS npl_over_30_amount,
          COALESCE(SUM(CASE WHEN status <> 'pago' THEN (total_amount - paid_amount) ELSE 0 END), 0) AS total_open_receivables,
          COALESCE(SUM(CASE WHEN status <> 'pago' AND due_date >= CURRENT_DATE AND due_date <= CURRENT_DATE + 30 THEN (total_amount - paid_amount) ELSE 0 END), 0) AS forecast_30d,
          COALESCE(SUM(CASE WHEN status <> 'pago' AND due_date > CURRENT_DATE + 30 AND due_date <= CURRENT_DATE + 60 THEN (total_amount - paid_amount) ELSE 0 END), 0) AS forecast_60d,
          COALESCE(SUM(CASE WHEN status <> 'pago' AND due_date > CURRENT_DATE + 60 AND due_date <= CURRENT_DATE + 90 THEN (total_amount - paid_amount) ELSE 0 END), 0) AS forecast_90d
        FROM installments
      `;

      // Monthly breakdown (last 6 months of paid installments)
      const monthly = await db.sql<Record<string, unknown>>`
        SELECT
          TO_CHAR(DATE_TRUNC('month', COALESCE(paid_at, due_date::timestamptz)), 'YYYY-MM') AS month_key,
          COALESCE(SUM(principal_part), 0) AS capital_returned,
          COALESCE(SUM(interest_part), 0) AS net_interest_profit,
          COALESCE(SUM(paid_amount), 0) AS gross_received,
          COUNT(*)::int AS paid_installments
        FROM installments
        WHERE status = 'pago'
          AND COALESCE(paid_at, due_date::timestamptz) >= NOW() - INTERVAL '6 months'
        GROUP BY 1
        ORDER BY 1 ASC
      `;

      // Detailed ledger for CSV export
      const ledger = await db.sql<Record<string, unknown>>`
        SELECT
          p.id,
          TO_CHAR(p.payment_date, 'YYYY-MM-DD') AS payment_date,
          p.receipt_code,
          cl.full_name AS client_name,
          cl.cpf AS client_cpf,
          c.contract_code,
          i.installment_number,
          i.principal_part,
          i.interest_part,
          p.amount AS amount_paid,
          p.payment_method,
          p.recorded_by_name,
          p.commission_amount
        FROM payments p
        JOIN installments i ON i.id = p.installment_id
        JOIN contracts c ON c.id = p.contract_id
        JOIN clients cl ON cl.id = p.client_id
        ORDER BY p.payment_date DESC, p.id DESC
        LIMIT 300
      `;

      const capitalOnStreet = toNum(installmentSummary?.capital_on_street);
      const totalOpen = toNum(installmentSummary?.total_open_receivables);
      const nplOver30 = toNum(installmentSummary?.npl_over_30_amount);
      const nplRatePct = totalOpen > 0 ? round2((nplOver30 / totalOpen) * 100) : 0;
      const interestProfitTotal = toNum(installmentSummary?.interest_profit_total);
      const principalAll = toNum(portfolio?.principal_deployed_all);
      const roiPct = principalAll > 0 ? round2((interestProfitTotal / principalAll) * 100) : 0;

      return json({
        kpis: {
          capitalOnStreet,
          capitalRecoveredTotal: toNum(installmentSummary?.capital_recovered_total),
          interestProfitTotal,
          interestProfitMonth: toNum(installmentSummary?.interest_profit_month),
          totalReceivedMonth: toNum(installmentSummary?.total_received_month),
          interestReceivable: toNum(installmentSummary?.interest_receivable),
          nplOver30Amount: nplOver30,
          nplRatePct,
          roiPct,
          forecast30d: toNum(installmentSummary?.forecast_30d),
          forecast60d: toNum(installmentSummary?.forecast_60d),
          forecast90d: toNum(installmentSummary?.forecast_90d),
          activeContracts: Number(portfolio?.active_contracts || 0),
          defaultedContracts: Number(portfolio?.defaulted_contracts || 0),
          paidOffContracts: Number(portfolio?.paid_off_contracts || 0),
        },
        monthly,
        ledger,
      });
    }

    // 2. ENTERPRISE RULES (GET for any admin, PUT for Owner only)
    if (path === "/api/admin/enterprise-rules" && req.method === "GET") {
      const rules = await getEnterpriseRules();
      return json({ rules });
    }

    if (path === "/api/admin/enterprise-rules" && req.method === "PUT") {
      const ownerErr = requireOwner(req);
      if (ownerErr) return ownerErr;

      const body = await req.json().catch(() => ({}));
      const current = await getEnterpriseRules();
      const updated: EnterpriseRules = {
        referralEnabled: body.referralEnabled !== undefined ? Boolean(body.referralEnabled) : current.referralEnabled,
        referralMinScore: Math.max(0, Math.min(1000, Number(body.referralMinScore ?? current.referralMinScore))),
        referralBonusAmount: Math.max(0, toNum(body.referralBonusAmount ?? current.referralBonusAmount)),
        referralLimitBoost: Math.max(0, toNum(body.referralLimitBoost ?? current.referralLimitBoost)),
        renegotiationEnabled:
          body.renegotiationEnabled !== undefined
            ? Boolean(body.renegotiationEnabled)
            : current.renegotiationEnabled,
        renegotiationMinDaysOverdue: Math.max(
          1,
          Number(body.renegotiationMinDaysOverdue ?? current.renegotiationMinDaysOverdue)
        ),
        renegotiationMaxLateDiscountPct: Math.max(
          0,
          Math.min(100, toNum(body.renegotiationMaxLateDiscountPct ?? current.renegotiationMaxLateDiscountPct))
        ),
        renegotiationMaxInstallments: Math.max(
          2,
          Math.min(12, Number(body.renegotiationMaxInstallments ?? current.renegotiationMaxInstallments))
        ),
        renegotiationMinDownPaymentPct: Math.max(
          10,
          Math.min(70, toNum(body.renegotiationMinDownPaymentPct ?? current.renegotiationMinDownPaymentPct))
        ),
        antifraudAutoBlockBlacklist:
          body.antifraudAutoBlockBlacklist !== undefined
            ? Boolean(body.antifraudAutoBlockBlacklist)
            : current.antifraudAutoBlockBlacklist,
      };

      await db.sql`
        INSERT INTO app_settings (key, value, updated_at)
        VALUES ('enterprise_rules', ${JSON.stringify(updated)}::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
      `;

      return json({ ok: true, rules: updated });
    }

    // 3. REFERRALS (INDIQUE E GANHE)
    if (path === "/api/admin/referrals" && req.method === "GET") {
      const rules = await getEnterpriseRules();
      const referrals = await db.sql<Record<string, unknown>>`
        SELECT
          r.*,
          cl.full_name AS referrer_name,
          cl.phone AS referrer_phone,
          cl.score_auto AS referrer_score
        FROM referrals r
        JOIN clients cl ON cl.id = r.referrer_client_id
        ORDER BY r.created_at DESC
        LIMIT 100
      `;

      const ambassadors = await db.sql<Record<string, unknown>>`
        SELECT
          c.id, c.full_name, c.phone, c.score_auto, c.classification_auto,
          c.referral_code, c.referral_bonus_balance,
          COUNT(r.id)::int AS total_referrals,
          COUNT(r.id) FILTER (WHERE r.status IN ('convertido', 'bonus_pago'))::int AS converted_referrals
        FROM clients c
        LEFT JOIN referrals r ON r.referrer_client_id = c.id
        WHERE c.score_auto >= ${rules.referralMinScore} OR r.id IS NOT NULL
        GROUP BY c.id
        ORDER BY converted_referrals DESC, total_referrals DESC, c.score_auto DESC
        LIMIT 30
      `;

      return json({ rules, referrals, ambassadors });
    }

    const payBonusMatch = path.match(/^\/api\/admin\/referrals\/(\d+)\/pay-bonus$/);
    if (payBonusMatch && req.method === "POST") {
      const id = Number(payBonusMatch[1]);
      const [ref] = await db.sql<Record<string, unknown>>`
        UPDATE referrals
        SET status = 'bonus_pago', paid_at = NOW()
        WHERE id = ${id}
        RETURNING *
      `;
      if (!ref) return errorJson("Indicação não encontrada.", 404);

      await db.sql`
        UPDATE clients
        SET referral_bonus_balance = GREATEST(0, referral_bonus_balance - ${toNum(ref.bonus_amount)})
        WHERE id = ${Number(ref.referrer_client_id)}
      `;

      return json({ ok: true, referral: ref });
    }

    // 4. SELF-SERVICE RENEGOTIATIONS (ADMIN)
    if (path === "/api/admin/renegotiations" && req.method === "GET") {
      const rules = await getEnterpriseRules();
      const agreements = await db.sql<Record<string, unknown>>`
        SELECT
          rg.*,
          cl.full_name AS client_name,
          cl.cpf AS client_cpf,
          cl.phone AS client_phone,
          c.contract_code
        FROM renegotiations rg
        JOIN clients cl ON cl.id = rg.client_id
        JOIN contracts c ON c.id = rg.contract_id
        ORDER BY rg.created_at DESC
        LIMIT 100
      `;
      return json({ rules, agreements });
    }

    const confirmRenegMatch = path.match(/^\/api\/admin\/renegotiations\/(\d+)\/confirm$/);
    if (confirmRenegMatch && req.method === "POST") {
      const id = Number(confirmRenegMatch[1]);
      const actor = getAdminActor(req);
      const [ag] = await db.sql<Record<string, unknown>>`
        SELECT * FROM renegotiations WHERE id = ${id}
      `;
      if (!ag) return errorJson("Acordo não encontrado.", 404);
      if (ag.status === "confirmado") return errorJson("Acordo já confirmado.", 400);

      await db.sql`
        UPDATE renegotiations
        SET status = 'confirmado', confirmed_at = NOW()
        WHERE id = ${id}
      `;

      // If avista_pix, mark all open installments of that contract as paid and contract as quitado!
      if (ag.option_type === "avista_pix") {
        const openInsts = await db.sql<Record<string, unknown>>`
          SELECT id, total_amount, paid_amount FROM installments
          WHERE contract_id = ${Number(ag.contract_id)} AND status <> 'pago'
        `;
        for (const inst of openInsts) {
          const rem = Math.max(0, toNum(inst.total_amount) - toNum(inst.paid_amount));
          await db.sql`
            UPDATE installments
            SET paid_amount = total_amount, status = 'pago', paid_at = NOW()
            WHERE id = ${Number(inst.id)}
          `;
          await db.sql`
            INSERT INTO payments (
              installment_id, contract_id, client_id, amount, payment_date,
              payment_method, notes, receipt_code, recorded_by_user_id, recorded_by_name
            ) VALUES (
              ${Number(inst.id)}, ${Number(ag.contract_id)}, ${Number(ag.client_id)},
              ${rem}, CURRENT_DATE, 'PIX Acordo',
              ${`Quitação via Acordo Self-Service #${id} (${ag.discount_pct}% desc. encargos)`},
              ${`REC-AC-${id}-I${inst.id}`},
              ${actor?.userId || null}, ${actor?.userName || "Gestor"}
            )
            ON CONFLICT (receipt_code) DO NOTHING
          `;
        }
        await db.sql`
          UPDATE contracts SET status = 'quitado', updated_at = NOW()
          WHERE id = ${Number(ag.contract_id)}
        `;
      } else {
        // Parcelado: mark contract active again and register down payment on oldest open installment
        const [oldest] = await db.sql<Record<string, unknown>>`
          SELECT id FROM installments
          WHERE contract_id = ${Number(ag.contract_id)} AND status <> 'pago'
          ORDER BY installment_number ASC LIMIT 1
        `;
        if (oldest) {
          await db.sql`
            UPDATE installments
            SET paid_amount = paid_amount + ${toNum(ag.down_payment_amount)},
                status = CASE WHEN (paid_amount + ${toNum(ag.down_payment_amount)}) >= total_amount THEN 'pago' ELSE 'pendente' END,
                paid_at = NOW()
            WHERE id = ${Number(oldest.id)}
          `;
          await db.sql`
            INSERT INTO payments (
              installment_id, contract_id, client_id, amount, payment_date,
              payment_method, notes, receipt_code, recorded_by_user_id, recorded_by_name
            ) VALUES (
              ${Number(oldest.id)}, ${Number(ag.contract_id)}, ${Number(ag.client_id)},
              ${toNum(ag.down_payment_amount)}, CURRENT_DATE, 'PIX Entrada Acordo',
              ${`Entrada Acordo Self-Service #${id} (${ag.installments_count}x)`},
              ${`REC-ACE-${id}`},
              ${actor?.userId || null}, ${actor?.userName || "Gestor"}
            )
            ON CONFLICT (receipt_code) DO NOTHING
          `;
        }
        await db.sql`
          UPDATE contracts SET status = 'ativo', updated_at = NOW()
          WHERE id = ${Number(ag.contract_id)}
        `;
      }

      await recalculateClientScore(Number(ag.client_id), `Acordo self-service #${id} confirmado`);
      return json({ ok: true });
    }

    const cancelRenegMatch = path.match(/^\/api\/admin\/renegotiations\/(\d+)\/cancel$/);
    if (cancelRenegMatch && req.method === "POST") {
      const id = Number(cancelRenegMatch[1]);
      await db.sql`UPDATE renegotiations SET status = 'cancelado' WHERE id = ${id}`;
      return json({ ok: true });
    }

    // 5. INTERNAL ANTIFRAUD RADAR & BLACKLIST
    if (path === "/api/admin/antifraud/overview" && req.method === "GET") {
      const blacklist = await db.sql<Record<string, unknown>>`
        SELECT * FROM fraud_blacklist ORDER BY created_at DESC LIMIT 100
      `;
      const flaggedPreAnalyses = await db.sql<Record<string, unknown>>`
        SELECT id, protocol_code, full_name, cpf, phone, status, verdict, fraud_alerts_json, created_at
        FROM pre_analyses
        WHERE jsonb_array_length(COALESCE(fraud_alerts_json, '[]'::jsonb)) > 0
        ORDER BY created_at DESC
        LIMIT 50
      `;
      return json({ blacklist, flaggedPreAnalyses });
    }

    if (path === "/api/admin/antifraud/blacklist" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const actor = getAdminActor(req);
      const cpfRaw = String(body.cpf || "").trim();
      const phone = String(body.phone || "").trim();
      const reason = String(body.reason || "").trim();
      if (!cpfRaw && !phone) {
        return errorJson("Informe ao menos o CPF ou o Telefone para incluir na Lista Restritiva.", 400);
      }
      if (!reason) {
        return errorJson("Informe o motivo da restrição.", 400);
      }

      const [entry] = await db.sql<Record<string, unknown>>`
        INSERT INTO fraud_blacklist (cpf, phone, full_name, reason, severity, created_by)
        VALUES (
          ${cpfRaw ? formatCpf(cpfRaw) : null},
          ${phone || null},
          ${String(body.fullName || "").trim() || null},
          ${reason},
          ${body.severity === "alerta" ? "alerta" : "bloqueio"},
          ${actor?.userName || "Gestor"}
        )
        RETURNING *
      `;
      return json({ ok: true, entry }, 201);
    }

    const delBlacklistMatch = path.match(/^\/api\/admin\/antifraud\/blacklist\/(\d+)$/);
    if (delBlacklistMatch && req.method === "DELETE") {
      const id = Number(delBlacklistMatch[1]);
      await db.sql`DELETE FROM fraud_blacklist WHERE id = ${id}`;
      return json({ ok: true });
    }

    const checkPreFraudMatch = path.match(/^\/api\/admin\/antifraud\/pre-analysis\/(\d+)$/);
    if (checkPreFraudMatch && req.method === "GET") {
      const id = Number(checkPreFraudMatch[1]);
      const [pa] = await db.sql<Record<string, unknown>>`
        SELECT id, cpf, phone, address, cep, vehicle_plate FROM pre_analyses WHERE id = ${id}
      `;
      if (!pa) return errorJson("Pré-análise não encontrada.", 404);
      const result = await runInternalAntifraudCheck({
        cpf: String(pa.cpf || ""),
        phone: String(pa.phone || ""),
        address: String(pa.address || ""),
        cep: String(pa.cep || ""),
        vehiclePlate: String(pa.vehicle_plate || ""),
        excludePreAnalysisId: id,
      });
      // Cache alerts back on pre_analyses
      try {
        await db.sql`
          UPDATE pre_analyses SET fraud_alerts_json = ${JSON.stringify(result.alerts)}::jsonb
          WHERE id = ${id}
        `;
      } catch {
        // ignore if column not yet migrated
      }
      return json({ antifraud: result });
    }

    // 6. TEAM RBAC & COLLECTOR COMMISSIONS (OWNER ONLY!)
    if (path === "/api/admin/team" && req.method === "GET") {
      const ownerErr = requireOwner(req);
      if (ownerErr) return ownerErr;

      const users = await db.sql<Record<string, unknown>>`
        SELECT
          u.id, u.name, u.email, u.role, u.commission_pct, u.active, u.created_at,
          COUNT(p.id)::int AS payments_recorded,
          COALESCE(SUM(p.amount), 0) AS total_recovered,
          COALESCE(SUM(p.commission_amount), 0) AS total_commission
        FROM admin_users u
        LEFT JOIN payments p ON p.recorded_by_user_id = u.id
        GROUP BY u.id
        ORDER BY u.role DESC, u.id ASC
      `;
      return json({ users });
    }

    if (path === "/api/admin/team" && req.method === "POST") {
      const ownerErr = requireOwner(req);
      if (ownerErr) return ownerErr;

      const body = await req.json().catch(() => ({}));
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "").trim();
      const role = body.role === "owner" ? "owner" : "operator";
      const commissionPct = Math.max(0, Math.min(30, toNum(body.commissionPct ?? 3)));

      if (!name || !email.includes("@") || password.length < 4) {
        return errorJson("Informe nome, e-mail válido e senha com ao menos 4 caracteres.", 400);
      }

      const [user] = await db.sql<Record<string, unknown>>`
        INSERT INTO admin_users (name, email, password, role, commission_pct, active)
        VALUES (${name}, ${email}, ${password}, ${role}, ${commissionPct}, TRUE)
        RETURNING id, name, email, role, commission_pct, active, created_at
      `;
      return json({ ok: true, user }, 201);
    }

    const teamItemMatch = path.match(/^\/api\/admin\/team\/(\d+)$/);
    if (teamItemMatch && req.method === "PUT") {
      const ownerErr = requireOwner(req);
      if (ownerErr) return ownerErr;
      const id = Number(teamItemMatch[1]);
      const body = await req.json().catch(() => ({}));
      const [user] = await db.sql<Record<string, unknown>>`
        UPDATE admin_users
        SET
          name = COALESCE(${body.name ?? null}, name),
          role = COALESCE(${body.role === "owner" || body.role === "operator" ? body.role : null}, role),
          commission_pct = COALESCE(${body.commissionPct !== undefined ? toNum(body.commissionPct) : null}, commission_pct),
          active = COALESCE(${body.active !== undefined ? Boolean(body.active) : null}, active),
          password = COALESCE(${body.password && String(body.password).trim().length >= 4 ? String(body.password).trim() : null}, password)
        WHERE id = ${id}
        RETURNING id, name, email, role, commission_pct, active, created_at
      `;
      if (!user) return errorJson("Usuário não encontrado.", 404);
      return json({ ok: true, user });
    }

    if (teamItemMatch && req.method === "DELETE") {
      const ownerErr = requireOwner(req);
      if (ownerErr) return ownerErr;
      const id = Number(teamItemMatch[1]);
      await db.sql`DELETE FROM admin_users WHERE id = ${id}`;
      return json({ ok: true });
    }

    return errorJson("Rota Enterprise não encontrada.", 404);
  } catch (err) {
    console.error("api-enterprise error:", err);
    return errorJson(`Erro interno Enterprise: ${formatDbError(err)}`, 500);
  }
};

export const config: Config = {
  path: [
    "/api/portal/:token/renegotiation/options",
    "/api/portal/:token/renegotiation/accept",
    "/api/admin/finance/dre",
    "/api/admin/enterprise-rules",
    "/api/admin/referrals",
    "/api/admin/referrals/:id/pay-bonus",
    "/api/admin/renegotiations",
    "/api/admin/renegotiations/:id/confirm",
    "/api/admin/renegotiations/:id/cancel",
    "/api/admin/antifraud/overview",
    "/api/admin/antifraud/blacklist",
    "/api/admin/antifraud/blacklist/:id",
    "/api/admin/antifraud/pre-analysis/:id",
    "/api/admin/team",
    "/api/admin/team/:id",
  ],
};
