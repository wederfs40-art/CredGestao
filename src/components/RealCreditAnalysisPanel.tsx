import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Cpu,
  History,
  RefreshCw,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { apiFetch, formatBRL, formatDateTimeBR } from "../lib/api";

interface RealCreditAnalysisPanelProps {
  preAnalysis: any;
  documentsCount: number;
  checks: any[];
  onUpdated: (updatedPreAnalysis: any, updatedChecks: any[]) => void;
  onToast: (msg: string) => void;
}

export default function RealCreditAnalysisPanel({
  preAnalysis,
  documentsCount,
  checks,
  onUpdated,
  onToast,
}: RealCreditAnalysisPanelProps) {
  const [runningBureau, setRunningBureau] = useState(false);
  const [runningAi, setRunningAi] = useState(false);

  // Real Tabela FIPE state
  const [showFipe, setShowFipe] = useState(false);
  const [fipeType, setFipeType] = useState<"carros" | "motos" | "caminhoes">("carros");
  const [brands, setBrands] = useState<Array<{ codigo: string; nome: string }>>([]);
  const [models, setModels] = useState<Array<{ codigo: number; nome: string }>>([]);
  const [years, setYears] = useState<Array<{ codigo: string; nome: string }>>([]);
  const [brandId, setBrandId] = useState("");
  const [modelId, setModelId] = useState("");
  const [yearId, setYearId] = useState("");
  const [fipeResult, setFipeResult] = useState<any>(null);
  const [vehiclePlate, setVehiclePlate] = useState(preAnalysis?.vehicle_plate || "");
  const [loadingFipe, setLoadingFipe] = useState(false);
  const [savingFipe, setSavingFipe] = useState(false);

  useEffect(() => {
    setVehiclePlate(preAnalysis?.vehicle_plate || "");
  }, [preAnalysis?.id, preAnalysis?.vehicle_plate]);

  useEffect(() => {
    if (!showFipe) return;
    setBrands([]);
    setModels([]);
    setYears([]);
    setBrandId("");
    setModelId("");
    setYearId("");
    setFipeResult(null);
    setLoadingFipe(true);
    apiFetch(`/api/admin/fipe/brands?type=${fipeType}`)
      .then((res) => setBrands(res.brands || []))
      .catch((err) => onToast(err.message || "Erro ao carregar marcas FIPE."))
      .finally(() => setLoadingFipe(false));
  }, [showFipe, fipeType]);

  async function handleSelectBrand(nextBrand: string) {
    setBrandId(nextBrand);
    setModelId("");
    setYearId("");
    setModels([]);
    setYears([]);
    setFipeResult(null);
    if (!nextBrand) return;
    setLoadingFipe(true);
    try {
      const res = await apiFetch(
        `/api/admin/fipe/models?type=${fipeType}&brandId=${encodeURIComponent(nextBrand)}`
      );
      setModels(res.models || []);
    } catch (err: any) {
      onToast(err.message || "Erro ao buscar modelos FIPE.");
    } finally {
      setLoadingFipe(false);
    }
  }

  async function handleSelectModel(nextModel: string) {
    setModelId(nextModel);
    setYearId("");
    setYears([]);
    setFipeResult(null);
    if (!nextModel || !brandId) return;
    setLoadingFipe(true);
    try {
      const res = await apiFetch(
        `/api/admin/fipe/years?type=${fipeType}&brandId=${encodeURIComponent(brandId)}&modelId=${encodeURIComponent(nextModel)}`
      );
      setYears(res.years || []);
    } catch (err: any) {
      onToast(err.message || "Erro ao buscar anos FIPE.");
    } finally {
      setLoadingFipe(false);
    }
  }

  async function handleSelectYear(nextYear: string) {
    setYearId(nextYear);
    setFipeResult(null);
    if (!nextYear || !brandId || !modelId) return;
    setLoadingFipe(true);
    try {
      const res = await apiFetch(
        `/api/admin/fipe/price?type=${fipeType}&brandId=${encodeURIComponent(brandId)}&modelId=${encodeURIComponent(modelId)}&yearId=${encodeURIComponent(nextYear)}`
      );
      setFipeResult(res.fipe || null);
    } catch (err: any) {
      onToast(err.message || "Erro ao consultar preço FIPE.");
    } finally {
      setLoadingFipe(false);
    }
  }

  async function handleRunBureau() {
    setRunningBureau(true);
    try {
      const res = await apiFetch(`/api/admin/pre-analyses/${preAnalysis.id}/check-bureau`, {
        method: "POST",
      });
      onUpdated(res.preAnalysis, res.checks || []);
      onToast("Consulta de Bureau concluída! Score composto recalculado.");
    } catch (err: any) {
      onToast(err.message || "Falha ao consultar Bureau de Crédito.");
    } finally {
      setRunningBureau(false);
    }
  }

  async function handleRunAiDocs() {
    setRunningAi(true);
    try {
      const res = await apiFetch(`/api/admin/pre-analyses/${preAnalysis.id}/analyze-docs`, {
        method: "POST",
      });
      onUpdated(res.preAnalysis, res.checks || []);
      onToast("Análise documental concluída! Score composto atualizado.");
    } catch (err: any) {
      onToast(err.message || "Falha ao analisar documentos.");
    } finally {
      setRunningAi(false);
    }
  }

  async function handleApplyFipe() {
    if (!fipeResult) return;
    setSavingFipe(true);
    try {
      const modelLabel = `${fipeResult.brand} ${fipeResult.model} (${fipeResult.year})`;
      const res = await apiFetch(`/api/admin/pre-analyses/${preAnalysis.id}/fipe`, {
        method: "POST",
        body: JSON.stringify({
          code: fipeResult.code,
          modelLabel,
          numericValue: fipeResult.numericValue,
          vehiclePlate,
          referenceMonth: fipeResult.referenceMonth,
        }),
      });
      onUpdated(res.preAnalysis, res.checks || []);
      setShowFipe(false);
      onToast("Valor FIPE oficial aplicado à garantia e Score recalculado!");
    } catch (err: any) {
      onToast(err.message || "Falha ao salvar valor FIPE.");
    } finally {
      setSavingFipe(false);
    }
  }

  const bureau = preAnalysis.bureau_payload;
  const aiDoc = preAnalysis.ai_doc_analysis;
  const declaredTotalIncome =
    Number(preAnalysis.monthly_income || 0) + Number(preAnalysis.other_income || 0);

  return (
    <div
      className="card stack-md"
      style={{
        background: "linear-gradient(160deg, #faf6ff 0%, #f4fdf9 100%)",
        borderColor: "var(--brand-soft-border)",
      }}
    >
      <div className="flex-between flex-wrap">
        <div className="flex-row">
          <div className="kpi-icon purple">
            <SearchCheck size={18} />
          </div>
          <div>
            <div className="fw-700" style={{ fontSize: 15.5 }}>
              Análise de Crédito Real (Bureau • IA Documental • FIPE)
            </div>
            <div className="text-xs text-secondary">
              Valide CPF/restrições, audite comprovantes com IA e confira valor real de veículos — o
              Score Composto é recalculado automaticamente.
            </div>
          </div>
        </div>

        <div className="flex-row flex-wrap">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleRunBureau}
            disabled={runningBureau}
          >
            <RefreshCw size={13} />
            {runningBureau ? "Consultando Bureau..." : "Consultar Bureau (CPF)"}
          </button>
          <button
            type="button"
            className="btn btn-mint btn-sm"
            onClick={handleRunAiDocs}
            disabled={runningAi}
          >
            <Sparkles size={13} />
            {runningAi
              ? "Analisando Anexos..."
              : `Auditar Docs IA (${documentsCount})`}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowFipe((v) => !v)}
          >
            <Car size={13} /> {showFipe ? "Fechar FIPE" : "Consultar FIPE"}
          </button>
        </div>
      </div>

      {/* Results Row: Bureau + AI OCR */}
      <div className="grid-2">
        {/* Bureau Result */}
        <div className="card stack-sm" style={{ padding: 16 }}>
          <div className="flex-between">
            <div className="fw-700 text-sm flex-row">
              <ShieldCheck size={15} style={{ color: "var(--brand-primary)" }} />
              Bureau de Crédito Externo
            </div>
            {preAnalysis.bureau_status && preAnalysis.bureau_status !== "nao_consultado" ? (
              <span
                className={`badge ${
                  bureau?.isSimulated
                    ? "badge-warning"
                    : preAnalysis.bureau_status === "limpo"
                    ? "badge-success"
                    : "badge-danger"
                }`}
              >
                {bureau?.isSimulated
                  ? "Simulação"
                  : preAnalysis.bureau_status === "limpo"
                  ? "Sem Restrições"
                  : "Com Restrições"}
              </span>
            ) : (
              <span className="badge badge-neutral">Não consultado</span>
            )}
          </div>

          {preAnalysis.bureau_status && preAnalysis.bureau_status !== "nao_consultado" ? (
            <>
              <div className="grid-3" style={{ gap: 10 }}>
                <div style={{ background: "var(--bg-canvas)", padding: 10, borderRadius: 10 }}>
                  <div className="text-xs text-muted">SCORE BUREAU</div>
                  <div className="mono fw-700" style={{ fontSize: 18, color: "var(--brand-primary)" }}>
                    {preAnalysis.bureau_score ?? "—"}
                  </div>
                </div>
                <div style={{ background: "var(--bg-canvas)", padding: 10, borderRadius: 10 }}>
                  <div className="text-xs text-muted">RESTRIÇÕES</div>
                  <div
                    className="mono fw-700"
                    style={{
                      fontSize: 18,
                      color:
                        Number(preAnalysis.bureau_restrictions_count || 0) > 0
                          ? "var(--danger-text)"
                          : "var(--success-text)",
                    }}
                  >
                    {preAnalysis.bureau_restrictions_count || 0}
                  </div>
                </div>
                <div style={{ background: "var(--bg-canvas)", padding: 10, borderRadius: 10 }}>
                  <div className="text-xs text-muted">TOTAL PENDENTE</div>
                  <div className="mono fw-700" style={{ fontSize: 14 }}>
                    {formatBRL(preAnalysis.bureau_restrictions_total || 0)}
                  </div>
                </div>
              </div>
              <div className="text-xs text-secondary">{bureau?.summary}</div>
              {preAnalysis.bureau_checked_at && (
                <div className="text-xs text-muted">
                  Consultado em {formatDateTimeBR(preAnalysis.bureau_checked_at)} • Provedor:{" "}
                  <span className="mono">{preAnalysis.bureau_provider}</span>
                </div>
              )}
            </>
          ) : (
            <div className="text-xs text-muted">
              Clique em <strong>Consultar Bureau (CPF)</strong> para verificar restrições, protestos
              e Score de mercado (Asaas/Serasa, Assertiva, Infosimples ou modo simulação).
            </div>
          )}
        </div>

        {/* AI Document OCR Result */}
        <div className="card stack-sm" style={{ padding: 16 }}>
          <div className="flex-between">
            <div className="fw-700 text-sm flex-row">
              <Cpu size={15} style={{ color: "var(--brand-mint)" }} />
              Auditoria Documental &amp; Antifraude (IA)
            </div>
            {aiDoc ? (
              <span
                className={`badge ${
                  aiDoc.fraudRisk === "alto"
                    ? "badge-danger"
                    : aiDoc.fraudRisk === "medio" || aiDoc.status === "divergencia"
                    ? "badge-warning"
                    : "badge-success"
                }`}
              >
                Risco {aiDoc.fraudRisk === "alto" ? "Alto" : aiDoc.fraudRisk === "medio" ? "Médio" : "Baixo"}
              </span>
            ) : (
              <span className="badge badge-neutral">Não auditado</span>
            )}
          </div>

          {aiDoc ? (
            <>
              <div className="grid-2" style={{ gap: 10 }}>
                <div style={{ background: "var(--bg-canvas)", padding: 10, borderRadius: 10 }}>
                  <div className="text-xs text-muted">RENDA DECLARADA</div>
                  <div className="mono fw-700" style={{ fontSize: 15 }}>
                    {formatBRL(declaredTotalIncome)}
                  </div>
                </div>
                <div style={{ background: "var(--bg-canvas)", padding: 10, borderRadius: 10 }}>
                  <div className="text-xs text-muted">RENDA COMPROVADA (IA)</div>
                  <div
                    className="mono fw-700"
                    style={{
                      fontSize: 15,
                      color: aiDoc.verifiedMonthlyIncome
                        ? "var(--success-text)"
                        : "var(--ink-muted)",
                    }}
                  >
                    {aiDoc.verifiedMonthlyIncome
                      ? formatBRL(aiDoc.verifiedMonthlyIncome)
                      : "Não extraída"}
                  </div>
                </div>
              </div>

              <div className="text-xs text-secondary">{aiDoc.executiveSummary}</div>

              {Array.isArray(aiDoc.divergences) && aiDoc.divergences.length > 0 && (
                <div className="alert alert-danger" style={{ padding: "8px 10px", fontSize: 12 }}>
                  <ShieldAlert size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong>Divergências detectadas:</strong>{" "}
                    {aiDoc.divergences.join(" • ")}
                  </div>
                </div>
              )}

              {Array.isArray(aiDoc.verifiedFacts) && aiDoc.verifiedFacts.length > 0 && (
                <div className="text-xs" style={{ color: "var(--success-text)" }}>
                  <CheckCircle2 size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
                  {aiDoc.verifiedFacts.slice(0, 2).join(" • ")}
                </div>
              )}
            </>
          ) : (
            <div className="text-xs text-muted">
              Clique em <strong>Auditar Docs IA</strong> para ler holerites, extratos, RG/CNH e
              selfie KYC automaticamente e detectar divergências de renda ou identidade.
            </div>
          )}
        </div>
      </div>

      {/* FIPE Saved Summary */}
      {preAnalysis.vehicle_fipe_value && Number(preAnalysis.vehicle_fipe_value) > 0 && (
        <div className="alert alert-success" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <div className="flex-row">
            <Car size={16} />
            <span>
              <strong>Garantia Veicular Validada na Tabela FIPE:</strong>{" "}
              {preAnalysis.vehicle_fipe_model}{" "}
              {preAnalysis.vehicle_plate ? `• Placa ${preAnalysis.vehicle_plate}` : ""} —{" "}
              <strong className="mono">{formatBRL(preAnalysis.vehicle_fipe_value)}</strong>
            </span>
          </div>
          {preAnalysis.vehicle_fipe_code && (
            <span className="mono text-xs">FIPE {preAnalysis.vehicle_fipe_code}</span>
          )}
        </div>
      )}

      {/* Interactive Real Tabela FIPE Lookup */}
      {showFipe && (
        <div className="card stack-md" style={{ padding: 18 }}>
          <div className="flex-between flex-wrap">
            <div className="fw-700 text-sm flex-row">
              <Car size={16} style={{ color: "var(--brand-primary)" }} />
              Consulta Oficial Tabela FIPE (Tempo Real)
            </div>
            <div className="nu-sim-toggle">
              {(["carros", "motos", "caminhoes"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`nu-sim-toggle-btn ${fipeType === t ? "active" : ""}`}
                  onClick={() => setFipeType(t)}
                >
                  {t === "carros" ? "Carros" : t === "motos" ? "Motos" : "Caminhões"}
                </button>
              ))}
            </div>
          </div>

          <div className="form-grid-3">
            <div className="form-field">
              <label className="form-label">Marca</label>
              <select
                className="form-select"
                value={brandId}
                onChange={(e) => handleSelectBrand(e.target.value)}
                disabled={loadingFipe && brands.length === 0}
              >
                <option value="">Selecione a marca...</option>
                {brands.map((b) => (
                  <option key={b.codigo} value={b.codigo}>
                    {b.nome}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label className="form-label">Modelo</label>
              <select
                className="form-select"
                value={modelId}
                onChange={(e) => handleSelectModel(e.target.value)}
                disabled={!brandId || models.length === 0}
              >
                <option value="">Selecione o modelo...</option>
                {models.map((m) => (
                  <option key={m.codigo} value={String(m.codigo)}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label className="form-label">Ano / Combustível</label>
              <select
                className="form-select"
                value={yearId}
                onChange={(e) => handleSelectYear(e.target.value)}
                disabled={!modelId || years.length === 0}
              >
                <option value="">Selecione o ano...</option>
                {years.map((y) => (
                  <option key={y.codigo} value={y.codigo}>
                    {y.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex-between flex-wrap" style={{ gap: 12 }}>
            <div className="form-field" style={{ maxWidth: 200 }}>
              <label className="form-label">Placa (opcional)</label>
              <input
                className="form-input mono"
                value={vehiclePlate}
                onChange={(e) => setVehiclePlate(e.target.value.toUpperCase().slice(0, 8))}
                placeholder="ABC1D23"
              />
            </div>

            {loadingFipe && <span className="text-xs text-muted">Consultando Tabela FIPE...</span>}

            {fipeResult && (
              <div className="flex-row flex-wrap">
                <div style={{ textAlign: "right" }}>
                  <div className="text-xs text-muted">
                    FIPE {fipeResult.code} • {fipeResult.referenceMonth}
                  </div>
                  <div className="mono fw-700" style={{ fontSize: 19, color: "var(--brand-primary)" }}>
                    {fipeResult.formattedValue}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-mint btn-sm"
                  onClick={handleApplyFipe}
                  disabled={savingFipe}
                >
                  {savingFipe ? "Aplicando..." : "Aplicar Valor FIPE na Análise"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Audit Trail */}
      {checks && checks.length > 0 && (
        <div className="stack-sm">
          <div className="text-xs fw-700 text-muted flex-row">
            <History size={13} /> HISTÓRICO DE AUDITORIA ({checks.length})
          </div>
          <div className="stack-sm" style={{ maxHeight: 150, overflowY: "auto" }}>
            {checks.slice(0, 6).map((c: any) => (
              <div key={c.id} className="file-chip">
                <div>
                  <div className="text-xs fw-700">
                    {c.check_type === "bureau"
                      ? "Bureau de Crédito"
                      : c.check_type === "ai_documents"
                      ? "Auditoria IA de Documentos"
                      : "Consulta Tabela FIPE"}{" "}
                    <span className="text-muted mono">({c.provider})</span>
                  </div>
                  <div className="text-xs text-secondary">{c.summary}</div>
                </div>
                <div className="text-xs text-muted nowrap">
                  {formatDateTimeBR(c.created_at)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
