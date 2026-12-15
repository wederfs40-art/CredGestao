import type { Config, Context } from "@netlify/functions";
import { createHash } from "node:crypto";
import {
  errorJson,
  getDb,
  json,
  normalizeCpf,
  signToken,
  toNum,
  verifyClientSession,
} from "./lib/db.ts";
import { syncOverdueStatuses } from "./lib/collections.ts";
import { calculateLateCharges, getPixConfig } from "./lib/fintech.ts";

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  const path = url.pathname;
  const accessToken = String(context.params?.token || "").trim();
  if (!accessToken) return errorJson("Link do cliente inválido.", 400);

  const db = getDb();

  try {
    // GET /api/portal/:token/info
    if (path.endsWith("/info") && req.method === "GET") {
      const [client] = await db.sql<{ id: number; full_name: string }>`
        SELECT id, full_name FROM clients WHERE access_token = ${accessToken}
      `;
      if (!client) return errorJson("Área do cliente não encontrada. Verifique o link recebido.", 404);

      const [settingsRow] = await db.sql<{ value: { companyName?: string; ownerPhone?: string; logoDataUrl?: string } }>`
        SELECT value FROM app_settings WHERE key = 'general'
      `;

      const firstName = String(client.full_name).split(" ")[0];
      return json({
        firstName,
        companyName: settingsRow?.value?.companyName || "CredGestão Crédito Pessoal",
        ownerPhone: settingsRow?.value?.ownerPhone || "",
        logoDataUrl: settingsRow?.value?.logoDataUrl || "",
      });
    }

    // POST /api/portal/:token/login
    if (path.endsWith("/login") && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const cpfInput = normalizeCpf(String(body.cpf || ""));
      const pinInput = String(body.pin || "").trim();

      const [client] = await db.sql<{ id: number; cpf: string; access_pin: string; full_name: string }>`
        SELECT id, cpf, access_pin, full_name FROM clients WHERE access_token = ${accessToken}
      `;
      if (!client) return errorJson("Link de cliente não encontrado.", 404);

      if (normalizeCpf(client.cpf) !== cpfInput || client.access_pin !== pinInput) {
        return errorJson("CPF ou código PIN incorretos. Confira os dados enviados pelo gestor.", 401);
      }

      const sessionToken = signToken(
        { role: "client", clientId: client.id, accessToken },
        60 * 60 * 24 * 3
      );

      return json({
        token: sessionToken,
        clientName: client.full_name,
      });
    }

    // POST /api/portal/:token/contracts/:contractId/sign (Electronic Contract Signature)
    if (path.endsWith("/sign") && context.params?.contractId && req.method === "POST") {
      const session = verifyClientSession(req, accessToken);
      if (session instanceof Response) return session;

      const contractId = Number(context.params.contractId);
      const body = await req.json().catch(() => ({}));
      const signatureDataUrl = String(body.signatureDataUrl || "");
      const acceptedTerms = Boolean(body.acceptedTerms);

      if (!acceptedTerms) {
        return errorJson("É necessário confirmar que leu e concorda com os termos do contrato.", 400);
      }
      if (!signatureDataUrl.startsWith("data:image/png;base64,") || signatureDataUrl.length < 200) {
        return errorJson("Desenhe sua assinatura na tela antes de confirmar.", 400);
      }
      if (signatureDataUrl.length > 500_000) {
        return errorJson("Imagem da assinatura excede o limite permitido.", 400);
      }

      const [contract] = await db.sql<Record<string, unknown>>`
        SELECT c.*, cl.cpf, cl.full_name
        FROM contracts c
        JOIN clients cl ON cl.id = c.client_id
        WHERE c.id = ${contractId} AND c.client_id = ${session.clientId}
      `;
      if (!contract) return errorJson("Contrato não encontrado para este cliente.", 404);
      if (contract.signed_at) return errorJson("Este contrato já foi assinado digitalmente.", 400);

      const signedIso = new Date().toISOString();
      const clientIp = context.ip || req.headers.get("x-forwarded-for") || "0.0.0.0";
      const userAgent = (req.headers.get("user-agent") || "unknown").slice(0, 220);
      const uaLower = userAgent.toLowerCase();
      const platform = uaLower.includes("android")
        ? "android"
        : uaLower.includes("iphone") || uaLower.includes("ipad")
        ? "ios"
        : uaLower.includes("windows")
        ? "windows"
        : uaLower.includes("mac os")
        ? "macos"
        : "web";
      const deviceHint = String(body.deviceLabel || "").trim() || userAgent.slice(0, 72);
      const paymentAuthorizationMode = String(body.paymentAuthorizationMode || "PIX").trim();

      const digestInput = [
        contract.contract_code,
        contract.cpf,
        contract.principal_amount,
        contract.interest_rate_monthly,
        contract.term_months,
        contract.modality,
        signedIso,
        clientIp,
      ].join("|");
      const signatureHash = createHash("sha256").update(digestInput).digest("hex").toUpperCase();

      const termCode = `TERM-${String(contract.contract_code)}-${signedIso.replace(/\D/g, "").slice(0, 14)}`;
      const termHash = createHash("sha256")
        .update(`${termCode}|${contract.contract_code}|${contract.cpf}|${paymentAuthorizationMode}|${signedIso}|${clientIp}`)
        .digest("hex")
        .toUpperCase();

      await db.sql`
        UPDATE contracts
        SET
          signed_at = ${signedIso}::timestamptz,
          signature_data_url = ${signatureDataUrl},
          signature_ip = ${clientIp},
          signature_user_agent = ${userAgent},
          signature_hash = ${signatureHash},
          updated_at = NOW()
        WHERE id = ${contractId}
      `;

      // Persist extended forensic & authorization term fields (available after migration 9)
      try {
        await db.sql`
          UPDATE contracts
          SET
            signature_platform = ${platform},
            signature_device = ${deviceHint},
            authorization_term_code = ${termCode},
            authorization_term_hash = ${termHash},
            payment_authorization_mode = ${paymentAuthorizationMode}
          WHERE id = ${contractId}
        `;
      } catch {
        // Optional before migration 20261209120000
      }

      return json({
        ok: true,
        signedAt: signedIso,
        signatureIp: clientIp,
        signatureHash,
        signaturePlatform: platform,
        signatureDevice: deviceHint,
        authorizationTermCode: termCode,
        authorizationTermHash: termHash,
      });
    }

    // GET /api/portal/:token/data
    if (path.endsWith("/data") && req.method === "GET") {
      const session = verifyClientSession(req, accessToken);
      if (session instanceof Response) return session;

      await syncOverdueStatuses();
      const pixConfig = await getPixConfig();

      const clientId = session.clientId;
      let client: Record<string, unknown> | undefined;
      try {
        const [cRow] = await db.sql<Record<string, unknown>>`
          SELECT id, full_name, cpf, phone, email, address, created_at
          FROM clients
          WHERE id = ${clientId} AND access_token = ${accessToken}
        `;
        client = cRow;
      } catch {
        const [cRow] = await db.sql<Record<string, unknown>>`
          SELECT id, full_name, cpf, phone, address, created_at
          FROM clients
          WHERE id = ${clientId} AND access_token = ${accessToken}
        `;
        client = cRow;
      }
      if (!client) return errorJson("Cliente não encontrado.", 404);

      const [settingsRow] = await db.sql<{ value: { companyName?: string; ownerName?: string; ownerPhone?: string; logoDataUrl?: string } }>`
        SELECT value FROM app_settings WHERE key = 'general'
      `;

      const contracts = await db.sql<Record<string, unknown>>`
        SELECT * FROM contracts WHERE client_id = ${clientId} ORDER BY created_at DESC
      `;

      const installmentsRaw = await db.sql<Record<string, unknown>>`
        SELECT
          i.*,
          i.due_date::text AS due_date_str,
          (CURRENT_DATE - i.due_date)::int AS days_overdue,
          c.contract_code,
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
        SELECT
          p.*,
          p.payment_date::text AS payment_date_str,
          c.contract_code,
          i.installment_number
        FROM payments p
        JOIN contracts c ON c.id = p.contract_id
        JOIN installments i ON i.id = p.installment_id
        WHERE p.client_id = ${clientId}
        ORDER BY p.payment_date DESC, p.created_at DESC
      `;

      const documents = await db.sql<Record<string, unknown>>`
        SELECT id, owner_type, owner_id, category, file_name, mime_type, file_size, uploaded_at
        FROM documents
        WHERE (owner_type = 'client' AND owner_id = ${clientId})
           OR (owner_type = 'contract' AND owner_id IN (SELECT id FROM contracts WHERE client_id = ${clientId}))
        ORDER BY uploaded_at DESC
      `;

      const enrichedContracts: Array<Record<string, unknown>> = contracts.map((c) => {
        const cInsts = installments.filter((i) => Number(i.contract_id) === Number(c.id));
        const balanceDue = cInsts
          .filter((i) => i.status !== "pago")
          .reduce((acc, i) => acc + toNum(i.updated_total_due), 0);
        const totalLateCharges = cInsts
          .filter((i) => i.status !== "pago")
          .reduce((acc, i) => acc + toNum(i.late_fee_amount) + toNum(i.late_interest_amount), 0);
        const totalPaid = cInsts.reduce((acc, i) => acc + toNum(i.paid_amount), 0);
        const totalInterest = cInsts.reduce((acc, i) => acc + toNum(i.interest_part), 0);
        const totalWithInterest = cInsts.reduce((acc, i) => acc + toNum(i.total_amount), 0);

        return {
          ...c,
          balance_due: Math.round(balanceDue * 100) / 100,
          total_late_charges: Math.round(totalLateCharges * 100) / 100,
          total_paid: Math.round(totalPaid * 100) / 100,
          total_interest: Math.round(totalInterest * 100) / 100,
          total_with_interest: Math.round(totalWithInterest * 100) / 100,
          paid_count: cInsts.filter((i) => i.status === "pago").length,
          overdue_count: cInsts.filter((i) => i.status === "atrasado").length,
          pending_count: cInsts.filter((i) => i.status === "pendente" || i.status === "parcial").length,
          installments: cInsts,
        };
      });

      const totalOriginal = enrichedContracts.reduce((a, c) => a + toNum(c.principal_amount), 0);
      const totalBalanceDue = enrichedContracts
        .filter((c) => c.status !== "quitado" && c.status !== "cancelado")
        .reduce((a, c) => a + toNum(c.balance_due), 0);
      const totalPaidAll = enrichedContracts.reduce((a, c) => a + toNum(c.total_paid), 0);

      const upcomingInstallments = installments.filter((i) => i.status !== "pago");

      // Viral Referral Program ("Indique e Ganhe") for eligible good payers
      let referralInfo: Record<string, unknown> | null = null;
      try {
        const [rulesRow] = await db.sql<{
          value: {
            referralEnabled?: boolean;
            referralMinScore?: number;
            referralBonusAmount?: number;
            referralLimitBoost?: number;
          };
        }>`SELECT value FROM app_settings WHERE key = 'enterprise_rules'`;
        const rules = rulesRow?.value || {};
        const enabled = rules.referralEnabled !== false;
        const minScore = Number(rules.referralMinScore ?? 650);
        const bonusAmount = toNum(rules.referralBonusAmount ?? 100);
        const limitBoost = toNum(rules.referralLimitBoost ?? 500);
        const clientScore = Number(client.score_auto || 0);
        const hasOverdue = installments.some((i) => i.status === "atrasado");

        if (enabled) {
          let code = String(client.referral_code || "");
          if (!code && clientScore >= minScore) {
            code = `${String(client.full_name || "VIP")
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/[^A-Za-z]/g, "")
              .toUpperCase()
              .slice(0, 6) || "VIP"}${clientId}${Math.floor(10 + Math.random() * 89)}`;
            await db.sql`UPDATE clients SET referral_code = ${code} WHERE id = ${clientId}`;
          }
          const [refStats] = await db.sql<{ total: number; converted: number }>`
            SELECT
              COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status IN ('convertido', 'bonus_pago'))::int AS converted
            FROM referrals WHERE referrer_client_id = ${clientId}
          `;
          referralInfo = {
            enabled: true,
            eligible: clientScore >= minScore && !hasOverdue,
            minScore,
            clientScore,
            code,
            shareUrl: code ? `${url.origin}/pre-analise?ref=${encodeURIComponent(code)}` : "",
            bonusAmount,
            limitBoost,
            bonusBalance: toNum(client.referral_bonus_balance || 0),
            totalReferrals: Number(refStats?.total || 0),
            convertedReferrals: Number(refStats?.converted || 0),
          };
        }
      } catch {
        // Optional before migration 20261209100000
      }

      return json({
        company: {
          companyName: settingsRow?.value?.companyName || "CredGestão Crédito Pessoal",
          ownerName: settingsRow?.value?.ownerName || "Gestor de Crédito",
          ownerPhone: settingsRow?.value?.ownerPhone || "",
          logoDataUrl: settingsRow?.value?.logoDataUrl || "",
        },
        client,
        summary: {
          totalOriginal: Math.round(totalOriginal * 100) / 100,
          totalBalanceDue: Math.round(totalBalanceDue * 100) / 100,
          totalPaidAll: Math.round(totalPaidAll * 100) / 100,
          activeContractsCount: enrichedContracts.filter((c) => c.status === "ativo" || c.status === "inadimplente").length,
          closedContractsCount: enrichedContracts.filter((c) => c.status === "quitado").length,
          overdueInstallmentsCount: installments.filter((i) => i.status === "atrasado").length,
          paidInstallmentsCount: installments.filter((i) => i.status === "pago").length,
          pendingInstallmentsCount: installments.filter((i) => i.status === "pendente" || i.status === "parcial").length,
          nextDueInstallment: upcomingInstallments[0] || null,
        },
        contracts: enrichedContracts,
        upcomingInstallments,
        payments,
        documents,
        referral: referralInfo,
      });
    }

    return errorJson("Rota do portal não encontrada.", 404);
  } catch (err) {
    console.error("api-portal error:", err);
    return errorJson(`Erro interno: ${err instanceof Error ? err.message : String(err)}`, 500);
  }
};

export const config: Config = {
  path: [
    "/api/portal/:token/info",
    "/api/portal/:token/login",
    "/api/portal/:token/data",
    "/api/portal/:token/contracts/:contractId/sign",
  ],
};
