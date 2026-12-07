import React, { useEffect, useState } from "react";
import {
  Copy,
  Database,
  Download,
  QrCode,
  Save,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import PwaInstallBanner from "../components/PwaInstallBanner";
import BrandMark from "../components/BrandMark";
import { useAdmin } from "./AdminLayout";

export default function AdminSettingsPage() {
  const { showToast, refreshProfile } = useAdmin();
  const [loading, setLoading] = useState(true);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [savingPix, setSavingPix] = useState(false);
  const [savingAnalysis, setSavingAnalysis] = useState(false);
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [clearConfirmText, setClearConfirmText] = useState("");
  const [clearingDemo, setClearingDemo] = useState(false);
  const [pixWebhookUrl, setPixWebhookUrl] = useState("");

  const [generalForm, setGeneralForm] = useState({
    companyName: "CredGestão Crédito Pessoal",
    ownerName: "Gestor de Crédito",
    ownerPhone: "",
    defaultInterestRate: "5.5",
    newAdminPassword: "",
    logoDataUrl: "",
    privacyPolicyText: "",
  });

  const [pixForm, setPixForm] = useState({
    provider: "chave_pix",
    pixKey: "credgestao@pix.com.br",
    merchantName: "CREDGESTAO CREDITO",
    merchantCity: "SAO PAULO",
    defaultLateFeePct: "2.0",
    defaultDailyInterestPct: "0.0333",
    asaasApiKey: "",
    asaasSandbox: true,
    wooviAppId: "",
    mercadoPagoToken: "",
    webhookSecret: "credgestao-pix-hook",
  });

  const [analysisForm, setAnalysisForm] = useState({
    bureauProvider: "simulacao",
    asaasApiKey: "",
    asaasSandbox: true,
    assertivaClientId: "",
    assertivaClientSecret: "",
    infosimplesToken: "",
    aiProvider: "gemini",
    geminiApiKey: "",
    openaiApiKey: "",
    hardRuleMaxRestrictionsValue: "1500",
    hardRuleMinBureauScore: "350",
    hardRuleMaxIncomeDivergencePct: "25",
  });

  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch("/api/admin/settings");
        if (res.general) {
          setGeneralForm({
            companyName: res.general.companyName || "CredGestão Crédito Pessoal",
            ownerName: res.general.ownerName || "Gestor de Crédito",
            ownerPhone: res.general.ownerPhone || "",
            defaultInterestRate: String(res.general.defaultInterestRate ?? 5.5),
            newAdminPassword: "",
            logoDataUrl: res.general.logoDataUrl || "",
            privacyPolicyText: res.general.privacyPolicyText || "",
          });
        }
        if (res.pix) {
          setPixForm({
            provider: res.pix.provider || "chave_pix",
            pixKey: res.pix.pixKey || "",
            merchantName: res.pix.merchantName || "CREDGESTAO CREDITO",
            merchantCity: res.pix.merchantCity || "SAO PAULO",
            defaultLateFeePct: String(res.pix.defaultLateFeePct ?? 2.0),
            defaultDailyInterestPct: String(res.pix.defaultDailyInterestPct ?? 0.0333),
            asaasApiKey: res.pix.asaasApiKey || "",
            asaasSandbox: res.pix.asaasSandbox !== undefined ? Boolean(res.pix.asaasSandbox) : true,
            wooviAppId: res.pix.wooviAppId || "",
            mercadoPagoToken: res.pix.mercadoPagoToken || "",
            webhookSecret: res.pix.webhookSecret || "credgestao-pix-hook",
          });
        }
        if (res.creditAnalysis) {
          setAnalysisForm({
            bureauProvider: res.creditAnalysis.bureauProvider || "simulacao",
            asaasApiKey: res.creditAnalysis.asaasApiKey || "",
            asaasSandbox:
              res.creditAnalysis.asaasSandbox !== undefined
                ? Boolean(res.creditAnalysis.asaasSandbox)
                : true,
            assertivaClientId: res.creditAnalysis.assertivaClientId || "",
            assertivaClientSecret: res.creditAnalysis.assertivaClientSecret || "",
            infosimplesToken: res.creditAnalysis.infosimplesToken || "",
            aiProvider: res.creditAnalysis.aiProvider || "gemini",
            geminiApiKey: res.creditAnalysis.geminiApiKey || "",
            openaiApiKey: res.creditAnalysis.openaiApiKey || "",
            hardRuleMaxRestrictionsValue: String(
              res.creditAnalysis.hardRuleMaxRestrictionsValue ?? 1500
            ),
            hardRuleMinBureauScore: String(res.creditAnalysis.hardRuleMinBureauScore ?? 350),
            hardRuleMaxIncomeDivergencePct: String(
              res.creditAnalysis.hardRuleMaxIncomeDivergencePct ?? 25
            ),
          });
        }
        if (res.pixWebhookUrl) setPixWebhookUrl(res.pixWebhookUrl);
      } catch (err: any) {
        showToast(err.message || "Erro ao carregar configurações.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  function handleLogoFile(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("Envie uma imagem válida (PNG, JPG, WebP ou SVG).");
      return;
    }
    if (file.size > 320 * 1024) {
      showToast("O logotipo deve ter no máximo 320 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setGeneralForm((prev) => ({ ...prev, logoDataUrl: String(reader.result || "") }));
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveGeneral(e: React.FormEvent) {
    e.preventDefault();
    setSavingGeneral(true);
    try {
      await apiFetch("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({ general: generalForm }),
      });
      await refreshProfile();
      setGeneralForm((prev) => ({ ...prev, newAdminPassword: "" }));
      showToast("Configurações gerais, logo e política LGPD salvas com sucesso!");
    } catch (err: any) {
      showToast(err.message || "Erro ao salvar configurações.");
    } finally {
      setSavingGeneral(false);
    }
  }

  async function handleDownloadBackup() {
    setDownloadingBackup(true);
    try {
      const backup = await apiFetch("/api/admin/backup");
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `credgestao-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Backup completo baixado com sucesso!");
    } catch (err: any) {
      showToast(err.message || "Erro ao gerar backup.");
    } finally {
      setDownloadingBackup(false);
    }
  }

  async function handleClearDemoData(e: React.FormEvent) {
    e.preventDefault();
    if (clearConfirmText.trim().toUpperCase() !== "LIMPAR") {
      showToast('Digite exatamente "LIMPAR" para confirmar.');
      return;
    }
    setClearingDemo(true);
    try {
      const res = await apiFetch<{ message?: string }>("/api/admin/clear-demo-data", {
        method: "POST",
        body: JSON.stringify({ confirmText: clearConfirmText }),
      });
      setClearConfirmText("");
      showToast(res.message || "Dados de demonstração removidos com sucesso!");
    } catch (err: any) {
      showToast(err.message || "Erro ao limpar dados.");
    } finally {
      setClearingDemo(false);
    }
  }

  async function handleSavePix(e: React.FormEvent) {
    e.preventDefault();
    setSavingPix(true);
    try {
      await apiFetch("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({
          pix: {
            ...pixForm,
            defaultLateFeePct: Number(pixForm.defaultLateFeePct),
            defaultDailyInterestPct: Number(pixForm.defaultDailyInterestPct),
          },
        }),
      });
      showToast("Configurações de PIX Automático e Multa/Juros salvas!");
    } catch (err: any) {
      showToast(err.message || "Erro ao salvar PIX.");
    } finally {
      setSavingPix(false);
    }
  }

  async function handleSaveAnalysis(e: React.FormEvent) {
    e.preventDefault();
    setSavingAnalysis(true);
    try {
      await apiFetch("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({
          creditAnalysis: {
            ...analysisForm,
            hardRuleMaxRestrictionsValue: Number(analysisForm.hardRuleMaxRestrictionsValue),
            hardRuleMinBureauScore: Number(analysisForm.hardRuleMinBureauScore),
            hardRuleMaxIncomeDivergencePct: Number(analysisForm.hardRuleMaxIncomeDivergencePct),
          },
        }),
      });
      showToast("Configurações de Análise de Crédito Real (Bureau + IA) salvas!");
    } catch (err: any) {
      showToast(err.message || "Erro ao salvar configurações de análise.");
    } finally {
      setSavingAnalysis(false);
    }
  }

  if (loading) return <div className="card empty-state">Carregando configurações...</div>;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Configurações, Análise Real e PIX</h1>
          <p className="page-subtitle">
            Configure marca/logo, política LGPD, Bureau de Crédito, IA documental, PIX automático e
            backup completo da operação.
          </p>
        </div>
      </div>

      <PwaInstallBanner />

      <div className="grid-2">
        {/* General Settings */}
        <form className="card stack-md" onSubmit={handleSaveGeneral}>
          <div className="flex-row">
            <Settings size={17} />
            <h2 className="card-title">Identidade, Logo e Política LGPD</h2>
          </div>

          <div
            className="flex-between flex-wrap"
            style={{
              background: "var(--bg-canvas)",
              padding: 14,
              borderRadius: 14,
              border: "1px solid var(--border-subtle)",
            }}
          >
            <div className="flex-row">
              <BrandMark logoDataUrl={generalForm.logoDataUrl} size={48} />
              <div>
                <div className="fw-700 text-sm">Logotipo da Empresa</div>
                <div className="text-xs text-muted">
                  PNG, JPG, WebP ou SVG (até 320 KB). Exibido na Home, Painel e Portal.
                </div>
              </div>
            </div>
            <div className="flex-row">
              <label className="btn btn-secondary btn-sm">
                <Upload size={13} /> Enviar Logo
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={(e) => handleLogoFile(e.target.files?.[0] || null)}
                />
              </label>
              {generalForm.logoDataUrl && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setGeneralForm((prev) => ({ ...prev, logoDataUrl: "" }))}
                >
                  Remover
                </button>
              )}
            </div>
          </div>

          <div className="form-grid">
            <div className="form-field full">
              <label className="form-label">Nome da Operação / Empresa</label>
              <input
                className="form-input"
                value={generalForm.companyName}
                onChange={(e) => setGeneralForm({ ...generalForm, companyName: e.target.value })}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label">Nome do Gestor / Credor</label>
              <input
                className="form-input"
                value={generalForm.ownerName}
                onChange={(e) => setGeneralForm({ ...generalForm, ownerName: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">WhatsApp de Atendimento / Alertas</label>
              <input
                className="form-input mono"
                value={generalForm.ownerPhone}
                onChange={(e) => setGeneralForm({ ...generalForm, ownerPhone: e.target.value })}
                placeholder="5511999990000"
              />
            </div>
            <div className="form-field">
              <label className="form-label">Taxa de Juros Padrão (% a.m.)</label>
              <input
                type="number"
                step="0.1"
                className="form-input mono"
                value={generalForm.defaultInterestRate}
                onChange={(e) =>
                  setGeneralForm({ ...generalForm, defaultInterestRate: e.target.value })
                }
              />
            </div>
            <div className="form-field">
              <label className="form-label">Nova Senha do Painel (opcional)</label>
              <input
                type="password"
                className="form-input"
                value={generalForm.newAdminPassword}
                onChange={(e) =>
                  setGeneralForm({ ...generalForm, newAdminPassword: e.target.value })
                }
                placeholder="Deixe vazio para manter atual"
              />
            </div>
            <div className="form-field full">
              <label className="form-label">
                Texto personalizado da Política de Privacidade / LGPD (opcional)
              </label>
              <textarea
                className="form-textarea"
                style={{ minHeight: 74 }}
                value={generalForm.privacyPolicyText}
                onChange={(e) =>
                  setGeneralForm({ ...generalForm, privacyPolicyText: e.target.value })
                }
                placeholder="Deixe em branco para usar o texto-modelo LGPD (Lei nº 13.709/2018) já incluído na pré-análise."
              />
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="btn btn-primary" disabled={savingGeneral}>
              <Save size={15} /> {savingGeneral ? "Salvando..." : "Salvar Geral"}
            </button>
          </div>
        </form>

        {/* PIX & Late Charges Settings */}
        <form className="card stack-md" onSubmit={handleSavePix}>
          <div className="flex-row">
            <QrCode size={17} style={{ color: "var(--brand-primary)" }} />
            <h2 className="card-title">PIX Automático e Encargos de Atraso</h2>
          </div>

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">Multa por Atraso Padrão (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                className="form-input mono"
                value={pixForm.defaultLateFeePct}
                onChange={(e) => setPixForm({ ...pixForm, defaultLateFeePct: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">Juros Moratórios ao Dia (%)</label>
              <input
                type="number"
                step="0.0001"
                min="0"
                className="form-input mono"
                value={pixForm.defaultDailyInterestPct}
                onChange={(e) =>
                  setPixForm({ ...pixForm, defaultDailyInterestPct: e.target.value })
                }
              />
              <span className="text-xs text-muted">0,0333%/dia ≈ 1% ao mês</span>
            </div>

            <div className="form-field full">
              <label className="form-label">Modo de Geração e Baixa PIX</label>
              <select
                className="form-select"
                value={pixForm.provider}
                onChange={(e) => setPixForm({ ...pixForm, provider: e.target.value })}
              >
                <option value="chave_pix">
                  Chave PIX Própria (QR Code EMV Bacen imediato — sem taxa de gateway)
                </option>
                <option value="asaas">Asaas (QR Code + Baixa 100% Automática via Webhook)</option>
                <option value="woovi">
                  Woovi / OpenPix (QR Code + Baixa 100% Automática via Webhook)
                </option>
                <option value="mercadopago">
                  Mercado Pago (QR Code + Baixa 100% Automática via Webhook)
                </option>
              </select>
            </div>

            <div className="form-field full">
              <label className="form-label">Sua Chave PIX (CPF, CNPJ, E-mail, Telefone ou Aleatória)</label>
              <input
                className="form-input mono"
                value={pixForm.pixKey}
                onChange={(e) => setPixForm({ ...pixForm, pixKey: e.target.value })}
                placeholder="ex: 11999998888 ou seu@email.com"
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label">Nome Recebedor no PIX</label>
              <input
                className="form-input"
                maxLength={25}
                value={pixForm.merchantName}
                onChange={(e) => setPixForm({ ...pixForm, merchantName: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">Cidade Recebedor</label>
              <input
                className="form-input"
                maxLength={15}
                value={pixForm.merchantCity}
                onChange={(e) => setPixForm({ ...pixForm, merchantCity: e.target.value })}
              />
            </div>

            {pixForm.provider === "asaas" && (
              <div className="form-field full">
                <label className="form-label">Asaas API Key</label>
                <input
                  type="password"
                  className="form-input"
                  value={pixForm.asaasApiKey}
                  onChange={(e) => setPixForm({ ...pixForm, asaasApiKey: e.target.value })}
                />
              </div>
            )}

            {pixForm.provider === "woovi" && (
              <div className="form-field full">
                <label className="form-label">Woovi / OpenPix AppID</label>
                <input
                  type="password"
                  className="form-input"
                  value={pixForm.wooviAppId}
                  onChange={(e) => setPixForm({ ...pixForm, wooviAppId: e.target.value })}
                />
              </div>
            )}

            {pixForm.provider === "mercadopago" && (
              <div className="form-field full">
                <label className="form-label">Mercado Pago Access Token</label>
                <input
                  type="password"
                  className="form-input"
                  value={pixForm.mercadoPagoToken}
                  onChange={(e) => setPixForm({ ...pixForm, mercadoPagoToken: e.target.value })}
                />
              </div>
            )}
          </div>

          <div className="card" style={{ background: "var(--bg-subtle)", padding: 12 }}>
            <div className="fw-600 text-xs" style={{ marginBottom: 4 }}>
              Webhook de Baixa Automática PIX (Asaas / Woovi / Mercado Pago)
            </div>
            <div className="flex-row flex-wrap">
              <div className="link-box" style={{ fontSize: 11 }}>
                {pixWebhookUrl}
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  navigator.clipboard.writeText(pixWebhookUrl);
                  showToast("URL do Webhook PIX copiada!");
                }}
              >
                <Copy size={12} /> Copiar
              </button>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="btn btn-primary" disabled={savingPix}>
              <Save size={15} /> {savingPix ? "Salvando..." : "Salvar PIX e Multas"}
            </button>
          </div>
        </form>
      </div>

      {/* Real Credit Analysis Engine Settings */}
      <form className="card stack-md" onSubmit={handleSaveAnalysis}>
        <div className="flex-row">
          <ShieldCheck size={18} style={{ color: "var(--brand-primary)" }} />
          <div>
            <h2 className="card-title">Análise de Crédito Real (Bureau • IA Documental • Regras de Corte)</h2>
            <div className="text-xs text-muted">
              Conecte seu provedor de consulta CPF/Serasa, chave de IA para leitura automática de
              holerites/extratos e defina as regras automáticas de bloqueio.
            </div>
          </div>
        </div>

        <div className="grid-2">
          <div className="stack-md">
            <div className="form-field">
              <label className="form-label">Provedor de Bureau de Crédito (CPF / Serasa)</label>
              <select
                className="form-select"
                value={analysisForm.bureauProvider}
                onChange={(e) =>
                  setAnalysisForm({ ...analysisForm, bureauProvider: e.target.value })
                }
              >
                <option value="simulacao">
                  Modo Simulação / Testes (gratuito — gera cenários determinísticos por CPF)
                </option>
                <option value="asaas_serasa">
                  Asaas Credit Bureau / Serasa (consulta real pay-per-use)
                </option>
                <option value="assertiva">
                  Assertiva Crédito Mix (OAuth2 — CPF, Score, Restrições e Renda Presumida)
                </option>
                <option value="infosimples">
                  Infosimples — Situação Cadastral Receita Federal (CPF)
                </option>
              </select>
            </div>

            {analysisForm.bureauProvider === "asaas_serasa" && (
              <>
                <div className="form-field">
                  <label className="form-label">
                    Asaas API Key (deixe vazio para reaproveitar a chave do PIX)
                  </label>
                  <input
                    type="password"
                    className="form-input"
                    value={analysisForm.asaasApiKey}
                    onChange={(e) =>
                      setAnalysisForm({ ...analysisForm, asaasApiKey: e.target.value })
                    }
                    placeholder="$aact_..."
                  />
                </div>
                <label className={`checkbox-card ${analysisForm.asaasSandbox ? "checked" : ""}`}>
                  <input
                    type="checkbox"
                    checked={analysisForm.asaasSandbox}
                    onChange={(e) =>
                      setAnalysisForm({ ...analysisForm, asaasSandbox: e.target.checked })
                    }
                  />
                  <span className="text-sm fw-600">Usar ambiente Sandbox Asaas (testes)</span>
                </label>
              </>
            )}

            {analysisForm.bureauProvider === "assertiva" && (
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">Assertiva Client ID</label>
                  <input
                    className="form-input"
                    value={analysisForm.assertivaClientId}
                    onChange={(e) =>
                      setAnalysisForm({ ...analysisForm, assertivaClientId: e.target.value })
                    }
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Assertiva Client Secret</label>
                  <input
                    type="password"
                    className="form-input"
                    value={analysisForm.assertivaClientSecret}
                    onChange={(e) =>
                      setAnalysisForm({ ...analysisForm, assertivaClientSecret: e.target.value })
                    }
                  />
                </div>
              </div>
            )}

            {analysisForm.bureauProvider === "infosimples" && (
              <div className="form-field">
                <label className="form-label">Token API Infosimples</label>
                <input
                  type="password"
                  className="form-input"
                  value={analysisForm.infosimplesToken}
                  onChange={(e) =>
                    setAnalysisForm({ ...analysisForm, infosimplesToken: e.target.value })
                  }
                />
              </div>
            )}
          </div>

          <div className="stack-md">
            <div className="form-field">
              <label className="form-label">Motor de IA para OCR de Documentos (Holerite / Extrato / RG)</label>
              <select
                className="form-select"
                value={analysisForm.aiProvider}
                onChange={(e) => setAnalysisForm({ ...analysisForm, aiProvider: e.target.value })}
              >
                <option value="gemini">
                  Google Gemini 2.5 Flash (lê PDF e fotos de holerite/extrato/RG)
                </option>
                <option value="openai">OpenAI GPT-4o-mini Vision (lê fotos de documentos)</option>
                <option value="heuristica">
                  Apenas Auditoria Estrutural (sem chave de IA — valida presença de anexos)
                </option>
              </select>
            </div>

            {analysisForm.aiProvider === "gemini" && (
              <div className="form-field">
                <label className="form-label">Google Gemini API Key</label>
                <input
                  type="password"
                  className="form-input"
                  value={analysisForm.geminiApiKey}
                  onChange={(e) =>
                    setAnalysisForm({ ...analysisForm, geminiApiKey: e.target.value })
                  }
                  placeholder="AIza..."
                />
              </div>
            )}

            {analysisForm.aiProvider === "openai" && (
              <div className="form-field">
                <label className="form-label">OpenAI API Key</label>
                <input
                  type="password"
                  className="form-input"
                  value={analysisForm.openaiApiKey}
                  onChange={(e) =>
                    setAnalysisForm({ ...analysisForm, openaiApiKey: e.target.value })
                  }
                  placeholder="sk-..."
                />
              </div>
            )}

            <div className="form-grid-3">
              <div className="form-field">
                <label className="form-label">Score Mínimo Bureau</label>
                <input
                  type="number"
                  min="0"
                  max="1000"
                  className="form-input mono"
                  value={analysisForm.hardRuleMinBureauScore}
                  onChange={(e) =>
                    setAnalysisForm({ ...analysisForm, hardRuleMinBureauScore: e.target.value })
                  }
                />
              </div>
              <div className="form-field">
                <label className="form-label">Restrição Máx. (R$)</label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  className="form-input mono"
                  value={analysisForm.hardRuleMaxRestrictionsValue}
                  onChange={(e) =>
                    setAnalysisForm({
                      ...analysisForm,
                      hardRuleMaxRestrictionsValue: e.target.value,
                    })
                  }
                />
              </div>
              <div className="form-field">
                <label className="form-label">Diverg. Renda (%)</label>
                <input
                  type="number"
                  min="5"
                  max="100"
                  className="form-input mono"
                  value={analysisForm.hardRuleMaxIncomeDivergencePct}
                  onChange={(e) =>
                    setAnalysisForm({
                      ...analysisForm,
                      hardRuleMaxIncomeDivergencePct: e.target.value,
                    })
                  }
                />
              </div>
            </div>
          </div>
        </div>

        <div className="alert alert-info text-xs">
          <span>
            <strong>Tabela FIPE Oficial:</strong> já funciona 100% em tempo real e sem necessidade de
            chave paga dentro de qualquer relatório de pré-análise.
          </span>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="submit" className="btn btn-primary" disabled={savingAnalysis}>
            <Save size={15} /> {savingAnalysis ? "Salvando..." : "Salvar Análise de Crédito Real"}
          </button>
        </div>
      </form>

      {/* Full Backup (Contract Clause 8.6) & Clear Demo Data */}
      <div className="grid-2">
        <div className="card stack-md">
          <div className="flex-row">
            <Database size={18} style={{ color: "var(--brand-primary)" }} />
            <div>
              <h2 className="card-title">Exportar Backup Completo (LGPD / Cláusula 8.6)</h2>
              <div className="text-xs text-muted">
                Baixe uma cópia integral em JSON de todos os clientes, contratos, parcelas,
                pagamentos, pré-análises, histórico de cobranças e auditorias.
              </div>
            </div>
          </div>
          <div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleDownloadBackup}
              disabled={downloadingBackup}
            >
              <Download size={15} />{" "}
              {downloadingBackup ? "Gerando Backup..." : "Baixar Backup Completo (.json)"}
            </button>
          </div>
        </div>

        <form className="card stack-md" onSubmit={handleClearDemoData}>
          <div className="flex-row">
            <Trash2 size={18} style={{ color: "var(--danger-text)" }} />
            <div>
              <h2 className="card-title">Limpar Dados de Demonstração</h2>
              <div className="text-xs text-muted">
                Remove todos os clientes, contratos, parcelas, pré-análises e históricos de teste
                para começar a operação real do zero (mantém configurações e régua WhatsApp).
              </div>
            </div>
          </div>
          <div className="flex-row flex-wrap">
            <input
              className="form-input mono"
              style={{ maxWidth: 210 }}
              value={clearConfirmText}
              onChange={(e) => setClearConfirmText(e.target.value)}
              placeholder='Digite "LIMPAR"'
            />
            <button
              type="submit"
              className="btn btn-danger"
              disabled={clearingDemo || clearConfirmText.trim().toUpperCase() !== "LIMPAR"}
            >
              <Trash2 size={14} /> {clearingDemo ? "Limpando..." : "Zerar Base de Testes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
