import { getStore } from "@netlify/blobs";
import { getDb, getEnv, normalizeCpf, toNum } from "./db.ts";
import { evaluatePreAnalysis } from "./scoring.ts";

const STORE_NAME = "credgestao-documents";

export interface CreditAnalysisSettings {
  bureauProvider: "simulacao" | "asaas_serasa" | "assertiva" | "infosimples";
  asaasApiKey: string;
  asaasSandbox: boolean;
  assertivaClientId: string;
  assertivaClientSecret: string;
  infosimplesToken: string;
  aiProvider: "gemini" | "openai" | "heuristica";
  geminiApiKey: string;
  openaiApiKey: string;
  autoRunOnSubmit: boolean;
  hardRuleMaxRestrictionsValue: number;
  hardRuleMinBureauScore: number;
  hardRuleMaxIncomeDivergencePct: number;
}

export const DEFAULT_CREDIT_ANALYSIS_SETTINGS: CreditAnalysisSettings = {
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
};

export interface BureauCheckResult {
  provider: string;
  isSimulated: boolean;
  status: "limpo" | "restricoes" | "irregular";
  cpfSituation: string;
  officialName: string | null;
  bureauScore: number; // 0..1000
  restrictionsCount: number;
  restrictionsTotal: number;
  protestsCount: number;
  estimatedMarketIncome: number | null;
  summary: string;
  details: string[];
  raw: Record<string, unknown>;
}

export interface AiDocAnalysisResult {
  provider: string;
  isSimulated: boolean;
  status: "aprovado" | "divergencia" | "incompleto";
  verifiedMonthlyIncome: number | null;
  incomeSourceFound: string;
  documentOwnerName: string | null;
  documentCpfFound: string | null;
  kycConsistency: "consistente" | "atencao" | "inconsistente" | "sem_selfie";
  fraudRisk: "baixo" | "medio" | "alto";
  incomeDivergencePct: number | null;
  verifiedFacts: string[];
  divergences: string[];
  executiveSummary: string;
  documentsInspected: number;
}

export async function loadCreditAnalysisSettings(): Promise<{
  credit: CreditAnalysisSettings;
  pixAsaasKey: string;
  pixAsaasSandbox: boolean;
}> {
  const db = getDb();
  const rows = await db.sql<{ key: string; value: Record<string, unknown> }>`
    SELECT key, value FROM app_settings WHERE key IN ('credit_analysis', 'pix')
  `;
  const map: Record<string, Record<string, unknown>> = {};
  for (const r of rows) map[r.key] = r.value || {};

  const raw = map.credit_analysis || {};
  const pix = map.pix || {};

  const credit: CreditAnalysisSettings = {
    bureauProvider:
      raw.bureauProvider === "asaas_serasa" ||
      raw.bureauProvider === "assertiva" ||
      raw.bureauProvider === "infosimples"
        ? raw.bureauProvider
        : "simulacao",
    asaasApiKey: String(raw.asaasApiKey || getEnv("ASAAS_API_KEY") || ""),
    asaasSandbox: raw.asaasSandbox !== undefined ? Boolean(raw.asaasSandbox) : true,
    assertivaClientId: String(raw.assertivaClientId || getEnv("ASSERTIVA_CLIENT_ID") || ""),
    assertivaClientSecret: String(
      raw.assertivaClientSecret || getEnv("ASSERTIVA_CLIENT_SECRET") || ""
    ),
    infosimplesToken: String(raw.infosimplesToken || getEnv("INFOSIMPLES_TOKEN") || ""),
    aiProvider:
      raw.aiProvider === "openai" || raw.aiProvider === "heuristica" ? raw.aiProvider : "gemini",
    geminiApiKey: String(raw.geminiApiKey || getEnv("GEMINI_API_KEY") || ""),
    openaiApiKey: String(raw.openaiApiKey || getEnv("OPENAI_API_KEY") || ""),
    autoRunOnSubmit: Boolean(raw.autoRunOnSubmit),
    hardRuleMaxRestrictionsValue: toNum(raw.hardRuleMaxRestrictionsValue ?? 1500),
    hardRuleMinBureauScore: toNum(raw.hardRuleMinBureauScore ?? 350),
    hardRuleMaxIncomeDivergencePct: toNum(raw.hardRuleMaxIncomeDivergencePct ?? 25),
  };

  return {
    credit,
    pixAsaasKey: String(pix.asaasApiKey || ""),
    pixAsaasSandbox: pix.asaasSandbox !== undefined ? Boolean(pix.asaasSandbox) : true,
  };
}

