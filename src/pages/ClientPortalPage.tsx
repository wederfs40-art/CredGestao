import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  PenTool,
  QrCode,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  apiFetch,
  buildWhatsAppUrl,
  clearPortalToken,
  formatBRL,
  formatDateBR,
  formatDateTimeBR,
  getDocumentDownloadUrl,
  getPortalToken,
  maskCpf,
  setPortalToken,
  translateCategory,
} from "../lib/api";
import {
  downloadAuthorizationTermPdf,
  downloadContractPdf,
  downloadDisbursementReceiptPdf,
  downloadReceiptPdf,
} from "../lib/pdf";
import { InstallmentStatusBadge } from "../components/ScoreVisuals";
import PwaInstallBanner from "../components/PwaInstallBanner";
import PixModal from "../components/PixModal";
import SignaturePadModal from "../components/SignaturePadModal";
import ContractSuccessModal from "../components/ContractSuccessModal";
import BrandMark from "../components/BrandMark";
import ThemeToggleButton from "../components/ThemeToggleButton";
import DeveloperCredits from "../components/DeveloperCredits";
import PortalEnterpriseCards from "../components/PortalEnterpriseCards";
import { useBranding } from "../lib/theme";

export default function ClientPortalPage() {
  const { token = "" } = useParams<{ token: string }>();
  const { branding, activeLogo } = useBranding();
  const [info, setInfo] = useState<{
    firstName: string;
    companyName: string;
    ownerPhone: string;
    logoDataUrl?: string;
  } | null>(null);
  const [infoError, setInfoError] = useState("");
  const [cpf, setCpf] = useState("");
  const [pin, setPin] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [portalData, setPortalData] = useState<any>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [contractFilter, setContractFilter] = useState<"todos" | "ativos" | "encerrados">("todos");
  const [activeTab, setActiveTab] = useState<"contratos" | "vencimentos" | "pagamentos" | "documentos">("contratos");

  // PIX modal state
  const [pixModalData, setPixModalData] = useState<{ charge: any; breakdown: any; subtitle: string } | null>(null);
  const [loadingPixId, setLoadingPixId] = useState<number | null>(null);

  // Signature & Celebratory Post-Signature modal state
  const [signingContract, setSigningContract] = useState<any>(null);
  const [celebratingContract, setCelebratingContract] = useState<any>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [hideValues, setHideValues] = useState(false);

  const displayBRL = (value: number) => (hideValues ? "R$ ••••••" : formatBRL(value));

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 3500);
  }

  async function loadPortalData() {
    if (!getPortalToken(token)) return;
    setLoadingData(true);
    try {
      const data = await apiFetch(`/api/portal/${encodeURIComponent(token)}/data`, {
        authMode: "portal",
        portalAccessToken: token,
      });
      setPortalData(data);
    } catch (err: any) {
      if (err.status === 401) {
        clearPortalToken(token);
        setPortalData(null);
      }
    } finally {
      setLoadingData(false);
    }
  }

  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch(`/api/portal/${encodeURIComponent(token)}/info`, {
          authMode: "none",
        });
        setInfo(res);
      } catch (err: any) {
        setInfoError(err.message || "Link exclusivo não encontrado.");
      }
      await loadPortalData();
    })();
  }, [token]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError("");
    setLoggingIn(true);
    try {
      const res = await apiFetch<{ token: string }>(`/api/portal/${encodeURIComponent(token)}/login`, {
        method: "POST",
        authMode: "none",
        body: JSON.stringify({ cpf, pin }),
      });
      setPortalToken(token, res.token);
      await loadPortalData();
    } catch (err: any) {
      setLoginError(err.message || "Não foi possível entrar. Verifique CPF e PIN.");
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleOpenPix(inst: any, contractCode: string) {
    setLoadingPixId(inst.id);
    try {
      const res = await apiFetch(`/api/portal/${encodeURIComponent(token)}/pix/charge`, {
        method: "POST",
        authMode: "portal",
        portalAccessToken: token,
        body: JSON.stringify({ installmentId: inst.id }),
      });
      setPixModalData({
        charge: res.charge,
        breakdown: res.breakdown,
        subtitle: `${contractCode} • Parcela ${inst.installment_number} • Vencimento ${formatDateBR(inst.due_date_str)}`,
      });
    } catch (err: any) {
      showToast(err.message || "Erro ao gerar código PIX.");
    } finally {
      setLoadingPixId(null);
    }
  }

  async function handleSignContract(signatureDataUrl: string) {
    if (!signingContract) return;
    const signedRes = await apiFetch<{
      signedAt: string;
      signatureIp: string;
      signatureHash: string;
      signaturePlatform?: string;
      signatureDevice?: string;
      authorizationTermCode?: string;
      authorizationTermHash?: string;
    }>(
      `/api/portal/${encodeURIComponent(token)}/contracts/${signingContract.id}/sign`,
      {
        method: "POST",
        authMode: "portal",
        portalAccessToken: token,
        body: JSON.stringify({
          signatureDataUrl,
          acceptedTerms: true,
          deviceLabel: navigator.userAgent.slice(0, 72),
        }),
      }
    );
    const signedCopy = {
      ...signingContract,
      signed_at: signedRes.signedAt,
      signature_data_url: signatureDataUrl,
      signature_ip: signedRes.signatureIp,
      signature_hash: signedRes.signatureHash,
      signature_platform: signedRes.signaturePlatform,
      signature_device: signedRes.signatureDevice,
      authorization_term_code: signedRes.authorizationTermCode,
      authorization_term_hash: signedRes.authorizationTermHash,
    };
    showToast("Contrato assinado digitalmente! Certificado já disponível no PDF.");
    setCelebratingContract(signedCopy);
    await loadPortalData();
  }

  function handleLogout() {
    clearPortalToken(token);
    setPortalData(null);
    setPin("");
  }

  if (infoError) {
    return (
      <div className="auth-shell">
        <div className="auth-card" style={{ textAlign: "center" }}>
          <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>Link não encontrado</h1>
          <p className="text-secondary">{infoError}</p>
          <Link to="/" className="btn btn-primary btn-sm" style={{ marginTop: 12 }}>
            Voltar ao início
          </Link>
        </div>
      </div>
    );
  }

  if (!portalData) {
    return (
      <div className="auth-split">
        <div className="auth-brand-panel">
          <Link to="/" className="flex-row">
            <BrandMark
              logoDataUrl={activeLogo || info?.logoDataUrl}
              label={branding.brandInitials}
              inverse
            />
            <div>
              <div className="fw-700" style={{ fontSize: 18, letterSpacing: "-0.03em" }}>
                {branding.tradeName || info?.companyName}
              </div>
              <div style={{ fontSize: 12, opacity: 0.78 }}>Área Exclusiva do Cliente</div>
            </div>
          </Link>

          <div style={{ maxWidth: 420 }}>
            <h2
              style={{
                margin: "0 0 14px",
                fontSize: 36,
                fontWeight: 800,
                letterSpacing: "-0.04em",
                lineHeight: 1.08,
              }}
            >
              Seus contratos e pagamentos em um só lugar.
            </h2>
            <p style={{ margin: 0, fontSize: 15.5, color: "rgba(255,255,255,0.84)" }}>
              Acesse seu link pessoal protegido por CPF e PIN de 6 dígitos para acompanhar parcelas,
              assinar digitalmente e pagar com PIX na hora.
            </p>

            <div className="auth-highlight-list">
              <div className="auth-highlight-item">
                <span className="auth-highlight-dot">
                  <CheckCircle2 size={15} />
                </span>
                PIX Copia e Cola com valor atualizado
              </div>
              <div className="auth-highlight-item">
                <span className="auth-highlight-dot">
                  <CheckCircle2 size={15} />
                </span>
                Contrato digital com certificado SHA-256
              </div>
              <div className="auth-highlight-item">
                <span className="auth-highlight-dot">
                  <CheckCircle2 size={15} />
                </span>
                Recibos PDF sempre disponíveis
              </div>
            </div>
          </div>

          <div style={{ fontSize: 12.5, opacity: 0.72 }}>
            Ambiente individual criptografado
          </div>
        </div>

        <div className="auth-form-panel">
          <div className="auth-card">
            <div className="flex-row" style={{ marginBottom: 22 }}>
              <div className="brand-mark">CG</div>
              <div>
                <div className="fw-700" style={{ fontSize: 16 }}>
                  {info?.companyName || "Área Exclusiva do Cliente"}
                </div>
                <div className="text-xs text-muted">Acesso individual e protegido</div>
              </div>
            </div>

            <h1 style={{ margin: "0 0 6px", fontSize: 24, fontWeight: 800, letterSpacing: "-0.03em" }}>
              {info?.firstName ? `Olá, ${info.firstName}` : "Acesse seus contratos"}
            </h1>
            <p className="text-sm text-secondary" style={{ margin: "0 0 22px" }}>
              Confirme seu CPF e o código PIN de 6 dígitos enviado pelo gestor para acompanhar seus
              contratos, assinar digitalmente, pagar via PIX e baixar recibos.
            </p>

            {loginError && (
              <div className="alert alert-danger" style={{ marginBottom: 14 }}>
                {loginError}
              </div>
            )}

            <form className="stack-md" onSubmit={handleLogin}>
              <div className="form-field">
                <label className="form-label">Seu CPF</label>
                <input
                  className="form-input mono"
                  value={cpf}
                  onChange={(e) => setCpf(maskCpf(e.target.value))}
                  placeholder="000.000.000-00"
                  required
                />
              </div>
              <div className="form-field">
                <label className="form-label">Código PIN (6 dígitos)</label>
                <input
                  className="form-input mono"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="••••••"
                  required
                />
              </div>
              <button type="submit" className="btn btn-primary btn-lg" disabled={loggingIn} style={{ width: "100%" }}>
                <Lock size={15} /> {loggingIn ? "Verificando..." : "Entrar na Área do Cliente"}
              </button>
            </form>

            {info?.ownerPhone && (
              <div style={{ marginTop: 18, textAlign: "center" }}>
                <a
                  href={buildWhatsAppUrl(
                    info.ownerPhone,
                    "Olá! Preciso de ajuda com meu código PIN de acesso à área do cliente."
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs fw-600"
                  style={{ color: "var(--brand-primary)" }}
                >
                  Esqueceu seu código PIN? Fale com o gestor no WhatsApp →
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const { company, client, summary, contracts, upcomingInstallments, payments, documents } = portalData;
  const sessionToken = getPortalToken(token);

  const filteredContracts = (contracts || []).filter((c: any) => {
    if (contractFilter === "ativos") return c.status === "ativo" || c.status === "inadimplente";
    if (contractFilter === "encerrados") return c.status === "quitado" || c.status === "cancelado";
    return true;
  });

  return (
    <div className="public-shell">
      <div className="portal-container stack-lg">
        {/* PWA Install Banner */}
        <PwaInstallBanner compact />

        {/* Hero Balance Card */}
        <div className="portal-hero stack-md">
          <div className="flex-between flex-wrap" style={{ position: "relative", zIndex: 1 }}>
            <div className="flex-row">
              <BrandMark
                logoDataUrl={activeLogo || company.logoDataUrl || info?.logoDataUrl}
                label={branding.brandInitials}
                inverse
              />
              <div>
                <div style={{ fontSize: 12, opacity: 0.8 }}>{branding.tradeName || company.companyName}</div>
                <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: "-0.03em" }}>
                  Olá, {client.full_name}
                </h1>
                <div className="mono" style={{ fontSize: 12, opacity: 0.78 }}>
                  CPF: {client.cpf}
                </div>
              </div>
            </div>

            <div className="flex-row flex-wrap">
              <ThemeToggleButton inverse />
              <button
                type="button"
                className="portal-eye-btn"
                onClick={() => setHideValues((v) => !v)}
                aria-label={hideValues ? "Mostrar valores" : "Ocultar valores"}
                title={hideValues ? "Mostrar valores" : "Ocultar valores"}
              >
                {hideValues ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
              <button
                className="portal-hero-btn"
                onClick={loadPortalData}
                disabled={loadingData}
              >
                <RefreshCw size={14} /> Atualizar
              </button>
              {company.ownerPhone && (
                <a
                  href={buildWhatsAppUrl(
                    company.ownerPhone,
                    `Olá! Sou ${client.full_name}, estou falando pela minha área exclusiva do cliente.`
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-mint btn-sm"
                >
                  <MessageCircle size={14} /> WhatsApp
                </a>
              )}
              <button className="portal-hero-btn" onClick={handleLogout}>
                <LogOut size={14} /> Sair
              </button>
            </div>
          </div>

          <div
            className="flex-between flex-wrap"
            style={{
              paddingTop: 18,
              borderTop: "1px solid rgba(255, 255, 255, 0.16)",
              position: "relative",
              zIndex: 1,
            }}
          >
            <div>
              <div style={{ fontSize: 12, opacity: 0.8, fontWeight: 600, letterSpacing: "0.05em" }}>
                SALDO DEVEDOR ATUALIZADO
              </div>
              <div className="mono" style={{ fontSize: 34, fontWeight: 800, letterSpacing: "-0.035em", marginTop: 4 }}>
                {displayBRL(summary.totalBalanceDue)}
              </div>
              <div style={{ fontSize: 13, opacity: 0.84, marginTop: 4 }}>
                {summary.activeContractsCount} contrato(s) ativo(s) • {summary.closedContractsCount} encerrado(s)
              </div>
            </div>

            {summary.nextDueInstallment && (
              <div
                style={{
                  background: "rgba(255, 255, 255, 0.14)",
                  border: "1px solid rgba(255, 255, 255, 0.2)",
                  borderRadius: 18,
                  padding: "14px 20px",
                  minWidth: 220,
                }}
              >
                <div style={{ fontSize: 11, opacity: 0.82, fontWeight: 700, letterSpacing: "0.05em" }}>
                  PRÓXIMO VENCIMENTO
                </div>
                <div className="mono" style={{ fontSize: 19, fontWeight: 800, marginTop: 3 }}>
                  {formatDateBR(summary.nextDueInstallment.due_date_str)}
                </div>
                <div className="mono" style={{ fontSize: 13, color: "#6ef7c6", fontWeight: 700, marginTop: 2 }}>
                  {displayBRL(summary.nextDueInstallment.updated_total_due)} ({summary.nextDueInstallment.contract_code})
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid-3" style={{ marginBottom: 0 }}>
          <div className="kpi-card">
            <div className="kpi-label">Valor Original Contratado</div>
            <div className="kpi-value mono">{displayBRL(summary.totalOriginal)}</div>
            <div className="kpi-meta">Total já pago: {displayBRL(summary.totalPaidAll)}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Situação das Parcelas</div>
            <div className="kpi-value mono">{summary.paidInstallmentsCount} pagas</div>
            <div className="kpi-meta">
              {summary.pendingInstallmentsCount} pendente(s) •{" "}
              <span
                style={{
                  color: summary.overdueInstallmentsCount > 0 ? "var(--danger-text)" : "inherit",
                  fontWeight: 700,
                }}
              >
                {summary.overdueInstallmentsCount} atrasada(s)
              </span>
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Status da Conta</div>
            <div className="kpi-value" style={{ fontSize: 22, color: summary.overdueInstallmentsCount > 0 ? "var(--danger-text)" : "var(--success-text)" }}>
              {summary.overdueInstallmentsCount > 0 ? "Atenção ao atraso" : "Tudo em dia"}
            </div>
            <div className="kpi-meta">
              {summary.nextDueInstallment
                ? `Próxima parcela em ${formatDateBR(summary.nextDueInstallment.due_date_str)}`
                : "Sem parcelas em aberto"}
            </div>
          </div>
        </div>

        {/* Enterprise Self-Service Renegotiation & Viral "Indique e Ganhe" Cards */}
        <PortalEnterpriseCards
          accessToken={token}
          companyName={branding.tradeName || company.companyName}
          referral={portalData.referral}
          hasOverdue={summary.overdueInstallmentsCount > 0}
          onToast={showToast}
        />

        {/* Navigation Tabs */}
        <div>
          <div className="tabs">
            <button
              className={`tab-btn ${activeTab === "contratos" ? "active" : ""}`}
              onClick={() => setActiveTab("contratos")}
            >
              Contratos ({contracts.length})
            </button>
            <button
              className={`tab-btn ${activeTab === "vencimentos" ? "active" : ""}`}
              onClick={() => setActiveTab("vencimentos")}
            >
              Próximos Vencimentos ({upcomingInstallments.length})
            </button>
            <button
              className={`tab-btn ${activeTab === "pagamentos" ? "active" : ""}`}
              onClick={() => setActiveTab("pagamentos")}
            >
              Histórico de Pagamentos ({payments.length})
            </button>
            <button
              className={`tab-btn ${activeTab === "documentos" ? "active" : ""}`}
              onClick={() => setActiveTab("documentos")}
            >
              Contratos e Documentos PDF
            </button>
          </div>

          {activeTab === "contratos" && (
            <div className="stack-md">
              <div className="flex-row flex-wrap">
                {(["todos", "ativos", "encerrados"] as const).map((f) => (
                  <button
                    key={f}
                    className={`btn btn-sm ${contractFilter === f ? "btn-primary" : "btn-secondary"}`}
                    onClick={() => setContractFilter(f)}
                  >
                    {f === "todos" ? "Todos os Contratos" : f === "ativos" ? "Ativos" : "Encerrados / Quitados"}
                  </button>
                ))}
              </div>

              {filteredContracts.length === 0 ? (
                <div className="card empty-state">Nenhum contrato encontrado neste filtro.</div>
              ) : (
                filteredContracts.map((c: any) => (
                  <div key={c.id} className="card stack-md">
                    <div className="flex-between flex-wrap">
                      <div>
                        <div className="flex-row flex-wrap">
                          <span className="mono fw-700" style={{ fontSize: 16 }}>
                            {c.contract_code}
                          </span>
                          <span
                            className={`badge ${
                              c.status === "quitado"
                                ? "badge-success"
                                : c.status === "inadimplente"
                                ? "badge-danger"
                                : "badge-info"
                            }`}
                          >
                            {c.status === "quitado"
                              ? "Encerrado (Quitado)"
                              : c.status === "inadimplente"
                              ? "Ativo — Parcela em Atraso"
                              : "Contrato Ativo"}
                          </span>
                          {c.signed_at ? (
                            <span className="badge badge-success">
                              <ShieldCheck size={12} /> Assinado Digitalmente
                            </span>
                          ) : (
                            <span className="badge badge-warning">Aguardando Assinatura</span>
                          )}
                          {c.disbursed_at && (
                            <span className="badge badge-success">
                              Depósito Realizado ✓
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted" style={{ marginTop: 4 }}>
                          {c.modality === "juros_mensais"
                            ? "Modalidade: Juros mensais + capital no final"
                            : "Modalidade: Parcelas com juros e amortização"}{" "}
                          • Taxa: {Number(c.interest_rate_monthly).toFixed(2)}% a.m. • Início:{" "}
                          {formatDateBR(c.start_date)}
                          {c.signed_at && ` • Assinado em ${formatDateTimeBR(c.signed_at)}`}
                        </div>
                      </div>
                      <div className="flex-row flex-wrap">
                        {!c.signed_at && (
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => setSigningContract(c)}
                          >
                            <PenTool size={14} /> Assinar Contrato na Tela
                          </button>
                        )}
                        {(c.signed_at || c.disbursed_at) && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => setCelebratingContract(c)}
                          >
                            <Sparkles size={14} /> Resumo &amp; Indique
                          </button>
                        )}
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => downloadContractPdf(branding.tradeName || company.companyName, client, c, branding)}
                        >
                          <Download size={14} /> Contrato PDF
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => downloadAuthorizationTermPdf(branding.tradeName || company.companyName, client, c, branding)}
                        >
                          <FileCheck2 size={14} /> Termo PDF
                        </button>
                        {c.disbursed_at && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => downloadDisbursementReceiptPdf(branding.tradeName || company.companyName, client, c, branding)}
                          >
                            <Receipt size={14} /> Comprovante PIX
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid-3">
                      <div style={{ background: "var(--bg-subtle)", padding: 12, borderRadius: 10 }}>
                        <div className="text-xs text-muted">Valor Original</div>
                        <div className="mono fw-700" style={{ fontSize: 16, marginTop: 2 }}>
                          {formatBRL(c.principal_amount)}
                        </div>
                      </div>
                      <div style={{ background: "var(--bg-subtle)", padding: 12, borderRadius: 10 }}>
                        <div className="text-xs text-muted">Saldo Devedor Atualizado</div>
                        <div className="mono fw-700" style={{ fontSize: 16, marginTop: 2 }}>
                          {formatBRL(c.balance_due)}
                        </div>
                        {Number(c.total_late_charges || 0) > 0 && (
                          <div className="text-xs" style={{ color: "var(--danger-text)" }}>
                            Inclui {formatBRL(c.total_late_charges)} de multa/juros de atraso
                          </div>
                        )}
                      </div>
                      <div style={{ background: "var(--bg-subtle)", padding: 12, borderRadius: 10 }}>
                        <div className="text-xs text-muted">Total em Juros / Total Pago</div>
                        <div className="mono fw-700" style={{ fontSize: 14, marginTop: 2 }}>
                          {formatBRL(c.total_interest)} / {formatBRL(c.total_paid)}
                        </div>
                      </div>
                    </div>

                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Parcela</th>
                            <th>Vencimento</th>
                            <th>Valor Parcela</th>
                            <th>Multa / Juros Atraso</th>
                            <th>Total Atualizado</th>
                            <th>Situação</th>
                            <th></th>
                          </tr>
                        </thead>
                        <tbody>
                          {(c.installments || []).map((inst: any) => {
                            const hasLate =
                              Number(inst.late_fee_amount || 0) + Number(inst.late_interest_amount || 0) > 0;
                            return (
                              <tr key={inst.id}>
                                <td className="mono fw-600 nowrap">
                                  {inst.installment_number}/{c.term_months}
                                </td>
                                <td className="mono nowrap">{formatDateBR(inst.due_date_str)}</td>
                                <td className="mono nowrap">
                                  {formatBRL(inst.total_amount)}
                                  <div className="text-xs text-muted">
                                    Cap {formatBRL(inst.principal_part)} + Jur {formatBRL(inst.interest_part)}
                                  </div>
                                </td>
                                <td className="mono nowrap">
                                  {hasLate ? (
                                    <span style={{ color: "var(--danger-text)", fontWeight: 600 }}>
                                      + {formatBRL(Number(inst.late_fee_amount) + Number(inst.late_interest_amount))}
                                    </span>
                                  ) : (
                                    <span className="text-muted">—</span>
                                  )}
                                </td>
                                <td className="mono fw-700 nowrap">
                                  {inst.status === "pago"
                                    ? formatBRL(inst.paid_amount)
                                    : formatBRL(inst.updated_total_due)}
                                </td>
                                <td>
                                  <InstallmentStatusBadge
                                    status={inst.status}
                                    daysOverdue={inst.days_overdue}
                                  />
                                </td>
                                <td className="nowrap">
                                  {inst.status !== "pago" ? (
                                    <button
                                      className="btn btn-primary btn-sm"
                                      disabled={loadingPixId === inst.id}
                                      onClick={() => handleOpenPix(inst, c.contract_code)}
                                    >
                                      <QrCode size={13} />{" "}
                                      {loadingPixId === inst.id ? "Gerando..." : "Pagar com PIX"}
                                    </button>
                                  ) : (
                                    <span className="text-xs text-muted">Quitada ✓</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === "vencimentos" && (
            <div className="card">
              <div className="card-header">
                <h2 className="card-title flex-row">
                  <Calendar size={16} /> Próximos Vencimentos e Pendências
                </h2>
              </div>
              {upcomingInstallments.length === 0 ? (
                <div className="empty-state">Parabéns! Você não possui parcelas em aberto.</div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Contrato</th>
                        <th>Parcela</th>
                        <th>Vencimento</th>
                        <th>Valor Atualizado</th>
                        <th>Situação</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {upcomingInstallments.map((inst: any) => (
                        <tr key={inst.id}>
                          <td className="mono fw-600">{inst.contract_code}</td>
                          <td className="mono">Parcela nº {inst.installment_number}</td>
                          <td className="mono fw-600">{formatDateBR(inst.due_date_str)}</td>
                          <td className="mono fw-700">
                            {formatBRL(inst.updated_total_due)}
                            {Number(inst.late_fee_amount || 0) + Number(inst.late_interest_amount || 0) > 0 && (
                              <div className="text-xs" style={{ color: "var(--danger-text)" }}>
                                (inclui multa/juros de atraso)
                              </div>
                            )}
                          </td>
                          <td>
                            <InstallmentStatusBadge
                              status={inst.status}
                              daysOverdue={inst.days_overdue}
                            />
                          </td>
                          <td>
                            <button
                              className="btn btn-primary btn-sm"
                              disabled={loadingPixId === inst.id}
                              onClick={() => handleOpenPix(inst, inst.contract_code)}
                            >
                              <QrCode size={13} /> Pagar PIX
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === "pagamentos" && (
            <div className="card">
              <div className="card-header">
                <h2 className="card-title flex-row">
                  <Receipt size={16} /> Histórico de Pagamentos
                </h2>
              </div>
              {payments.length === 0 ? (
                <div className="empty-state">Nenhum pagamento registrado até o momento.</div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Data</th>
                        <th>Contrato / Parcela</th>
                        <th>Forma</th>
                        <th>Valor Pago</th>
                        <th>Recibo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map((p: any) => (
                        <tr key={p.id}>
                          <td className="mono">{formatDateBR(p.payment_date_str)}</td>
                          <td>
                            <span className="mono fw-600">{p.contract_code}</span> • Parcela{" "}
                            {p.installment_number}
                          </td>
                          <td>{p.payment_method}</td>
                          <td className="mono fw-700" style={{ color: "var(--success-text)" }}>
                            {formatBRL(p.amount)}
                          </td>
                          <td>
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => downloadReceiptPdf(branding.tradeName || company.companyName, client, p, branding)}
                            >
                              <Download size={13} /> Recibo PDF
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === "documentos" && (
            <div className="stack-md">
              <div className="card">
                <div className="card-header">
                  <h2 className="card-title flex-row">
                    <FileText size={16} /> Kit Oficial de Documentos por Contrato (3 PDFs)
                  </h2>
                </div>
                <div className="stack-sm">
                  {contracts.map((c: any) => (
                    <div key={c.id} className="file-chip" style={{ flexWrap: "wrap", gap: 10 }}>
                      <div>
                        <div className="fw-600">
                          Contrato {c.contract_code} — {formatBRL(c.principal_amount)}
                        </div>
                        <div className="text-xs text-muted">
                          Emitido em {formatDateBR(c.start_date)} • {c.term_months} parcelas{" "}
                          {c.signed_at ? "• Assinado Digitalmente ✓" : "• Pendente assinatura"}
                          {c.disbursed_at ? " • Depósito PIX ✓" : ""}
                        </div>
                      </div>
                      <div className="flex-row flex-wrap">
                        {!c.signed_at && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => setSigningContract(c)}
                          >
                            <PenTool size={13} /> Assinar
                          </button>
                        )}
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => downloadContractPdf(branding.tradeName || company.companyName, client, c, branding)}
                        >
                          <Download size={13} /> Contrato
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => downloadAuthorizationTermPdf(branding.tradeName || company.companyName, client, c, branding)}
                        >
                          <FileCheck2 size={13} /> Termo
                        </button>
                        {c.disbursed_at && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => downloadDisbursementReceiptPdf(branding.tradeName || company.companyName, client, c, branding)}
                          >
                            <Receipt size={13} /> Comprovante PIX
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card">
                <div className="card-header">
                  <h2 className="card-title flex-row">
                    <KeyRound size={16} /> Outros Documentos Anexados
                  </h2>
                </div>
                {documents.length === 0 ? (
                  <div className="empty-state text-sm">Nenhum documento adicional anexado.</div>
                ) : (
                  <div className="stack-sm">
                    {documents.map((d: any) => (
                      <div key={d.id} className="file-chip">
                        <div>
                          <div className="fw-600">{d.file_name}</div>
                          <div className="text-xs text-muted">{translateCategory(d.category)}</div>
                        </div>
                        <a
                          href={getDocumentDownloadUrl(d.id, sessionToken)}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-secondary btn-sm"
                        >
                          <Download size={14} /> Abrir
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <DeveloperCredits variant="subtle" />
      </div>

      {/* Modals */}
      <PixModal
        open={Boolean(pixModalData)}
        onClose={() => setPixModalData(null)}
        charge={pixModalData?.charge}
        breakdown={pixModalData?.breakdown}
        titleSubtitle={pixModalData?.subtitle}
      />

      <SignaturePadModal
        open={Boolean(signingContract)}
        onClose={() => setSigningContract(null)}
        contract={signingContract}
        clientName={client.full_name}
        clientCpf={client.cpf}
        onSign={handleSignContract}
      />

      <ContractSuccessModal
        open={Boolean(celebratingContract)}
        onClose={() => setCelebratingContract(null)}
        companyName={branding.tradeName || company.companyName}
        branding={branding}
        client={client}
        contract={celebratingContract}
        referral={portalData.referral}
        onToast={showToast}
      />

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
