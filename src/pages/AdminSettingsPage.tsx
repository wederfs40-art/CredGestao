import React, { useEffect, useState } from "react";
import { Copy, QrCode, Save, Settings } from "lucide-react";
import { apiFetch } from "../lib/api";
import PwaInstallBanner from "../components/PwaInstallBanner";
import { useAdmin } from "./AdminLayout";

export default function AdminSettingsPage() {
  const { showToast, refreshProfile } = useAdmin();
  const [loading, setLoading] = useState(true);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [savingPix, setSavingPix] = useState(false);
  const [pixWebhookUrl, setPixWebhookUrl] = useState("");

  const [generalForm, setGeneralForm] = useState({
    companyName: "CredGestão Crédito Pessoal",
    ownerName: "Gestor de Crédito",
    ownerPhone: "",
    defaultInterestRate: "5.5",
    newAdminPassword: "",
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
        if (res.pixWebhookUrl) setPixWebhookUrl(res.pixWebhookUrl);
      } catch (err: any) {
        showToast(err.message || "Erro ao carregar configurações.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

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
      showToast("Configurações gerais salvas com sucesso!");
    } catch (err: any) {
      showToast(err.message || "Erro ao salvar configurações.");
    } finally {
      setSavingGeneral(false);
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

  if (loading) return <div className="card empty-state">Carregando configurações...</div>;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Configurações, PIX Automático e Multas</h1>
          <p className="page-subtitle">
            Personalize marca, senha, regras padrão de multa/juros de atraso e integração de PIX
            com baixa automática.
          </p>
        </div>
      </div>

      <PwaInstallBanner />

      <div className="grid-2">
        {/* General Settings */}
        <form className="card stack-md" onSubmit={handleSaveGeneral}>
          <div className="flex-row">
            <Settings size={17} />
            <h2 className="card-title">Identidade e Acesso Administrativo</h2>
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
              <label className="form-label">WhatsApp de Atendimento</label>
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
    </div>
  );
}