/**
 * 1. CREDIT BUREAU CHECK (Asaas Serasa / Assertiva / Infosimples / Deterministic Sandbox)
 */
export async function runBureauCheck(
  cpfRaw: string,
  fullName: string,
  declaredIncome: number
): Promise<BureauCheckResult> {
  const cpf = normalizeCpf(cpfRaw);
  const { credit, pixAsaasKey, pixAsaasSandbox } = await loadCreditAnalysisSettings();

  // Provider A: Asaas Credit Bureau Report (Real Serasa API)
  if (credit.bureauProvider === "asaas_serasa") {
    const apiKey = credit.asaasApiKey || pixAsaasKey;
    const isSandbox = credit.asaasApiKey ? credit.asaasSandbox : pixAsaasSandbox;
    if (!apiKey) {
      throw new Error(
        "Chave de API do Asaas não configurada. Informe em Configurações → Análise de Crédito Real."
      );
    }
    const baseUrl = isSandbox
      ? "https://api-sandbox.asaas.com/v3"
      : "https://api.asaas.com/v3";

    const res = await fetch(`${baseUrl}/creditBureauReport`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        access_token: apiKey,
      },
      body: JSON.stringify({ cpfCnpj: cpf }),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok) {
      const msg =
        data?.errors?.[0]?.description ||
        data?.message ||
        `Falha na consulta Asaas/Serasa (HTTP ${res.status})`;
      throw new Error(msg);
    }

    const report = data.report || data;
    const score = Number(report?.score?.value ?? report?.score ?? 620);
    const pendencies = Array.isArray(report?.pendencies)
      ? report.pendencies
      : Array.isArray(report?.negativations)
      ? report.negativations
      : [];
    const protests = Array.isArray(report?.protests) ? report.protests : [];
    const restrictionsTotal = [...pendencies, ...protests].reduce(
      (sum, item: any) => sum + toNum(item?.amount ?? item?.value ?? 0),
      0
    );
    const restrictionsCount = pendencies.length + protests.length;
    const cpfSituation = String(report?.registrationStatus || report?.status || "REGULAR").toUpperCase();
    const status: BureauCheckResult["status"] =
      cpfSituation.includes("IRREGULAR") || cpfSituation.includes("SUSPEN") || cpfSituation.includes("CANCEL")
        ? "irregular"
        : restrictionsCount > 0
        ? "restricoes"
        : "limpo";

    return {
      provider: isSandbox ? "asaas_serasa_sandbox" : "asaas_serasa",
      isSimulated: isSandbox,
      status,
      cpfSituation,
      officialName: report?.name || fullName,
      bureauScore: Math.max(0, Math.min(1000, Math.round(score))),
      restrictionsCount,
      restrictionsTotal: Math.round(restrictionsTotal * 100) / 100,
      protestsCount: protests.length,
      estimatedMarketIncome: report?.presumedIncome ? toNum(report.presumedIncome) : null,
      summary:
        restrictionsCount > 0
          ? `Serasa (Asaas): Score ${score}/1000 com ${restrictionsCount} apontamento(s) somando R$ ${restrictionsTotal.toFixed(2)}.`
          : `Serasa (Asaas): CPF ${cpfSituation}, Score ${score}/1000, sem apontamentos negativos.`,
      details: [
        `Situação CPF: ${cpfSituation}`,
        `Pendências financeiras: ${pendencies.length}`,
        `Protestos em cartório: ${protests.length}`,
        data.downloadUrl ? `Relatório PDF Asaas disponível` : "Consulta registrada via API Asaas",
      ],
      raw: data,
    };
  }

  // Provider B: Assertiva Crédito Mix API (OAuth2 + PF Credit Query)
  if (credit.bureauProvider === "assertiva") {
    if (!credit.assertivaClientId || !credit.assertivaClientSecret) {
      throw new Error(
        "Client ID e Client Secret da Assertiva não configurados em Configurações → Análise Real."
      );
    }

    const basic = Buffer.from(
      `${credit.assertivaClientId}:${credit.assertivaClientSecret}`
    ).toString("base64");
    const tokenRes = await fetch("https://api.assertivasolucoes.com.br/oauth2/v3/token", {
      method: "POST",
      headers: {
        authorization: `Basic ${basic}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    });
    const tokenData = (await tokenRes.json().catch(() => ({}))) as Record<string, any>;
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(`Falha na autenticação Assertiva OAuth2 (HTTP ${tokenRes.status}).`);
    }

    const queryRes = await fetch(
      `https://api.assertivasolucoes.com.br/credito/v3/pf/mix?cpf=${encodeURIComponent(cpf)}&idFinalidade=1`,
      {
        headers: {
          authorization: `Bearer ${tokenData.access_token}`,
          accept: "application/json",
        },
      }
    );
    const data = (await queryRes.json().catch(() => ({}))) as Record<string, any>;
    if (!queryRes.ok) {
      throw new Error(data?.mensagem || `Falha na consulta Assertiva (HTTP ${queryRes.status}).`);
    }

    const resposta = data.resposta || data;
    const score = Number(resposta?.score?.pontos ?? resposta?.scoreCredito?.pontos ?? 600);
    const debList = Array.isArray(resposta?.debitos?.lista) ? resposta.debitos.lista : [];
    const protList = Array.isArray(resposta?.protestos?.lista) ? resposta.protestos.lista : [];
    const restrictionsCount = debList.length + protList.length;
    const restrictionsTotal = [...debList, ...protList].reduce(
      (sum, item: any) => sum + toNum(item?.valor ?? 0),
      0
    );
    const cpfSituation = String(
      resposta?.dadosCadastrais?.situacaoCadastral || "REGULAR"
    ).toUpperCase();

    return {
      provider: "assertiva",
      isSimulated: false,
      status:
        cpfSituation !== "REGULAR"
          ? "irregular"
          : restrictionsCount > 0
          ? "restricoes"
          : "limpo",
      cpfSituation,
      officialName: resposta?.dadosCadastrais?.nome || fullName,
      bureauScore: Math.max(0, Math.min(1000, Math.round(score))),
      restrictionsCount,
      restrictionsTotal: Math.round(restrictionsTotal * 100) / 100,
      protestsCount: protList.length,
      estimatedMarketIncome: resposta?.rendaPresumida?.valor
        ? toNum(resposta.rendaPresumida.valor)
        : null,
      summary:
        restrictionsCount > 0
          ? `Assertiva: Score ${score}/1000 com ${restrictionsCount} restrição(ões) (R$ ${restrictionsTotal.toFixed(2)}).`
          : `Assertiva: CPF ${cpfSituation}, Score ${score}/1000, sem restrições encontradas.`,
      details: [
        `Situação Receita: ${cpfSituation}`,
        `Débitos / Negativações: ${debList.length}`,
        `Protestos: ${protList.length}`,
      ],
      raw: data,
    };
  }

  // Provider C: Infosimples (Receita Federal CPF)
  if (credit.bureauProvider === "infosimples") {
    if (!credit.infosimplesToken) {
      throw new Error("Token da Infosimples não configurado em Configurações → Análise Real.");
    }
    const res = await fetch(
      "https://api.infosimples.com/api/v2/consultas/receita-federal/cpf",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          token: credit.infosimplesToken,
          cpf,
        }),
      }
    );
    const data = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok || (data.code && Number(data.code) !== 200)) {
      throw new Error(data?.code_message || `Falha Infosimples (HTTP ${res.status}).`);
    }
    const item = Array.isArray(data.data) ? data.data[0] : data.data || {};
    const sit = String(item?.situacao_cadastral || "REGULAR").toUpperCase();
    const isRegular = sit.includes("REGULAR");
    const score = isRegular ? 710 : 210;

    return {
      provider: "infosimples_receita",
      isSimulated: false,
      status: isRegular ? "limpo" : "irregular",
      cpfSituation: sit,
      officialName: item?.nome || fullName,
      bureauScore: score,
      restrictionsCount: isRegular ? 0 : 1,
      restrictionsTotal: 0,
      protestsCount: 0,
      estimatedMarketIncome: null,
      summary: `Receita Federal (Infosimples): CPF em situação ${sit} — titular ${item?.nome || fullName}.`,
      details: [
        `Titular oficial: ${item?.nome || "—"}`,
        `Situação cadastral: ${sit}`,
        `Comprovante emitido em: ${item?.data_emissao || "hoje"}`,
      ],
      raw: data,
    };
  }

  // Default Mode: Deterministic Sandbox Simulation (clearly labeled as simulated!)
  const seed = cpf.split("").reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 0);
  const bucket = seed % 10;
  let bureauScore = 760;
  let restrictionsCount = 0;
  let restrictionsTotal = 0;
  let protestsCount = 0;
  let cpfSituation = "REGULAR";

  if (bucket <= 1) {
    bureauScore = 310 + (seed % 90);
    restrictionsCount = 2 + (seed % 3);
    restrictionsTotal = Math.round((1850 + (seed % 4200)) * 100) / 100;
    protestsCount = 1;
  } else if (bucket <= 3) {
    bureauScore = 540 + (seed % 110);
    restrictionsCount = 1;
    restrictionsTotal = Math.round((420 + (seed % 750)) * 100) / 100;
    protestsCount = 0;
  } else {
    bureauScore = 700 + (seed % 230);
    restrictionsCount = 0;
    restrictionsTotal = 0;
  }

  const estimatedMarketIncome =
    declaredIncome > 0 ? Math.round(declaredIncome * (0.88 + (seed % 22) / 100)) : 3800;

  return {
    provider: "simulacao_sandbox",
    isSimulated: true,
    status: restrictionsCount > 0 ? "restricoes" : "limpo",
    cpfSituation,
    officialName: fullName,
    bureauScore,
    restrictionsCount,
    restrictionsTotal,
    protestsCount,
    estimatedMarketIncome,
    summary:
      restrictionsCount > 0
        ? `[MODO SIMULAÇÃO] Score Bureau ${bureauScore}/1000 com ${restrictionsCount} restrição(ões) estimadas (R$ ${restrictionsTotal.toFixed(2)}). Conecte Asaas/Assertiva em Configurações para dados reais.`
        : `[MODO SIMULAÇÃO] CPF ${cpfSituation}, Score Bureau ${bureauScore}/1000 sem restrições. Conecte Asaas/Assertiva em Configurações para dados reais.`,
    details: [
      `Situação CPF: ${cpfSituation} (ambiente de demonstração)`,
      `Score de mercado simulado: ${bureauScore} / 1.000`,
      `Restrições financeiras: ${restrictionsCount} (R$ ${restrictionsTotal.toFixed(2)})`,
      `Renda presumida de mercado: R$ ${estimatedMarketIncome.toLocaleString("pt-BR")}`,
    ],
    raw: { simulated: true, cpf, bureauScore, restrictionsCount, restrictionsTotal },
  };
}

