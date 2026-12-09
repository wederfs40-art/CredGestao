import type { Config, Context } from "@netlify/functions";
import {
  errorJson,
  generateToken,
  getAdminActor,
  getDb,
  getEnv,
  getSiteOrigin,
  json,
  requireAdmin,
  requireOwner,
  signToken,
  toNum,
} from "./lib/db.ts";
import { syncOverdueStatuses } from "./lib/collections.ts";

export default async (req: Request, _context: Context) => {
  const url = new URL(req.url);
  const path = url.pathname;
  const db = getDb();

  try {
    // POST /api/admin/login (Supports Owner password-only login OR Team Operator email + password)
    if (path === "/api/admin/login" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "").trim();

      const [settingsRow] = await db.sql<{ value: { adminPassword?: string; companyName?: string; logoDataUrl?: string; ownerName?: string } }>`
        SELECT value FROM app_settings WHERE key = 'general'
      `;

      // Team / Operator login via email + password
      if (email) {
        let userRow: Record<string, unknown> | undefined;
        try {
          const rows = await db.sql<Record<string, unknown>>`
            SELECT id, name, email, password, role, active FROM admin_users WHERE LOWER(email) = ${email} LIMIT 1
          `;
          userRow = rows[0];
        } catch {
          return errorJson("Módulo de equipe ainda não migrado. Execute as migrações do banco.", 400);
        }

        if (!userRow || !userRow.active || String(userRow.password) !== password) {
          return errorJson("E-mail ou senha do operador incorretos (ou conta desativada).", 401);
        }

        const adminRole = userRow.role === "owner" ? "owner" : "operator";
        const token = signToken({
          role: "admin",
          adminRole,
          userId: Number(userRow.id),
          userName: String(userRow.name),
        });
        return json({
          token,
          adminRole,
          userId: Number(userRow.id),
          userName: String(userRow.name),
          companyName: settingsRow?.value?.companyName || "CredGestão Crédito Pessoal",
          logoDataUrl: settingsRow?.value?.logoDataUrl || "",
        });
      }

      // Classic Owner login (password only)
      const envPassword = getEnv("ADMIN_PASSWORD");
      const expectedPassword = envPassword || settingsRow?.value?.adminPassword || "admin123";

      if (!password || password !== expectedPassword) {
        return errorJson("Senha administrativa incorreta.", 401);
      }

      const ownerName = settingsRow?.value?.ownerName || "Gestor (Dono)";
      const token = signToken({ role: "admin", adminRole: "owner", userName: ownerName });
      return json({
        token,
        adminRole: "owner",
        userId: null,
        userName: ownerName,
        companyName: settingsRow?.value?.companyName || "CredGestão Crédito Pessoal",
        logoDataUrl: settingsRow?.value?.logoDataUrl || "",
      });
    }

    // All other /api/admin/* endpoints require admin session
    const authErr = requireAdmin(req);
    if (authErr) return authErr;

    // GET /api/admin/me
    if (path === "/api/admin/me" && req.method === "GET") {
      const actor = getAdminActor(req);
      const [settingsRow] = await db.sql<{ value: Record<string, unknown> }>`
        SELECT value FROM app_settings WHERE key = 'general'
      `;
      return json({
        authenticated: true,
        adminRole: actor?.adminRole || "owner",
        userId: actor?.userId ?? null,
        userName: actor?.userName || String(settingsRow?.value?.ownerName || "Gestor de Crédito"),
        companyName: settingsRow?.value?.companyName || "CredGestão Crédito Pessoal",
        ownerName: settingsRow?.value?.ownerName || "Gestor de Crédito",
        logoDataUrl: String(settingsRow?.value?.logoDataUrl || ""),
      });
    }

    // GET /api/admin/dashboard
    if (path === "/api/admin/dashboard" && req.method === "GET") {
      await syncOverdueStatuses();

      const [portfolio] = await db.sql<Record<string, unknown>>`
        SELECT
          COUNT(*)::int AS total_contracts,
          COUNT(*) FILTER (WHERE status IN ('ativo', 'inadimplente'))::int AS active_contracts,
          COUNT(*) FILTER (WHERE status = 'quitado')::int AS closed_contracts,
          COUNT(*) FILTER (WHERE status = 'inadimplente')::int AS delinquent_contracts,
          COALESCE(SUM(principal_amount), 0) AS total_lent,
          COALESCE(SUM(principal_amount) FILTER (WHERE status IN ('ativo', 'inadimplente')), 0) AS active_principal
        FROM contracts
      `;

      const [instStats] = await db.sql<Record<string, unknown>>`
        SELECT
          COALESCE(SUM(total_amount - paid_amount) FILTER (WHERE status != 'pago'), 0) AS total_receivable,
          COALESCE(SUM(total_amount - paid_amount) FILTER (WHERE status = 'atrasado'), 0) AS total_overdue,
          COUNT(*) FILTER (WHERE status = 'atrasado')::int AS overdue_installments_count,
          COUNT(*) FILTER (WHERE status != 'pago' AND due_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 7)::int AS due_next_7_days_count
        FROM installments
      `;

      const [receivedMonth] = await db.sql<Record<string, unknown>>`
        SELECT
          COALESCE(SUM(amount), 0) AS received_this_month,
          COUNT(*)::int AS payments_this_month
        FROM payments
        WHERE date_trunc('month', payment_date) = date_trunc('month', CURRENT_DATE)
      `;

      const [clientStats] = await db.sql<Record<string, unknown>>`
        SELECT
          COUNT(*)::int AS total_clients,
          COALESCE(ROUND(AVG(score_auto)), 0)::int AS avg_score
        FROM clients
      `;

      const [preStats] = await db.sql<Record<string, unknown>>`
        SELECT
          COUNT(*)::int AS total_pre_analyses,
          COUNT(*) FILTER (WHERE status = 'nova')::int AS pending_pre_analyses
        FROM pre_analyses
      `;

      const upcomingInstallments = await db.sql<Record<string, unknown>>`
        SELECT
          i.id, i.installment_number, i.due_date::text AS due_date,
          i.total_amount, i.paid_amount, i.status,
          (CURRENT_DATE - i.due_date)::int AS days_overdue,
          c.id AS contract_id, c.contract_code,
          cl.id AS client_id, cl.full_name AS client_name, cl.phone AS client_phone
        FROM installments i
        JOIN contracts c ON c.id = i.contract_id
        JOIN clients cl ON cl.id = i.client_id
        WHERE i.status != 'pago'
        ORDER BY i.due_date ASC
        LIMIT 8
      `;

      const recentPreAnalyses = await db.sql<Record<string, unknown>>`
        SELECT
          id, protocol_code, full_name, requested_amount, preliminary_score,
          suggested_limit, verdict, status, created_at
        FROM pre_analyses
        ORDER BY created_at DESC
        LIMIT 5
      `;

      return json({
        kpis: {
          totalContracts: Number(portfolio?.total_contracts || 0),
          activeContracts: Number(portfolio?.active_contracts || 0),
          closedContracts: Number(portfolio?.closed_contracts || 0),
          delinquentContracts: Number(portfolio?.delinquent_contracts || 0),
          totalLent: toNum(portfolio?.total_lent),
          activePrincipal: toNum(portfolio?.active_principal),
          totalReceivable: toNum(instStats?.total_receivable),
          totalOverdue: toNum(instStats?.total_overdue),
          overdueInstallmentsCount: Number(instStats?.overdue_installments_count || 0),
          dueNext7DaysCount: Number(instStats?.due_next_7_days_count || 0),
          receivedThisMonth: toNum(receivedMonth?.received_this_month),
          paymentsThisMonth: Number(receivedMonth?.payments_this_month || 0),
          totalClients: Number(clientStats?.total_clients || 0),
          avgScore: Number(clientStats?.avg_score || 0),
          totalPreAnalyses: Number(preStats?.total_pre_analyses || 0),
          pendingPreAnalyses: Number(preStats?.pending_pre_analyses || 0),
        },
        upcomingInstallments,
        recentPreAnalyses,
        publicPreAnalysisUrl: `${getSiteOrigin(req)}/pre-analise`,
      });
    }

    // GET/PUT /api/admin/settings
    if (path === "/api/admin/settings") {
      if (req.method === "GET") {
        const rows = await db.sql<{ key: string; value: Record<string, unknown> }>`
          SELECT key, value FROM app_settings
        `;
        const map: Record<string, Record<string, unknown>> = {};
        for (const r of rows) map[r.key] = r.value;
        // Mask adminPassword in GET response
        const general = { ...(map.general || {}) };
        delete general.adminPassword;
        return json({
          general,
          whatsapp: map.whatsapp || { provider: "wa_link", autoEnabled: true },
          pix: map.pix || {
            provider: "chave_pix",
            pixKey: "credgestao@pix.com.br",
            merchantName: "CREDGESTAO CREDITO",
            merchantCity: "SAO PAULO",
            defaultLateFeePct: 2.0,
            defaultDailyInterestPct: 0.0333,
            webhookSecret: "credgestao-pix-hook",
          },
          creditAnalysis: map.credit_analysis || {
            bureauProvider: "simulacao",
            asaasApiKey: "",
            asaasSandbox: true,
            assertivaClientId: "",
            assertivaClientSecret: "",
            infosimplesToken: "",
            aiProvider: "gemini",
            geminiApiKey: "",
            openaiApiKey: "",
            autoRunOnSubmit: false,
            hardRuleMaxRestrictionsValue: 1500,
            hardRuleMinBureauScore: 350,
            hardRuleMaxIncomeDivergencePct: 25,
          },
          webhookUrl: `${getSiteOrigin(req)}/api/whatsapp-webhook`,
          pixWebhookUrl: `${getSiteOrigin(req)}/api/pix-webhook`,
        });
      }

      if (req.method === "PUT") {
        const ownerErr = requireOwner(req);
        if (ownerErr) return ownerErr;
        const body = await req.json();
        if (body.general) {
          const [existing] = await db.sql<{ value: Record<string, unknown> }>`
            SELECT value FROM app_settings WHERE key = 'general'
          `;
          const merged = {
            ...(existing?.value || {}),
            companyName: body.general.companyName ?? existing?.value?.companyName ?? "CredGestão",
            ownerName: body.general.ownerName ?? existing?.value?.ownerName ?? "Gestor",
            ownerPhone: body.general.ownerPhone ?? existing?.value?.ownerPhone ?? "",
            defaultInterestRate: toNum(body.general.defaultInterestRate ?? existing?.value?.defaultInterestRate ?? 5.5),
            logoDataUrl:
              body.general.logoDataUrl !== undefined
                ? String(body.general.logoDataUrl || "").slice(0, 450_000)
                : existing?.value?.logoDataUrl ?? "",
            privacyPolicyText:
              body.general.privacyPolicyText !== undefined
                ? String(body.general.privacyPolicyText || "")
                : existing?.value?.privacyPolicyText ?? "",
          } as Record<string, unknown>;
          if (body.general.newAdminPassword && String(body.general.newAdminPassword).trim().length >= 4) {
            merged.adminPassword = String(body.general.newAdminPassword).trim();
          }
          await db.sql`
            INSERT INTO app_settings (key, value, updated_at)
            VALUES ('general', ${JSON.stringify(merged)}::jsonb, NOW())
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
          `;
        }
        if (body.whatsapp) {
          await db.sql`
            INSERT INTO app_settings (key, value, updated_at)
            VALUES ('whatsapp', ${JSON.stringify(body.whatsapp)}::jsonb, NOW())
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
          `;
        }
        if (body.pix) {
          await db.sql`
            INSERT INTO app_settings (key, value, updated_at)
            VALUES ('pix', ${JSON.stringify(body.pix)}::jsonb, NOW())
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
          `;
        }
        if (body.creditAnalysis) {
          await db.sql`
            INSERT INTO app_settings (key, value, updated_at)
            VALUES ('credit_analysis', ${JSON.stringify(body.creditAnalysis)}::jsonb, NOW())
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
          `;
        }
        return json({ ok: true });
      }
    }

    // GET /api/admin/backup (Full operational data export — Owner Only / Wallet Shielding)
    if (path === "/api/admin/backup" && req.method === "GET") {
      const ownerErr = requireOwner(req);
      if (ownerErr) return ownerErr;
      const [
        settingsRows,
        clients,
        contracts,
        installments,
        payments,
        preAnalyses,
        invites,
        collectionRules,
        collectionLogs,
        scoreHistory,
        documents,
      ] = await Promise.all([
        db.sql<{ key: string; value: Record<string, unknown> }>`SELECT key, value FROM app_settings`,
        db.sql<Record<string, unknown>>`SELECT * FROM clients ORDER BY id ASC`,
        db.sql<Record<string, unknown>>`SELECT * FROM contracts ORDER BY id ASC`,
        db.sql<Record<string, unknown>>`SELECT * FROM installments ORDER BY id ASC`,
        db.sql<Record<string, unknown>>`SELECT * FROM payments ORDER BY id ASC`,
        db.sql<Record<string, unknown>>`SELECT * FROM pre_analyses ORDER BY id ASC`,
        db.sql<Record<string, unknown>>`SELECT * FROM pre_analysis_invites ORDER BY id ASC`,
        db.sql<Record<string, unknown>>`SELECT * FROM collection_rules ORDER BY sort_order ASC`,
        db.sql<Record<string, unknown>>`SELECT * FROM collection_logs ORDER BY id ASC`,
        db.sql<Record<string, unknown>>`SELECT * FROM score_history ORDER BY id ASC`,
        db.sql<Record<string, unknown>>`SELECT id, owner_type, owner_id, category, file_name, mime_type, file_size, uploaded_at FROM documents ORDER BY id ASC`,
      ]);

      let pixCharges: Record<string, unknown>[] = [];
      let creditChecks: Record<string, unknown>[] = [];
      try {
        pixCharges = await db.sql<Record<string, unknown>>`SELECT * FROM pix_charges ORDER BY id ASC`;
      } catch {
        // Optional before migration
      }
      try {
        creditChecks = await db.sql<Record<string, unknown>>`SELECT * FROM credit_checks ORDER BY id ASC`;
      } catch {
        // Optional before migration
      }

      const safeSettings: Record<string, unknown> = {};
      for (const s of settingsRows) {
        const clone = { ...(s.value || {}) };
        delete clone.adminPassword;
        safeSettings[s.key] = clone;
      }

      return json({
        exportedAt: new Date().toISOString(),
        platform: "CredGestão",
        counts: {
          clients: clients.length,
          contracts: contracts.length,
          installments: installments.length,
          payments: payments.length,
          preAnalyses: preAnalyses.length,
          collectionLogs: collectionLogs.length,
          documents: documents.length,
        },
        data: {
          settings: safeSettings,
          clients,
          contracts,
          installments,
          payments,
          preAnalyses,
          invites,
          collectionRules,
          collectionLogs,
          scoreHistory,
          documents,
          pixCharges,
          creditChecks,
        },
      });
    }

    // POST /api/admin/clear-demo-data (Owner Only — wipe demo records while preserving settings & rules)
    if (path === "/api/admin/clear-demo-data" && req.method === "POST") {
      const ownerErr = requireOwner(req);
      if (ownerErr) return ownerErr;
      const body = await req.json().catch(() => ({}));
      if (String(body.confirmText || "").trim().toUpperCase() !== "LIMPAR") {
        return errorJson('Para confirmar a limpeza, digite exatamente "LIMPAR".', 400);
      }

      // Delete operational tables in FK-safe order; preserve app_settings and collection_rules
      try {
        await db.sql`DELETE FROM credit_checks`;
      } catch {
        // ignore if table not yet migrated
      }
      try {
        await db.sql`DELETE FROM pix_charges`;
      } catch {
        // ignore if table not yet migrated
      }
      await db.sql`DELETE FROM collection_logs`;
      await db.sql`DELETE FROM payments`;
      await db.sql`DELETE FROM installments`;
      await db.sql`DELETE FROM score_history`;
      await db.sql`DELETE FROM contracts`;
      await db.sql`DELETE FROM documents`;
      await db.sql`DELETE FROM clients`;
      await db.sql`DELETE FROM pre_analyses`;
      await db.sql`DELETE FROM pre_analysis_invites`;

      return json({
        ok: true,
        message:
          "Todos os clientes, contratos, parcelas, pré-análises e históricos de demonstração foram removidos. Configurações da empresa e régua de cobrança foram mantidas.",
      });
    }

    // GET/POST /api/admin/invites (Individual pre-analysis links for leads)
    if (path === "/api/admin/invites") {
      if (req.method === "GET") {
        const invites = await db.sql<Record<string, unknown>>`
          SELECT * FROM pre_analysis_invites ORDER BY created_at DESC LIMIT 50
        `;
        const origin = getSiteOrigin(req);
        return json({
          invites: invites.map((inv) => ({
            ...inv,
            url: `${origin}/pre-analise/${inv.token}`,
          })),
        });
      }
      if (req.method === "POST") {
        const body = await req.json();
        const token = generateToken("conv");
        const [invite] = await db.sql<Record<string, unknown>>`
          INSERT INTO pre_analysis_invites (token, lead_name, lead_phone, notes)
          VALUES (${token}, ${body.leadName || null}, ${body.leadPhone || null}, ${body.notes || null})
          RETURNING *
        `;
        return json(
          {
            invite: {
              ...invite,
              url: `${getSiteOrigin(req)}/pre-analise/${token}`,
            },
          },
          201
        );
      }
    }

    return errorJson("Rota administrativa não encontrada.", 404);
  } catch (err) {
    console.error("api-admin error:", err);
    return errorJson(`Erro interno: ${err instanceof Error ? err.message : String(err)}`, 500);
  }
};

export const config: Config = {
  path: [
    "/api/admin/login",
    "/api/admin/me",
    "/api/admin/dashboard",
    "/api/admin/settings",
    "/api/admin/invites",
    "/api/admin/backup",
    "/api/admin/clear-demo-data",
  ],
};
