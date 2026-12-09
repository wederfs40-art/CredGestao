import type { Config, Context } from "@netlify/functions";
import {
  errorJson,
  formatCpf,
  formatDbError,
  generatePin,
  generateReferralCode,
  generateToken,
  getDb,
  getSiteOrigin,
  json,
  normalizeCpf,
  requireAdmin,
  toNum,
} from "./lib/db.ts";
import {
  classifyScore,
  evaluatePreAnalysis,
  generateInstallmentSchedule,
  recalculateClientScore,
} from "./lib/scoring.ts";
import { notifyAdminNewPreAnalysis } from "./lib/collections.ts";
import { runInternalAntifraudCheck } from "./lib/antifraud.ts";

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  const path = url.pathname;
  const db = getDb();

  try {
    // PUBLIC: GET /api/public/invite/:token
    if (path.startsWith("/api/public/invite/") && req.method === "GET") {
      const token = context.params?.token;
      if (!token) return errorJson("Token inválido", 400);
      const [invite] = await db.sql<Record<string, unknown>>`
        SELECT token, lead_name, lead_phone, status, created_at
        FROM pre_analysis_invites
        WHERE token = ${token}
      `;
      if (!invite) return errorJson("Link de convite não encontrado.", 404);

      const [settingsRow] = await db.sql<{
        value: { companyName?: string; logoDataUrl?: string; privacyPolicyText?: string };
      }>`
        SELECT value FROM app_settings WHERE key = 'general'
      `;
      return json({
        invite,
        companyName: settingsRow?.value?.companyName || "CredGestão Crédito Pessoal",
        logoDataUrl: settingsRow?.value?.logoDataUrl || "",
        privacyPolicyText: settingsRow?.value?.privacyPolicyText || "",
      });
    }

    // PUBLIC: GET /api/public/pre-analysis (brand metadata)
    if (path === "/api/public/pre-analysis" && req.method === "GET") {
      const [settingsRow] = await db.sql<{
        value: {
          companyName?: string;
          ownerPhone?: string;
          logoDataUrl?: string;
          privacyPolicyText?: string;
        };
      }>`
        SELECT value FROM app_settings WHERE key = 'general'
      `;
      return json({
        companyName: settingsRow?.value?.companyName || "CredGestão Crédito Pessoal",
        ownerPhone: settingsRow?.value?.ownerPhone || "",
        logoDataUrl: settingsRow?.value?.logoDataUrl || "",
        privacyPolicyText: settingsRow?.value?.privacyPolicyText || "",
      });
    }

    // PUBLIC: POST /api/public/pre-analysis (submit lead form + auto underwriting report)
    if (path === "/api/public/pre-analysis" && req.method === "POST") {
      const body = await req.json();
      const fullName = String(body.fullName || "").trim();
      const cpfRaw = String(body.cpf || "").trim();
      const phone = String(body.phone || "").trim();
      const address = String(body.address || "").trim();

      if (!fullName || normalizeCpf(cpfRaw).length < 11 || !phone || !address) {
        return errorJson("Preencha corretamente Nome completo, CPF (11 dígitos), Telefone e Endereço.", 400);
      }
      if (!body.lgpdAccepted) {
        return errorJson(
          "É obrigatório ler e concordar com o Termo de Consentimento e Política de Privacidade (LGPD) antes de enviar.",
          400
        );
      }

      // Internal Antifraud Radar cross-check (Blacklist + phone/address/plate links)
      const antifraud = await runInternalAntifraudCheck({
        cpf: cpfRaw,
        phone,
        address,
        cep: String(body.cep || ""),
        vehiclePlate: String(body.vehiclePlate || ""),
      });
      if (antifraud.blocked) {
        return errorJson(
          antifraud.blockReason ||
            "Não foi possível concluir o envio automático. Entre em contato com o atendimento.",
          403
        );
      }

      const lgpdIp =
        context.ip ||
        req.headers.get("x-nf-client-connection-ip") ||
        req.headers.get("x-forwarded-for") ||
        "0.0.0.0";

      const uploadedDocumentIds: number[] = Array.isArray(body.documentIds)
        ? body.documentIds.map((x: unknown) => Number(x)).filter((n: number) => Number.isFinite(n) && n > 0)
        : [];

      const evaluation = evaluatePreAnalysis({
        monthlyIncome: toNum(body.monthlyIncome),
        otherIncome: toNum(body.otherIncome),
        existingLoansMonthly: toNum(body.existingLoansMonthly),
        existingFinancingMonthly: toNum(body.existingFinancingMonthly),
        monthlyExpenses: toNum(body.monthlyExpenses),
        statedPaymentCapacity: toNum(body.statedPaymentCapacity),
        employmentMonths: Math.max(0, Math.round(toNum(body.employmentMonths))),
        employmentType: String(body.employmentType || ""),
        hasVehicle: Boolean(body.hasVehicle),
        hasProperty: Boolean(body.hasProperty),
        hasGoldOrOther: Boolean(body.hasGoldOrOther),
        collateralDescription: String(body.collateralDescription || ""),
        collateralEstimatedValue: toNum(body.collateralEstimatedValue),
        collateralPaidOffAndOwned: Boolean(body.collateralPaidOffAndOwned),
        requestedAmount: toNum(body.requestedAmount),
        desiredPayoffMonths: Math.max(1, Math.round(toNum(body.desiredPayoffMonths) || 6)),
        desiredMonthlyPayment: toNum(body.desiredMonthlyPayment),
        preferredModality: body.preferredModality === "juros_mensais" ? "juros_mensais" : "amortizacao",
        documentsCount: uploadedDocumentIds.length,
      });

      const hasKycSelfie = Boolean(body.kycVerified);
      if (hasKycSelfie) {
        evaluation.preliminaryScore = Math.min(1000, evaluation.preliminaryScore + 25);
        evaluation.report.pontosPositivos.unshift(
          "Verificação de identidade (KYC) realizada com envio de selfie."
        );
      }

      const protocolCode = `PRE-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      let created: Record<string, unknown> | undefined;
      try {
        const rows = await db.sql<Record<string, unknown>>`
          INSERT INTO pre_analyses (
            protocol_code, invite_token,
            full_name, cpf, birth_date, phone, email, cep, address, kyc_verified,
            lgpd_accepted, lgpd_accepted_at, lgpd_ip,
            work_location, company_name, profession, employment_time, employment_months, employment_type,
            monthly_income, other_income,
            existing_loans, existing_loans_monthly, existing_financing, existing_financing_monthly,
            monthly_expenses, stated_payment_capacity,
            has_vehicle, vehicle_plate, has_property, has_gold_or_other, collateral_description, collateral_estimated_value, collateral_paid_off_and_owned,
            requested_amount, loan_purpose, desired_holding_period, desired_payoff_months, desired_monthly_payment, preferred_modality,
            preliminary_score, suggested_limit, verdict, income_commitment_pct, estimated_payment_capacity, report_json, status
          ) VALUES (
            ${protocolCode}, ${body.inviteToken || null},
            ${fullName}, ${formatCpf(cpfRaw)}, ${body.birthDate || null}, ${phone}, ${body.email ? String(body.email).trim().toLowerCase() : null}, ${body.cep || null}, ${address}, ${hasKycSelfie},
            TRUE, NOW(), ${String(lgpdIp).slice(0, 80)},
            ${body.workLocation || null}, ${body.companyName || null}, ${body.profession || null},
            ${body.employmentTime || null}, ${Math.max(0, Math.round(toNum(body.employmentMonths)))}, ${body.employmentType || null},
            ${toNum(body.monthlyIncome)}, ${toNum(body.otherIncome)},
            ${body.existingLoans || null}, ${toNum(body.existingLoansMonthly)}, ${body.existingFinancing || null}, ${toNum(body.existingFinancingMonthly)},
            ${toNum(body.monthlyExpenses)}, ${toNum(body.statedPaymentCapacity)},
            ${Boolean(body.hasVehicle)}, ${body.vehiclePlate ? String(body.vehiclePlate).trim().toUpperCase() : null}, ${Boolean(body.hasProperty)}, ${Boolean(body.hasGoldOrOther)},
            ${body.collateralDescription || null}, ${toNum(body.collateralEstimatedValue)}, ${Boolean(body.collateralPaidOffAndOwned)},
            ${toNum(body.requestedAmount)}, ${body.loanPurpose || null}, ${body.desiredHoldingPeriod || null},
            ${Math.max(1, Math.round(toNum(body.desiredPayoffMonths) || 6))}, ${toNum(body.desiredMonthlyPayment)},
            ${body.preferredModality === "juros_mensais" ? "juros_mensais" : "amortizacao"},
            ${evaluation.preliminaryScore}, ${evaluation.suggestedLimit}, ${evaluation.verdict},
            ${evaluation.incomeCommitmentPct}, ${evaluation.estimatedPaymentCapacity}, ${JSON.stringify(evaluation.report)}::jsonb,
            'nova'
          )
          RETURNING id, protocol_code, full_name, created_at
        `;
        created = rows[0];
      } catch (insertErr: any) {
        const pgCode = insertErr?.cause?.code || insertErr?.code;
        if (pgCode !== "42703") throw insertErr;
        // Fallback for databases that have not applied newer migrations yet
        const rows = await db.sql<Record<string, unknown>>`
          INSERT INTO pre_analyses (
            protocol_code, invite_token,
            full_name, cpf, birth_date, phone, address,
            work_location, company_name, profession, employment_time, employment_months, employment_type,
            monthly_income, other_income,
            existing_loans, existing_loans_monthly, existing_financing, existing_financing_monthly,
            monthly_expenses, stated_payment_capacity,
            has_vehicle, has_property, has_gold_or_other, collateral_description, collateral_estimated_value, collateral_paid_off_and_owned,
            requested_amount, loan_purpose, desired_holding_period, desired_payoff_months, desired_monthly_payment, preferred_modality,
            preliminary_score, suggested_limit, verdict, income_commitment_pct, estimated_payment_capacity, report_json, status
          ) VALUES (
            ${protocolCode}, ${body.inviteToken || null},
            ${fullName}, ${formatCpf(cpfRaw)}, ${body.birthDate || null}, ${phone}, ${address},
            ${body.workLocation || null}, ${body.companyName || null}, ${body.profession || null},
            ${body.employmentTime || null}, ${Math.max(0, Math.round(toNum(body.employmentMonths)))}, ${body.employmentType || null},
            ${toNum(body.monthlyIncome)}, ${toNum(body.otherIncome)},
            ${body.existingLoans || null}, ${toNum(body.existingLoansMonthly)}, ${body.existingFinancing || null}, ${toNum(body.existingFinancingMonthly)},
            ${toNum(body.monthlyExpenses)}, ${toNum(body.statedPaymentCapacity)},
            ${Boolean(body.hasVehicle)}, ${Boolean(body.hasProperty)}, ${Boolean(body.hasGoldOrOther)},
            ${body.collateralDescription || null}, ${toNum(body.collateralEstimatedValue)}, ${Boolean(body.collateralPaidOffAndOwned)},
            ${toNum(body.requestedAmount)}, ${body.loanPurpose || null}, ${body.desiredHoldingPeriod || null},
            ${Math.max(1, Math.round(toNum(body.desiredPayoffMonths) || 6))}, ${toNum(body.desiredMonthlyPayment)},
            ${body.preferredModality === "juros_mensais" ? "juros_mensais" : "amortizacao"},
            ${evaluation.preliminaryScore}, ${evaluation.suggestedLimit}, ${evaluation.verdict},
            ${evaluation.incomeCommitmentPct}, ${evaluation.estimatedPaymentCapacity}, ${JSON.stringify(evaluation.report)}::jsonb,
            'nova'
          )
          RETURNING id, protocol_code, full_name, created_at
        `;
        created = rows[0];
      }
      if (!created) return errorJson("Não foi possível salvar a pré-análise.", 500);

      // Save Antifraud Radar alerts & Viral Referral attribution (safe if migration 20261209100000 applied)
      try {
        const refCode = String(body.referralCode || "").trim().toUpperCase();
        let referrerId: number | null = null;
        if (refCode) {
          const [refClient] = await db.sql<{ id: number }>`
            SELECT id FROM clients WHERE UPPER(referral_code) = ${refCode} LIMIT 1
          `;
          if (refClient?.id) {
            referrerId = Number(refClient.id);
            const [rulesRow] = await db.sql<{ value: { referralBonusAmount?: number; referralLimitBoost?: number } }>`
              SELECT value FROM app_settings WHERE key = 'enterprise_rules'
            `;
            const bonusAmt = toNum(rulesRow?.value?.referralBonusAmount ?? 100);
            const boostAmt = toNum(rulesRow?.value?.referralLimitBoost ?? 500);
            await db.sql`
              INSERT INTO referrals (
                referrer_client_id, pre_analysis_id, referral_code,
                referred_name, referred_cpf, status, bonus_amount, limit_boost_amount
              ) VALUES (
                ${referrerId}, ${Number(created.id)}, ${refCode},
                ${fullName}, ${formatCpf(cpfRaw)}, 'pendente', ${bonusAmt}, ${boostAmt}
              )
            `;
          }
        }
        await db.sql`
          UPDATE pre_analyses
          SET fraud_alerts_json = ${JSON.stringify(antifraud.alerts)}::jsonb,
              referred_by_code = ${refCode || null},
              referred_by_client_id = ${referrerId}
          WHERE id = ${Number(created.id)}
        `;
      } catch {
        // Optional before migration 20261209100000
      }

      // Attach any pre-uploaded documents to this pre_analysis id
      if (uploadedDocumentIds.length > 0 && created?.id) {
        for (const docId of uploadedDocumentIds) {
          await db.sql`
            UPDATE documents
            SET owner_type = 'pre_analysis', owner_id = ${Number(created.id)}
            WHERE id = ${docId} AND owner_type = 'pending_pre_analysis'
          `;
        }
      }

      if (body.inviteToken) {
        await db.sql`
          UPDATE pre_analysis_invites
          SET status = 'preenchido', used_at = NOW()
          WHERE token = ${String(body.inviteToken)}
        `;
      }

      // Notify manager on WhatsApp (when API provider is enabled)
      await notifyAdminNewPreAnalysis(getSiteOrigin(req), {
        protocolCode: String(created.protocol_code),
        fullName,
        phone,
        requestedAmount: toNum(body.requestedAmount),
        preliminaryScore: evaluation.preliminaryScore,
        verdict: evaluation.verdict,
      });

      return json(
        {
          ok: true,
          protocolCode: created.protocol_code,
          message: "Sua ficha de pré-análise foi enviada com sucesso! Em breve entraremos em contato.",
        },
        201
      );
    }

    // ADMIN ROUTES below
    const authErr = requireAdmin(req);
    if (authErr) return authErr;

    // GET /api/admin/pre-analyses
    if (path === "/api/admin/pre-analyses" && req.method === "GET") {
      const items = await db.sql<Record<string, unknown>>`
        SELECT
          p.*,
          (SELECT COUNT(*)::int FROM documents d WHERE d.owner_type = 'pre_analysis' AND d.owner_id = p.id) AS documents_count
        FROM pre_analyses p
        ORDER BY p.created_at DESC
      `;
      return json({
        preAnalyses: items,
        publicFormUrl: `${getSiteOrigin(req)}/pre-analise`,
      });
    }

    // GET /api/admin/pre-analyses/:id
    if (context.params?.id && !path.endsWith("/decide") && req.method === "GET") {
      const id = Number(context.params.id);
      const [item] = await db.sql<Record<string, unknown>>`
        SELECT * FROM pre_analyses WHERE id = ${id}
      `;
      if (!item) return errorJson("Pré-análise não encontrada.", 404);

      const documents = await db.sql<Record<string, unknown>>`
        SELECT id, category, file_name, mime_type, file_size, uploaded_at
        FROM documents
        WHERE owner_type = 'pre_analysis' AND owner_id = ${id}
        ORDER BY uploaded_at ASC
      `;

      let checks: Record<string, unknown>[] = [];
      try {
        checks = await db.sql<Record<string, unknown>>`
          SELECT * FROM credit_checks
          WHERE pre_analysis_id = ${id}
          ORDER BY created_at DESC
        `;
      } catch {
        // Table may not exist yet before migration runs
      }

      return json({ preAnalysis: item, documents, checks });
    }

    // POST /api/admin/pre-analyses/:id/decide
    if (context.params?.id && path.endsWith("/decide") && req.method === "POST") {
      const id = Number(context.params.id);
      const body = await req.json();
      const decision = String(body.decision || "");
      const adminNotes = String(body.adminNotes || "");

      const [pre] = await db.sql<Record<string, unknown>>`
        SELECT * FROM pre_analyses WHERE id = ${id}
      `;
      if (!pre) return errorJson("Pré-análise não encontrada.", 404);

      if (decision === "recusada" || decision === "em_analise") {
        await db.sql`
          UPDATE pre_analyses
          SET status = ${decision}, admin_notes = ${adminNotes}, updated_at = NOW()
          WHERE id = ${id}
        `;
        return json({ ok: true, status: decision });
      }

      if (decision === "aprovada") {
        // Create or reuse client by CPF
        const formattedCpf = formatCpf(String(pre.cpf));
        let [client] = await db.sql<Record<string, unknown>>`
          SELECT * FROM clients WHERE cpf = ${formattedCpf}
        `;

        if (!client) {
          const accessToken = generateToken("cli");
          const accessPin = generatePin();
          const initialScore = Number(pre.preliminary_score || 550);
          const initialClass = classifyScore(initialScore);
          const existingDebt = toNum(pre.existing_loans_monthly) + toNum(pre.existing_financing_monthly);
          const collateralSummary = pre.collateral_description
            ? `${pre.collateral_description} (${pre.collateral_paid_off_and_owned ? "Quitado" : "Não quitado"})`
            : "Sem garantia informada";

          const [newClient] = await db.sql<Record<string, unknown>>`
            INSERT INTO clients (
              access_token, full_name, cpf, birth_date, phone, email, address, access_pin,
              company_name, profession, employment_type, employment_months,
              monthly_income, other_income, monthly_expenses, existing_debt_payments, collateral_summary,
              score_auto, classification_auto, suggested_limit_auto, auto_opinion, pre_analysis_id
            ) VALUES (
              ${accessToken}, ${String(pre.full_name)}, ${formattedCpf}, ${pre.birth_date || null},
              ${String(pre.phone)}, ${pre.email ? String(pre.email) : null}, ${String(pre.address || "")}, ${accessPin},
              ${pre.company_name || null}, ${pre.profession || null}, ${pre.employment_type || null},
              ${Number(pre.employment_months || 0)},
              ${toNum(pre.monthly_income)}, ${toNum(pre.other_income)}, ${toNum(pre.monthly_expenses)},
              ${existingDebt}, ${collateralSummary},
              ${initialScore}, ${initialClass}, ${toNum(pre.suggested_limit)},
              ${(pre.report_json as { parecer?: string })?.parecer || "Cliente aprovado a partir da pré-análise."},
              ${id}
            )
            RETURNING *
          `;
          client = newClient;

          await db.sql`
            INSERT INTO score_history (client_id, score, classification, reason)
            VALUES (${Number(client.id)}, ${initialScore}, ${initialClass}, ${`Score inicial da pré-análise ${pre.protocol_code}`})
          `;

          // Copy document references from pre_analysis to client so they remain accessible
          await db.sql`
            UPDATE documents
            SET owner_type = 'client', owner_id = ${Number(client.id)}
            WHERE owner_type = 'pre_analysis' AND owner_id = ${id}
          `;

          // Assign unique referral_code and credit viral referral bonus if referred
          try {
            const newRefCode = generateReferralCode(String(pre.full_name || "VIP"));
            await db.sql`
              UPDATE clients
              SET referral_code = ${newRefCode},
                  referred_by_client_id = ${pre.referred_by_client_id ? Number(pre.referred_by_client_id) : null}
              WHERE id = ${Number(client.id)}
            `;

            if (pre.referred_by_client_id) {
              const [convRef] = await db.sql<Record<string, unknown>>`
                UPDATE referrals
                SET status = 'convertido',
                    referred_client_id = ${Number(client.id)},
                    converted_at = NOW()
                WHERE pre_analysis_id = ${id} AND status = 'pendente'
                RETURNING *
              `;
              if (convRef) {
                const bonus = toNum(convRef.bonus_amount);
                const boost = toNum(convRef.limit_boost_amount);
                await db.sql`
                  UPDATE clients
                  SET referral_bonus_balance = referral_bonus_balance + ${bonus},
                      suggested_limit_auto = suggested_limit_auto + ${boost}
                  WHERE id = ${Number(pre.referred_by_client_id)}
                `;
              }
            }
          } catch {
            // Optional before migration 20261209100000
          }
        }

        let createdContract: Record<string, unknown> | null = null;
        if (body.createContract) {
          const principal = toNum(body.approvedAmount || pre.requested_amount);
          const rate = toNum(body.interestRateMonthly || 5.5);
          const termMonths = Math.max(1, Math.round(toNum(body.termMonths || pre.desired_payoff_months || 6)));
          const modality =
            body.modality === "juros_mensais" ? "juros_mensais" : "amortizacao";
          const startDate =
            String(body.startDate || "").slice(0, 10) || new Date().toISOString().slice(0, 10);
          const firstDueDate =
            String(body.firstDueDate || "").slice(0, 10) ||
            new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

          const contractCode = `CTR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
          const [contract] = await db.sql<Record<string, unknown>>`
            INSERT INTO contracts (
              client_id, contract_code, principal_amount, interest_rate_monthly,
              modality, term_months, start_date, first_due_date, purpose, collateral_summary, status, notes
            ) VALUES (
              ${Number(client.id)}, ${contractCode}, ${principal}, ${rate},
              ${modality}, ${termMonths}, ${startDate}, ${firstDueDate},
              ${String(body.purpose || pre.loan_purpose || "Empréstimo pessoal")},
              ${String(body.collateralSummary || pre.collateral_description || "")},
              'ativo', ${adminNotes || null}
            )
            RETURNING *
          `;
          createdContract = contract;

          const plan = generateInstallmentSchedule(principal, rate, termMonths, modality, firstDueDate);
          for (const item of plan) {
            await db.sql`
              INSERT INTO installments (
                contract_id, client_id, installment_number, due_date,
                principal_part, interest_part, total_amount, paid_amount, status
              ) VALUES (
                ${Number(contract.id)}, ${Number(client.id)}, ${item.installmentNumber}, ${item.dueDate},
                ${item.principalPart}, ${item.interestPart}, ${item.totalAmount}, 0, 'pendente'
              )
            `;
          }

          await recalculateClientScore(Number(client.id), `Novo contrato ${contractCode} aprovado`);
        }

        await db.sql`
          UPDATE pre_analyses
          SET status = 'aprovada', admin_notes = ${adminNotes}, converted_client_id = ${Number(client.id)}, updated_at = NOW()
          WHERE id = ${id}
        `;

        return json({
          ok: true,
          status: "aprovada",
          client: {
            ...client,
            portalUrl: `${getSiteOrigin(req)}/cliente/${client.access_token}`,
          },
          contract: createdContract,
        });
      }

      return errorJson("Decisão inválida.", 400);
    }

    return errorJson("Rota de pré-análise não encontrada.", 404);
  } catch (err) {
    console.error("api-pre-analyses error:", err);
    return errorJson(`Erro interno: ${formatDbError(err)}`, 500);
  }
};

export const config: Config = {
  path: [
    "/api/public/pre-analysis",
    "/api/public/invite/:token",
    "/api/admin/pre-analyses",
    "/api/admin/pre-analyses/:id",
    "/api/admin/pre-analyses/:id/decide",
  ],
};