/**
 * 2. AI DOCUMENT ANALYSIS & OCR (Google Gemini Flash / OpenAI Vision / Structural Fallback)
 */
export async function runAiDocumentAnalysis(
  pre: Record<string, unknown>,
  docs: Array<{ id: number; category: string; file_name: string; mime_type: string; file_size: number; blob_key: string }>
): Promise<AiDocAnalysisResult> {
  const { credit } = await loadCreditAnalysisSettings();
  const declaredIncome = toNum(pre.monthly_income) + toNum(pre.other_income);
  const fullName = String(pre.full_name || "");
  const cpf = String(pre.cpf || "");
  const hasSelfie = docs.some((d) => d.category === "kyc_selfie") || Boolean(pre.kyc_verified);

  // Load up to 4 readable documents (images or PDFs <= 3.5MB) from Netlify Blobs
  const readableDocs: Array<{
    category: string;
    fileName: string;
    mimeType: string;
    base64: string;
  }> = [];

  if (docs.length > 0 && (credit.aiProvider === "gemini" || credit.aiProvider === "openai")) {
    const store = getStore(STORE_NAME);
    const prioritized = [...docs].sort((a, b) => {
      const rank = (cat: string) =>
        cat.includes("renda") ? 1 : cat.includes("documento") ? 2 : cat.includes("kyc") ? 3 : 4;
      return rank(a.category) - rank(b.category);
    });

    for (const d of prioritized.slice(0, 4)) {
      const mime = String(d.mime_type || "");
      const isImage = mime.startsWith("image/");
      const isPdf = mime === "application/pdf";
      if (!isImage && !(isPdf && credit.aiProvider === "gemini")) continue;
      if (Number(d.file_size || 0) > 3.5 * 1024 * 1024) continue;

      try {
        const ab = await store.get(d.blob_key, { type: "arrayBuffer" });
        if (ab) {
          readableDocs.push({
            category: d.category,
            fileName: d.file_name,
            mimeType: mime,
            base64: Buffer.from(ab).toString("base64"),
          });
        }
      } catch {
        // Skip unreadable blob
      }
    }
  }

  const promptText = `Você é um analista sênior de crédito e antifraude bancário brasileiro.
Analise os documentos anexados do solicitante abaixo e responda APENAS em JSON válido (sem markdown).

DADOS DECLARADOS PELO SOLICITANTE:
- Nome: ${fullName}
- CPF: ${cpf}
- Profissão / Empresa: ${String(pre.profession || "—")} / ${String(pre.company_name || "—")} (${String(pre.employment_type || "—")})
- Renda mensal total declarada: R$ ${declaredIncome.toFixed(2)}
- Valor solicitado: R$ ${toNum(pre.requested_amount).toFixed(2)}
- Selfie KYC enviada: ${hasSelfie ? "Sim" : "Não"}
- Documentos enviados: ${docs.map((d) => `${d.category} (${d.file_name})`).join(", ") || "Nenhum"}

TAREFA:
1. Extraia qualquer renda líquida mensal comprovada em holerites, contracheques ou extratos bancários (verifiedMonthlyIncome: número ou null se não houver comprovante de renda legível).
2. Confirme se o nome e CPF encontrados nos documentos batem com os dados declarados.
3. Avalie consistência da selfie KYC e indícios de adulteração/fraude.
4. Liste fatos verificados (verifiedFacts) e divergências (divergences).

Retorne EXATAMENTE este esquema JSON:
{
  "verifiedMonthlyIncome": number | null,
  "incomeSourceFound": string,
  "documentOwnerName": string | null,
  "documentCpfFound": string | null,
  "kycConsistency": "consistente" | "atencao" | "inconsistente" | "sem_selfie",
  "fraudRisk": "baixo" | "medio" | "alto",
  "verifiedFacts": string[],
  "divergences": string[],
  "executiveSummary": string
}`;

  // Real Gemini Multimodal Analysis (Supports Images + PDFs natively!)
  if (credit.aiProvider === "gemini" && credit.geminiApiKey && readableDocs.length > 0) {
    const parts: Array<Record<string, unknown>> = [{ text: promptText }];
    for (const rd of readableDocs) {
      parts.push({
        text: `Documento categoria "${rd.category}", arquivo "${rd.fileName}":`,
      });
      parts.push({
        inlineData: {
          mimeType: rd.mimeType,
          data: rd.base64,
        },
      });
    }

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(credit.geminiApiKey)}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    const payload = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok) {
      throw new Error(
        payload?.error?.message || `Erro na API Google Gemini (HTTP ${res.status}).`
      );
    }

    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const parsed = JSON.parse(rawText);
    return finalizeAiDocResult("gemini_2.5_flash", false, parsed, declaredIncome, readableDocs.length, credit.hardRuleMaxIncomeDivergencePct);
  }

  // Real OpenAI Vision Analysis (Images)
  if (credit.aiProvider === "openai" && credit.openaiApiKey && readableDocs.length > 0) {
    const content: Array<Record<string, unknown>> = [{ type: "text", text: promptText }];
    for (const rd of readableDocs) {
      if (!rd.mimeType.startsWith("image/")) continue;
      content.push({
        type: "image_url",
        image_url: { url: `data:${rd.mimeType};base64,${rd.base64}` },
      });
    }

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${credit.openaiApiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content }],
      }),
    });

    const payload = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok) {
      throw new Error(payload?.error?.message || `Erro na API OpenAI (HTTP ${res.status}).`);
    }

    const rawText = payload?.choices?.[0]?.message?.content || "{}";
    const parsed = JSON.parse(rawText);
    return finalizeAiDocResult("openai_gpt4o_mini", false, parsed, declaredIncome, readableDocs.length, credit.hardRuleMaxIncomeDivergencePct);
  }

  // Structural / Heuristic Check (when no AI API key is configured or no files attached)
  const verifiedFacts: string[] = [];
  const divergences: string[] = [];

  const hasIdDoc = docs.some((d) => d.category === "documento_pessoal");
  const hasIncomeDoc = docs.some((d) => d.category === "comprovante_renda");
  const hasAddressDoc = docs.some((d) => d.category === "comprovante_residencia");

  if (hasSelfie) verifiedFacts.push("Selfie KYC presente na ficha.");
  else divergences.push("Selfie de verificação KYC não foi enviada.");

  if (hasIdDoc) verifiedFacts.push("Documento pessoal (RG/CNH) anexado.");
  else divergences.push("Documento oficial com foto (RG/CNH) não anexado.");

  if (hasIncomeDoc) verifiedFacts.push("Comprovante de renda anexado para conferência.");
  else divergences.push("Nenhum comprovante de renda (holerite/extrato) foi enviado.");

  if (hasAddressDoc) verifiedFacts.push("Comprovante de residência anexado.");

  const noKeyNote =
    !credit.geminiApiKey && !credit.openaiApiKey
      ? " Configure sua chave Google Gemini ou OpenAI em Configurações → Análise Real para leitura OCR automática de valores e nomes dentro dos arquivos."
      : "";

  return {
    provider: "verificacao_estrutural",
    isSimulated: true,
    status: docs.length === 0 ? "incompleto" : divergences.length >= 2 ? "divergencia" : "aprovado",
    verifiedMonthlyIncome: null,
    incomeSourceFound: hasIncomeDoc ? "Arquivo anexado (aguardando OCR por IA)" : "Não enviado",
    documentOwnerName: null,
    documentCpfFound: null,
    kycConsistency: hasSelfie ? (hasIdDoc ? "consistente" : "atencao") : "sem_selfie",
    fraudRisk: !hasSelfie && !hasIdDoc ? "alto" : !hasIncomeDoc ? "medio" : "baixo",
    incomeDivergencePct: null,
    verifiedFacts,
    divergences,
    executiveSummary:
      `Auditoria estrutural de ${docs.length} anexo(s) concluída.${noKeyNote}`,
    documentsInspected: docs.length,
  };
}

