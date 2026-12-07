import type { Config, Context } from "@netlify/functions";
import { errorJson, getDb, json, requireAdmin, toNum } from "./lib/db.ts";
import {
  recalculateCompositePreAnalysis,
  runAiDocumentAnalysis,
  runBureauCheck,
} from "./lib/credit-analysis.ts";

const FIPE_BASE = "https://parallelum.com.br/fipe/api/v1";

function parseFipeCurrency(brlText: string): number {
  const cleaned = String(brlText || "")
    .replace(/[^\d,]/g, "")
    .replace(",", ".");
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  const path = url.pathname;
  const db = getDb();

  const authErr = requireAdmin(req);
  if (authErr) return authErr;

  try {
    // FIPE PUBLIC API PROXY (100% Real & Free Brazilian Market Valuation)
    if (path === "/api/admin/fipe/brands" && req.method === "GET") {
      const type = url.searchParams.get("type") || "carros";
      const safeType = ["carros", "motos", "caminhoes"].includes(type) ? type : "carros";
      const res = await fetch(`${FIPE_BASE}/${safeType}/marcas`);
      if (!res.ok) return errorJson("Não foi possível consultar marcas na Tabela FIPE.", 502);
      return json({ brands: await res.json() });
    }

    if (path === "/api/admin/fipe/models" && req.method === "GET") {
      const type = url.searchParams.get("type") || "carros";
      const brandId = url.searchParams.get("brandId");
      if (!brandId) return errorJson("brandId obrigatório.", 400);
      const safeType = ["carros", "motos", "caminhoes"].includes(type) ? type : "carros";
      const res = await fetch(`${FIPE_BASE}/${safeType}/marcas/${encodeURIComponent(brandId)}/modelos`);
      if (!res.ok) return errorJson("Não foi possível consultar modelos na Tabela FIPE.", 502);
      const data = (await res.json()) as { modelos?: unknown[] };
      return json({ models: data.modelos || [] });
    }

    if (path === "/api/admin/fipe/years" && req.method === "GET") {
      const type = url.searchParams.get("type") || "carros";
      const brandId = url.searchParams.get("brandId");
      const modelId = url.searchParams.get("modelId");
      if (!brandId || !modelId) return errorJson("brandId e modelId obrigatórios.", 400);
      const safeType = ["carros", "motos", "caminhoes"].includes(type) ? type : "carros";
      const res = await fetch(
        `${FIPE_BASE}/${safeType}/marcas/${encodeURIComponent(brandId)}/modelos/${encodeURIComponent(modelId)}/anos`
      );
      if (!res.ok) return errorJson("Não foi possível consultar anos na Tabela FIPE.", 502);
      return json({ years: await res.json() });
    }

    if (path === "/api/admin/fipe/price" && req.method === "GET") {
      const type = url.searchParams.get("type") || "carros";
      const brandId = url.searchParams.get("brandId");
      const modelId = url.searchParams.get("modelId");
      const yearId = url.searchParams.get("yearId");
      if (!brandId || !modelId || !yearId) {
        return errorJson("brandId, modelId e yearId obrigatórios.", 400);
      }
      const safeType = ["carros", "motos", "caminhoes"].includes(type) ? type : "carros";
      const res = await fetch(
        `${FIPE_BASE}/${safeType}/marcas/${encodeURIComponent(brandId)}/modelos/${encodeURIComponent(modelId)}/anos/${encodeURIComponent(yearId)}`
      );
      if (!res.ok) return errorJson("Não foi possível consultar preço na Tabela FIPE.", 502);
      const raw = (await res.json()) as Record<string, any>;
      return json({
        fipe: {
          code: String(raw.CodigoFipe || ""),
          brand: String(raw.Marca || ""),
          model: String(raw.Modelo || ""),
          year: Number(raw.AnoModelo || 0),
          fuel: String(raw.Combustivel || ""),
          referenceMonth: String(raw.MesReferencia || ""),
          formattedValue: String(raw.Valor || ""),
          numericValue: parseFipeCurrency(String(raw.Valor || "")),
        },
      });
    }

    const preId = Number(context.params?.id || 0);
    if (!preId) return errorJson("ID de pré-análise inválido.", 400);

    // GET /api/admin/pre-analyses/:id/checks
    if (path.endsWith("/checks") && req.method === "GET") {
      const checks = await db.sql<Record<string, unknown>>`
        SELECT * FROM credit_checks
        WHERE pre_analysis_id = ${preId}
        ORDER BY created_at DESC
      `;
      return json({ checks });
    }

    // POST /api/admin/pre-analyses/:id/check-bureau
    if (path.endsWith("/check-bureau") && req.method === "POST") {
      const [pre] = await db.sql<Record<string, unknown>>`
        SELECT * FROM pre_analyses WHERE id = ${preId}
      `;
      if (!pre) return errorJson("Pré-análise não encontrada.", 404);

      const declaredIncome = toNum(pre.monthly_income) + toNum(pre.other_income);
      const bureau = await runBureauCheck(
        String(pre.cpf || ""),
        String(pre.full_name || ""),
        declaredIncome
      );

      await db.sql`
        UPDATE pre_analyses
        SET
          bureau_status = ${bureau.status},
          bureau_provider = ${bureau.provider},
          bureau_score = ${bureau.bureauScore},
          bureau_restrictions_count = ${bureau.restrictionsCount},
          bureau_restrictions_total = ${bureau.restrictionsTotal},
          bureau_checked_at = NOW(),
          bureau_payload = ${JSON.stringify(bureau)}::jsonb,
          updated_at = NOW()
        WHERE id = ${preId}
      `;

      await db.sql`
        INSERT INTO credit_checks (
          pre_analysis_id, check_type, provider, status, is_simulated, score_returned, summary, payload
        ) VALUES (
          ${preId}, 'bureau', ${bureau.provider}, ${bureau.status}, ${bureau.isSimulated},
          ${bureau.bureauScore}, ${bureau.summary}, ${JSON.stringify(bureau)}::jsonb
        )
      `;

      const updated = await recalculateCompositePreAnalysis(preId);
      const checks = await db.sql<Record<string, unknown>>`
        SELECT * FROM credit_checks WHERE pre_analysis_id = ${preId} ORDER BY created_at DESC
      `;

      return json({
        ok: true,
        bureau,
        preAnalysis: updated,
        checks,
      });
    }

    // POST /api/admin/pre-analyses/:id/analyze-docs
    if (path.endsWith("/analyze-docs") && req.method === "POST") {
      const [pre] = await db.sql<Record<string, unknown>>`
        SELECT * FROM pre_analyses WHERE id = ${preId}
      `;
      if (!pre) return errorJson("Pré-análise não encontrada.", 404);

      const docs = await db.sql<{
        id: number;
        category: string;
        file_name: string;
        mime_type: string;
        file_size: number;
        blob_key: string;
      }>`
        SELECT id, category, file_name, mime_type, file_size, blob_key
        FROM documents
        WHERE owner_type = 'pre_analysis' AND owner_id = ${preId}
        ORDER BY uploaded_at ASC
      `;

      const analysis = await runAiDocumentAnalysis(pre, docs);

      await db.sql`
        UPDATE pre_analyses
        SET
          ai_doc_status = ${analysis.status},
          ai_verified_income = ${analysis.verifiedMonthlyIncome},
          ai_doc_analysis = ${JSON.stringify(analysis)}::jsonb,
          ai_analyzed_at = NOW(),
          updated_at = NOW()
        WHERE id = ${preId}
      `;

      await db.sql`
        INSERT INTO credit_checks (
          pre_analysis_id, check_type, provider, status, is_simulated, score_returned, summary, payload
        ) VALUES (
          ${preId}, 'ai_documents', ${analysis.provider}, ${analysis.status}, ${analysis.isSimulated},
          NULL, ${analysis.executiveSummary}, ${JSON.stringify(analysis)}::jsonb
        )
      `;

      const updated = await recalculateCompositePreAnalysis(preId);
      const checks = await db.sql<Record<string, unknown>>`
        SELECT * FROM credit_checks WHERE pre_analysis_id = ${preId} ORDER BY created_at DESC
      `;

      return json({
        ok: true,
        analysis,
        preAnalysis: updated,
        checks,
      });
    }

    // POST /api/admin/pre-analyses/:id/fipe (Save real FIPE vehicle market value & recalculate)
    if (path.endsWith("/fipe") && req.method === "POST") {
      const body = await req.json();
      const fipeCode = String(body.code || "").trim();
      const fipeModel = String(body.modelLabel || "").trim();
      const fipeValue = toNum(body.numericValue);
      const vehiclePlate = String(body.vehiclePlate || "").trim().toUpperCase();

      if (!fipeModel || fipeValue <= 0) {
        return errorJson("Informe um modelo e valor FIPE válidos.", 400);
      }

      await db.sql`
        UPDATE pre_analyses
        SET
          has_vehicle = TRUE,
          vehicle_plate = COALESCE(NULLIF(${vehiclePlate}, ''), vehicle_plate),
          vehicle_fipe_code = ${fipeCode || null},
          vehicle_fipe_model = ${fipeModel},
          vehicle_fipe_value = ${fipeValue},
          updated_at = NOW()
        WHERE id = ${preId}
      `;

      const summary = `Tabela FIPE oficial (${fipeCode || "FIPE"}): ${fipeModel} avaliado em R$ ${fipeValue.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}.`;
      await db.sql`
        INSERT INTO credit_checks (
          pre_analysis_id, check_type, provider, status, is_simulated, score_returned, summary, payload
        ) VALUES (
          ${preId}, 'fipe', 'tabela_fipe_oficial', 'concluido', FALSE,
          NULL, ${summary}, ${JSON.stringify(body)}::jsonb
        )
      `;

      const updated = await recalculateCompositePreAnalysis(preId);
      const checks = await db.sql<Record<string, unknown>>`
        SELECT * FROM credit_checks WHERE pre_analysis_id = ${preId} ORDER BY created_at DESC
      `;

      return json({
        ok: true,
        preAnalysis: updated,
        checks,
      });
    }

    return errorJson("Rota de análise real não encontrada.", 404);
  } catch (err) {
    console.error("api-credit-analysis error:", err);
    return errorJson(err instanceof Error ? err.message : String(err), 500);
  }
};

export const config: Config = {
  path: [
    "/api/admin/fipe/brands",
    "/api/admin/fipe/models",
    "/api/admin/fipe/years",
    "/api/admin/fipe/price",
    "/api/admin/pre-analyses/:id/checks",
    "/api/admin/pre-analyses/:id/check-bureau",
    "/api/admin/pre-analyses/:id/analyze-docs",
    "/api/admin/pre-analyses/:id/fipe",
  ],
};