function finalizeAiDocResult(
  provider: string,
  isSimulated: boolean,
  parsed: Record<string, any>,
  declaredIncome: number,
  docsCount: number,
  maxDivergencePct: number
): AiDocAnalysisResult {
  const verifiedIncome =
    parsed.verifiedMonthlyIncome !== null && parsed.verifiedMonthlyIncome !== undefined
      ? toNum(parsed.verifiedMonthlyIncome)
      : null;

  let incomeDivergencePct: number | null = null;
  const divergences: string[] = Array.isArray(parsed.divergences)
    ? parsed.divergences.map(String)
    : [];
  const verifiedFacts: string[] = Array.isArray(parsed.verifiedFacts)
    ? parsed.verifiedFacts.map(String)
    : [];

  if (verifiedIncome !== null && verifiedIncome > 0 && declaredIncome > 0) {
    const diffPct = Math.round(((declaredIncome - verifiedIncome) / declaredIncome) * 1000) / 10;
    incomeDivergencePct = diffPct;
    if (diffPct > maxDivergencePct) {
      divergences.unshift(
        `Renda comprovada (R$ ${verifiedIncome.toFixed(2)}) está ${diffPct.toFixed(1)}% abaixo da declarada (R$ ${declaredIncome.toFixed(2)}).`
      );
    } else {
      verifiedFacts.unshift(
        `Renda comprovada nos documentos (R$ ${verifiedIncome.toFixed(2)}) compatível com a renda declarada.`
      );
    }
  }

  const fraudRisk: AiDocAnalysisResult["fraudRisk"] =
    parsed.fraudRisk === "alto" || parsed.fraudRisk === "medio" ? parsed.fraudRisk : "baixo";

  const status: AiDocAnalysisResult["status"] =
    fraudRisk === "alto" || divergences.length > 0 ? "divergencia" : "aprovado";

  return {
    provider,
    isSimulated,
    status,
    verifiedMonthlyIncome: verifiedIncome,
    incomeSourceFound: String(parsed.incomeSourceFound || "Documentos enviados"),
    documentOwnerName: parsed.documentOwnerName ? String(parsed.documentOwnerName) : null,
    documentCpfFound: parsed.documentCpfFound ? String(parsed.documentCpfFound) : null,
    kycConsistency:
      parsed.kycConsistency === "consistente" ||
      parsed.kycConsistency === "atencao" ||
      parsed.kycConsistency === "inconsistente"
        ? parsed.kycConsistency
        : "sem_selfie",
    fraudRisk,
    incomeDivergencePct,
    verifiedFacts,
    divergences,
    executiveSummary: String(
      parsed.executiveSummary || "Análise documental por IA concluída com sucesso."
    ),
    documentsInspected: docsCount,
  };
}

/**
 * 3. REAL COMPOSITE SCORE ENGINE (Combines Base + Verified Income + FIPE + Credit Bureau + Hard Rules)
 */
export async function recalculateCompositePreAnalysis(preAnalysisId: number) {
  const db = getDb();
  const [pre] = await db.sql<Record<string, unknown>>`
    SELECT * FROM pre_analyses WHERE id = ${preAnalysisId}
  `;
  if (!pre) throw new Error("Pré-análise não encontrada.");

  const [docCountRow] = await db.sql<{ cnt: number }>`
    SELECT COUNT(*)::int AS cnt FROM documents WHERE owner_type = 'pre_analysis' AND owner_id = ${preAnalysisId}
  `;

  const { credit } = await loadCreditAnalysisSettings();

  // Prefer AI verified income if available and lower than declared (conservative underwriting)
  const declaredTotalIncome = toNum(pre.monthly_income) + toNum(pre.other_income);
  const aiVerifiedIncome = pre.ai_verified_income !== null ? toNum(pre.ai_verified_income) : null;
  const effectiveMonthlyIncome =
    aiVerifiedIncome && aiVerifiedIncome > 0
      ? Math.min(declaredTotalIncome, aiVerifiedIncome)
      : toNum(pre.monthly_income);
  const effectiveOtherIncome =
    aiVerifiedIncome && aiVerifiedIncome > 0 ? 0 : toNum(pre.other_income);

  // Prefer real FIPE market value if vehicle was verified via FIPE
  const fipeVal = pre.vehicle_fipe_value !== null ? toNum(pre.vehicle_fipe_value) : null;
  const effectiveCollateralValue =
    fipeVal && fipeVal > 0 ? fipeVal : toNum(pre.collateral_estimated_value);

  const baseEval = evaluatePreAnalysis({
    monthlyIncome: effectiveMonthlyIncome,
    otherIncome: effectiveOtherIncome,
    existingLoansMonthly: toNum(pre.existing_loans_monthly),
    existingFinancingMonthly: toNum(pre.existing_financing_monthly),
    monthlyExpenses: toNum(pre.monthly_expenses),
    statedPaymentCapacity: toNum(pre.stated_payment_capacity),
    employmentMonths: Math.max(0, Number(pre.employment_months || 0)),
    employmentType: String(pre.employment_type || ""),
    hasVehicle: Boolean(pre.has_vehicle),
    hasProperty: Boolean(pre.has_property),
    hasGoldOrOther: Boolean(pre.has_gold_or_other),
    collateralDescription: String(pre.collateral_description || ""),
    collateralEstimatedValue: effectiveCollateralValue,
    collateralPaidOffAndOwned: Boolean(pre.collateral_paid_off_and_owned),
    requestedAmount: toNum(pre.requested_amount),
    desiredPayoffMonths: Math.max(1, Number(pre.desired_payoff_months || 6)),
    desiredMonthlyPayment: toNum(pre.desired_monthly_payment),
    preferredModality: pre.preferred_modality === "juros_mensais" ? "juros_mensais" : "amortizacao",
    documentsCount: Number(docCountRow?.cnt || 0),
  });

  let score = baseEval.preliminaryScore;
  if (Boolean(pre.kyc_verified)) {
    score = Math.min(1000, score + 25);
    baseEval.report.pontosPositivos.unshift(
      "Verificação de identidade (KYC) realizada com envio de selfie."
    );
  }

  let hardRuleTriggered = false;
  const hardRuleReasons: string[] = [];

  // Integrate FIPE Valuation
  if (fipeVal && fipeVal > 0) {
    baseEval.report.pontosPositivos.unshift(
      `Garantia veicular validada na Tabela FIPE oficial: ${String(pre.vehicle_fipe_model || "")} — R$ ${fipeVal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}.`
    );
  }

  // Integrate Credit Bureau Check (35% weight blend + Hard Rules)
  const bureauScore = pre.bureau_score !== null ? Number(pre.bureau_score) : null;
  const bureauRestrictions = Number(pre.bureau_restrictions_count || 0);
  const bureauTotal = toNum(pre.bureau_restrictions_total);
  const bureauStatus = String(pre.bureau_status || "nao_consultado");

  if (bureauScore !== null && bureauStatus !== "nao_consultado") {
    score = Math.round(score * 0.65 + bureauScore * 0.35);

    if (bureauStatus === "irregular") {
      score = Math.min(score, 260);
      hardRuleTriggered = true;
      hardRuleReasons.push("CPF em situação irregular na Receita Federal.");
      baseEval.report.riscosIdentificados.unshift("BLOQUEIO: CPF irregular na Receita Federal.");
    } else if (bureauRestrictions > 0) {
      score -= Math.min(180, bureauRestrictions * 45);
      baseEval.report.pontosNegativos.unshift(
        `Bureau externo apontou ${bureauRestrictions} restrição(ões) somando R$ ${bureauTotal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}.`
      );
      if (bureauTotal >= credit.hardRuleMaxRestrictionsValue) {
        hardRuleTriggered = true;
        hardRuleReasons.push(
          `Restrições no Bureau (R$ ${bureauTotal.toFixed(2)}) ultrapassam o limite da política (R$ ${credit.hardRuleMaxRestrictionsValue.toFixed(2)}).`
        );
        baseEval.report.riscosIdentificados.unshift(
          `REGRA DE CORTE: Restrições acima de R$ ${credit.hardRuleMaxRestrictionsValue.toFixed(2)}.`
        );
      }
    } else {
      baseEval.report.pontosPositivos.unshift(
        `Bureau de crédito aprovado: Score ${bureauScore}/1.000 sem restrições ativas.`
      );
    }

    if (bureauScore < credit.hardRuleMinBureauScore) {
      hardRuleTriggered = true;
      hardRuleReasons.push(
        `Score externo (${bureauScore}) abaixo do mínimo exigido (${credit.hardRuleMinBureauScore}).`
      );
      baseEval.report.riscosIdentificados.unshift(
        `REGRA DE CORTE: Score Bureau abaixo de ${credit.hardRuleMinBureauScore} pontos.`
      );
    }
  }

  // Integrate AI Document Analysis
  const aiAnalysis = pre.ai_doc_analysis as AiDocAnalysisResult | null;
  if (aiAnalysis && String(pre.ai_doc_status || "nao_analisado") !== "nao_analisado") {
    if (aiAnalysis.fraudRisk === "alto") {
      score -= 160;
      hardRuleTriggered = true;
      hardRuleReasons.push("IA antifraude sinalizou risco ALTO nos documentos enviados.");
      baseEval.report.riscosIdentificados.unshift(
        "REGRA DE CORTE: Alto risco antifraude detectado na análise documental."
      );
    } else if (aiAnalysis.fraudRisk === "medio") {
      score -= 45;
    } else {
      score += 20;
    }

    if (
      aiAnalysis.incomeDivergencePct !== null &&
      aiAnalysis.incomeDivergencePct > credit.hardRuleMaxIncomeDivergencePct
    ) {
      score -= 110;
      hardRuleTriggered = true;
      hardRuleReasons.push(
        `Divergência de ${aiAnalysis.incomeDivergencePct.toFixed(1)}% entre renda declarada e comprovada.`
      );
    }

    for (const d of aiAnalysis.divergences || []) {
      baseEval.report.pontosNegativos.unshift(`[IA Docs] ${d}`);
    }
    for (const f of (aiAnalysis.verifiedFacts || []).slice(0, 2)) {
      baseEval.report.pontosPositivos.unshift(`[IA Docs] ${f}`);
    }
  }

  score = Math.max(0, Math.min(1000, Math.round(score)));

  let verdict: "favoravel" | "atencao" | "alto_risco" =
    score >= 680 ? "favoravel" : score >= 470 ? "atencao" : "alto_risco";
  if (hardRuleTriggered) {
    verdict = "alto_risco";
  }

  // Recalculate suggested limit factoring in real score & hard rules
  let suggestedLimit = baseEval.suggestedLimit;
  if (hardRuleTriggered) {
    suggestedLimit = Math.min(suggestedLimit, Math.round(effectiveCollateralValue * 0.35));
  } else if (bureauScore !== null && bureauScore >= 750 && bureauRestrictions === 0) {
    suggestedLimit = Math.round(suggestedLimit * 1.15);
  }

  if (hardRuleReasons.length > 0) {
    baseEval.report.parecer = `ALERTA DE POLÍTICA DE CRÉDITO: ${hardRuleReasons.join(" ")} Recomenda-se recusa ou exigência de garantia real quitada com cobertura reforçada.`;
  } else if (bureauScore !== null || aiAnalysis) {
    baseEval.report.parecer =
      verdict === "favoravel"
        ? `Análise real concluída com perfil FAVORÁVEL (Score Composto ${score}/1.000). Dados validados suportam liberação sugerida de até R$ ${suggestedLimit.toLocaleString("pt-BR")}.`
        : verdict === "atencao"
        ? `Análise real concluída exigindo ATENÇÃO (Score Composto ${score}/1.000). Avalie reduzir valor ou solicitar garantia complementar antes da liberação.`
        : `Análise real classificou a proposta como ALTO RISCO (Score Composto ${score}/1.000).`;
  }

  const [updated] = await db.sql<Record<string, unknown>>`
    UPDATE pre_analyses
    SET
      preliminary_score = ${score},
      composite_score = ${score},
      suggested_limit = ${suggestedLimit},
      verdict = ${verdict},
      income_commitment_pct = ${baseEval.incomeCommitmentPct},
      estimated_payment_capacity = ${baseEval.estimatedPaymentCapacity},
      report_json = ${JSON.stringify(baseEval.report)}::jsonb,
      updated_at = NOW()
    WHERE id = ${preAnalysisId}
    RETURNING *
  `;

  return updated;
}
