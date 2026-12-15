import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  KeyRound,
  MessageCircle,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import {
  apiFetch,
  buildWhatsAppUrl,
  formatBRL,
  formatDateBR,
  formatDateTimeBR,
  getAdminToken,
  getDocumentDownloadUrl,
  translateCategory,
} from "../lib/api";
import {
  downloadAuthorizationTermPdf,
  downloadContractPdf,
  downloadDisbursementReceiptPdf,
  downloadReceiptPdf,
} from "../lib/pdf";
import {
  ClassificationBadge,
  InstallmentStatusBadge,
  ScoreEvolutionChart,
  ScoreGauge,
} from "../components/ScoreVisuals";
import PixModal from "../components/PixModal";
import DisbursementModal from "../components/DisbursementModal";
import { useAdmin } from "./AdminLayout";
import { useBranding } from "../lib/theme";

const FACTOR_LABELS: Array<{ key: string; label: string }> = [
  { key: "pontualidade", label: "Pontualidade nos pagamentos" },
  { key: "historicoAtrasos", label: "Histórico de atrasos" },
  { key: "contratosQuitados", label: "Contratos quitados e em aberto" },
  { key: "inadimplencia", label: "Histórico de inadimplência" },
  { key: "volumePago", label: "Valores já emprestados e pagos" },
  { key: "capacidadeFinanceira", label: "Capacidade financeira" },
  { key: "comprometimentoRenda", label: "Comprometimento da renda" },
];

export default function AdminClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { companyName, showToast } = useAdmin();
  const { branding } = useBranding();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Manual override modal
  const [showOverrideModal, setShowOverrideModal] = useState(false);
  const [manualClass, setManualClass] = useState("");
  const [manualLimit, setManualLimit] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [savingOverride, setSavingOverride] = useState(false);

  // New contract modal
  const [showContractModal, setShowContractModal] = useState(false);
  const [contractForm, setContractForm] = useState({
    principalAmount: "",
    interestRateMonthly: "5.5",
    lateFeePct: "2.0",
    dailyInterestPct: "0.0333",
    termMonths: "6",
    modality: "amortizacao" as "amortizacao" | "juros_mensais",
    startDate: new Date().toISOString().slice(0, 10),
    firstDueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    purpose: "",
    collateralSummary: "",
    notes: "",
  });
  const [savingContract, setSavingContract] = useState(false);

  // Payment modal
  const [payingInst, setPayingInst] = useState<any>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState("PIX");
  const [payNotes, setPayNotes] = useState("");
  const [savingPay, setSavingPay] = useState(false);

  // PIX modal & Disbursement PIX Kit modal
  const [pixModalData, setPixModalData] = useState<{
    charge: any;
    breakdown: any;
    subtitle: string;
  } | null>(null);
  const [loadingPixId, setLoadingPixId] = useState<number | null>(null);
  const [disbursingContract, setDisbursingContract] = useState<any>(null);

  const [uploadingDoc, setUploadingDoc] = useState(false);

  async function handleGeneratePix(inst: any, contractCode: string) {
    setLoadingPixId(inst.id);
    try {
      const res = await apiFetch("/api/admin/pix/charge", {
        method: "POST",
        body: JSON.stringify({ installmentId: inst.id }),
      });
      setPixModalData({
        charge: res.charge,
        breakdown: res.breakdown,
        subtitle: `${contractCode} • Parcela ${inst.installment_number} • Vencimento ${formatDateBR(inst.due_date_str)}`,
      });
    } catch (err: any) {
      showToast(err.message || "Erro ao gerar cobrança PIX.");
    } finally {
      setLoadingPixId(null);
    }
  }

  async function handleConfirmPix(txid: string) {
    try {
      await apiFetch("/api/admin/pix/confirm", {
        method: "POST",
        body: JSON.stringify({ txid }),
      });
      showToast("Baixa PIX confirmada! Área do cliente atualizada, cobranças interrompidas e score recalculado.");
      setPixModalData(null);
      await loadClient();
    } catch (err: any) {
      showToast(err.message || "Erro ao confirmar PIX.");
    }
  }

  async function loadClient() {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/admin/clients/${id}`);
      setData(res);
      setManualClass(res.client.manual_classification || res.client.classification_auto || "");
      setManualLimit(
        String(
          res.client.manual_credit_limit !== null && res.client.manual_credit_limit !== undefined
            ? res.client.manual_credit_limit
            : res.client.suggested_limit_auto || ""
        )
      );
      setOverrideReason(res.client.manual_override_reason || "");
    } catch (err: any) {
      showToast(err.message || "Erro ao carregar ficha do cliente.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadClient();
  }, [id]);

  async function handleSaveOverride(e: React.FormEvent, clear = false) {
    e.preventDefault();
    setSavingOverride(true);
    try {
      await apiFetch(`/api/admin/clients/${id}/override`, {
        method: "PUT",
        body: JSON.stringify(
          clear
            ? { clearOverride: true }
            : {
                manualClassification: manualClass,
                manualCreditLimit: manualLimit,
                reason: overrideReason,
              }
        ),
      });
      showToast(
        clear ? "Limite e classificação restaurados para o cálculo automático." : "Ajuste manual salvo!"
      );
      setShowOverrideModal(false);
      await loadClient();
    } catch (err: any) {
      showToast(err.message || "Erro ao salvar ajuste manual.");
    } finally {
      setSavingOverride(false);
    }
  }

  async function handleRecalculate() {
    try {
      await apiFetch(`/api/admin/clients/${id}/recalculate`, { method: "POST" });
      showToast("Pontuação recalculada com sucesso!");
      await loadClient();
    } catch (err: any) {
      showToast(err.message || "Erro ao recalcular score.");
    }
  }

  async function handleResetPin() {
    try {
      const res = await apiFetch<{ accessPin: string }>(`/api/admin/clients/${id}/reset-pin`, {
        method: "POST",
      });
      showToast(`Novo PIN gerado: ${res.accessPin}`);
      await loadClient();
    } catch (err: any) {
      showToast(err.message || "Erro ao redefinir PIN.");
    }
  }

  async function handleCreateContract(e: React.FormEvent) {
    e.preventDefault();
    setSavingContract(true);
    try {
      await apiFetch("/api/admin/contracts", {
        method: "POST",
        body: JSON.stringify({
          clientId: Number(id),
          ...contractForm,
        }),
      });
      showToast("Contrato criado e disponível na área exclusiva do cliente!");
      setShowContractModal(false);
      setContractForm({
        ...contractForm,
        principalAmount: "",
        purpose: "",
        notes: "",
      });
      await loadClient();
    } catch (err: any) {
      showToast(err.message || "Erro ao criar contrato.");
    } finally {
      setSavingContract(false);
    }
  }

  async function handleRegisterPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payingInst) return;
    setSavingPay(true);
    try {
      await apiFetch("/api/admin/payments", {
        method: "POST",
        body: JSON.stringify({
          installmentId: payingInst.id,
          amount: Number(payAmount),
          paymentDate: payDate,
          paymentMethod: payMethod,
          notes: payNotes,
        }),
      });
      showToast("Pagamento confirmado! Área do cliente atualizada, cobranças interrompidas e score recalculado.");
      setPayingInst(null);
      setPayNotes("");
      await loadClient();
    } catch (err: any) {
      showToast(err.message || "Erro ao registrar pagamento.");
    } finally {
      setSavingPay(false);
    }
  }

  async function handleUploadClientDoc(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadingDoc(true);
    try {
      for (const f of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", f);
        fd.append("ownerType", "client");
        fd.append("ownerId", String(id));
        fd.append("category", "contrato");
        await apiFetch("/api/files/upload", { method: "POST", body: fd });
      }
      showToast("Documento anexado e visível na Área Exclusiva do Cliente!");
      await loadClient();
    } catch (err: any) {
      showToast(err.message || "Erro ao enviar documento.");
    } finally {
      setUploadingDoc(false);
    }
  }

  if (loading || !data) {
    return <div className="card empty-state">Carregando ficha do cliente...</div>;
  }

  const { client, contracts, payments, scoreHistory, documents } = data;
  const breakdown = client.score_breakdown_json || {};
  const pctUsed =
    client.effective_credit_limit > 0
      ? Math.min(100, Math.round((client.used_limit / client.effective_credit_limit) * 100))
      : 0;

  return (
    <div className="stack-lg">
      {/* Header */}
      <div className="page-header">
        <div>
          <Link to="/admin/clientes" className="text-xs text-muted flex-row" style={{ marginBottom: 6 }}>
            <ArrowLeft size={13} /> Voltar para Clientes
          </Link>
          <div className="flex-row flex-wrap">
            <h1 className="page-title">{client.full_name}</h1>
            <ClassificationBadge classification={client.effective_classification} />
          </div>
          <p className="page-subtitle mono">
            CPF: {client.cpf} • Tel: {client.phone} • {client.profession || "Perfil cadastrado"}
          </p>
        </div>
        <div className="flex-row flex-wrap">
          <button className="btn btn-secondary" onClick={handleRecalculate}>
            <RefreshCw size={14} /> Recalcular Score
          </button>
          <button className="btn btn-primary" onClick={() => setShowContractModal(true)}>
            <Plus size={15} /> Novo Contrato
          </button>
        </div>
      </div>

      {/* Individual Client Access Card */}
      <div className="card">
        <div className="flex-between flex-wrap">
          <div className="stack-sm">
            <div className="fw-700 flex-row">
              <KeyRound size={16} /> Acesso Exclusivo do Cliente (Link Individual + PIN)
            </div>
            <div className="flex-row flex-wrap">
              <div className="link-box">{client.portal_url}</div>
              <span className="badge badge-info mono" style={{ fontSize: 13 }}>
                PIN: {client.access_pin}
              </span>
            </div>
          </div>
          <div className="flex-row flex-wrap">
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => {
                navigator.clipboard.writeText(
                  `Olá ${client.full_name}! Acesse seus contratos em: ${client.portal_url}\nCPF: ${client.cpf}\nCódigo PIN: ${client.access_pin}`
                );
                showToast("Link e PIN copiados!");
              }}
            >
              <Copy size={13} /> Copiar Acesso
            </button>
            <a
              href={buildWhatsAppUrl(
                client.phone,
                `Olá ${client.full_name}! Segue o link da sua Área Exclusiva para acompanhar contratos, parcelas e recibos em PDF:\n${client.portal_url}\n\nAcesso com seu CPF e PIN: ${client.access_pin}`
              )}
              target="_blank"
              rel="noreferrer"
              className="btn btn-whatsapp btn-sm"
            >
              <MessageCircle size={13} /> Enviar no WhatsApp
            </a>
            <a
              href={`/cliente/${client.access_token}`}
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary btn-sm"
            >
              <ExternalLink size={13} /> Abrir Área do Cliente
            </a>
            <button className="btn btn-ghost btn-sm" onClick={handleResetPin}>
              Gerar Novo PIN
            </button>
          </div>
        </div>
      </div>

      {/* MODULE 3: Score (0-1000), Credit Limits, Breakdown & Evolution */}
      <div className="grid-2">
        <div className="card stack-md">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h2 className="card-title">Nota e Limite de Crédito</h2>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => setShowOverrideModal(true)}
            >
              <SlidersHorizontal size={13} /> Ajustar Manualmente
            </button>
          </div>

          <div className="flex-row flex-wrap" style={{ justifyContent: "space-around", gap: 20 }}>
            <ScoreGauge
              score={client.score_auto}
              classification={client.effective_classification}
              size={170}
            />
            <div className="stack-sm" style={{ flex: "1 1 220px" }}>
              <div>
                <div className="text-xs text-muted">
                  LIMITE DE CRÉDITO{" "}
                  {client.manual_credit_limit !== null && client.manual_credit_limit !== undefined
                    ? "(DEFINIDO MANUALMENTE)"
                    : "(SUGERIDO AUTOMATICAMENTE)"}
                </div>
                <div className="mono fw-700" style={{ fontSize: 22 }}>
                  {formatBRL(client.effective_credit_limit)}
                </div>
                {client.manual_credit_limit !== null && client.manual_credit_limit !== undefined && (
                  <div className="text-xs text-muted">
                    Sugestão automática: <span className="mono">{formatBRL(client.suggested_limit_auto)}</span>
                  </div>
                )}
              </div>

              <div className="grid-2" style={{ gap: 10 }}>
                <div style={{ background: "var(--bg-subtle)", padding: "10px 12px", borderRadius: 8 }}>
                  <div className="text-xs text-muted">Já Utilizado</div>
                  <div className="mono fw-700 nowrap" style={{ fontSize: 13.5, marginTop: 2 }}>
                    {formatBRL(client.used_limit)}
                  </div>
                </div>
                <div style={{ background: "var(--success-bg)", padding: "10px 12px", borderRadius: 8 }}>
                  <div className="text-xs" style={{ color: "var(--success-text)" }}>
                    Disponível
                  </div>
                  <div
                    className="mono fw-700 nowrap"
                    style={{ color: "var(--success-text)", fontSize: 13.5, marginTop: 2 }}
                  >
                    {formatBRL(client.available_limit)}
                  </div>
                </div>
              </div>

              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${pctUsed}%` }} />
              </div>
            </div>
          </div>

          <div className="alert alert-info text-sm">
            <div>
              <strong>Parecer Automático:</strong> {client.auto_opinion || "Sem parecer gerado."}
              {client.manual_override_reason && (
                <div className="text-xs" style={{ marginTop: 6 }}>
                  <strong>Nota do ajuste manual:</strong> {client.manual_override_reason}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="card stack-md">
          <h2 className="card-title">Fatores Avaliados & Evolução da Pontuação</h2>
          <div className="stack-sm">
            {FACTOR_LABELS.map((f) => {
              const val = Math.max(0, Math.min(100, Number(breakdown[f.key] ?? 65)));
              return (
                <div key={f.key}>
                  <div className="flex-between text-xs" style={{ marginBottom: 3 }}>
                    <span className="text-secondary">{f.label}</span>
                    <span className="mono fw-600">{val}/100</span>
                  </div>
                  <div className="progress-track" style={{ height: 6 }}>
                    <div
                      className="progress-fill"
                      style={{
                        width: `${val}%`,
                        background:
                          val >= 75
                            ? "var(--success-text)"
                            : val >= 50
                            ? "var(--warning-text)"
                            : "var(--danger-text)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ paddingTop: 8, borderTop: "1px solid var(--border-subtle)" }}>
            <div className="text-xs text-muted fw-600" style={{ marginBottom: 6 }}>
              EVOLUÇÃO DO SCORE (0 A 1.000)
            </div>
            <ScoreEvolutionChart history={scoreHistory} />
          </div>
        </div>
      </div>

      {/* Contracts & Installments */}
      <div className="stack-md">
        <div className="flex-between">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
            Contratos do Cliente ({contracts.length})
          </h2>
          <button className="btn btn-primary btn-sm" onClick={() => setShowContractModal(true)}>
            <Plus size={14} /> Novo Contrato
          </button>
        </div>

        {contracts.length === 0 ? (
          <div className="card empty-state">
            Este cliente ainda não possui contratos. Clique em "Novo Contrato" para emitir.
          </div>
        ) : (
          contracts.map((c: any) => (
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
                        ? "Quitado"
                        : c.status === "inadimplente"
                        ? "Inadimplente"
                        : "Ativo"}
                    </span>
                    {c.signed_at ? (
                      <span
                        className="badge badge-success"
                        title={`Assinado em ${formatDateTimeBR(c.signed_at)} | IP: ${c.signature_ip || "—"} | SHA-256: ${c.signature_hash || "—"}`}
                      >
                        <ShieldCheck size={12} /> Assinado Digitalmente
                      </span>
                    ) : (
                      <span className="badge badge-warning">Aguardando Assinatura</span>
                    )}
                    {c.disbursed_at && (
                      <span
                        className="badge badge-success"
                        title={`Depósito PIX em ${formatDateTimeBR(c.disbursed_at)} • Auth: ${c.disbursement_auth_code || "—"}`}
                      >
                        <Banknote size={12} /> Depósito PIX ✓
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted" style={{ marginTop: 3 }}>
                    Original: <strong className="mono">{formatBRL(c.principal_amount)}</strong> •
                    Saldo Atualizado: <strong className="mono">{formatBRL(c.balance_due)}</strong>
                    {Number(c.total_late_charges || 0) > 0 && (
                      <span style={{ color: "var(--danger-text)", fontWeight: 600 }}>
                        {" "}
                        (+{formatBRL(c.total_late_charges)} multa/juros)
                      </span>
                    )}{" "}
                    • Pago: <strong className="mono">{formatBRL(c.total_paid)}</strong> • Taxa:{" "}
                    {Number(c.interest_rate_monthly).toFixed(2)}% a.m. (
                    {c.modality === "juros_mensais" ? "Juros mensais + capital no final" : "Amortização + Juros"})
                  </div>
                </div>
                <div className="flex-row flex-wrap">
                  <button
                    className={`btn btn-sm ${c.disbursed_at ? "btn-secondary" : "btn-primary"}`}
                    onClick={() => setDisbursingContract(c)}
                  >
                    <Banknote size={14} />{" "}
                    {c.disbursed_at ? "Kit & Comprovante PIX" : "Confirmar Depósito PIX"}
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => downloadContractPdf(companyName, client, c, branding)}
                  >
                    <Download size={14} /> Contrato PDF
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => downloadAuthorizationTermPdf(companyName, client, c, branding)}
                  >
                    <FileCheck2 size={14} /> Termo PDF
                  </button>
                  {c.disbursed_at && (
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => downloadDisbursementReceiptPdf(companyName, client, c, branding)}
                    >
                      <Receipt size={14} /> Comprovante
                    </button>
                  )}
                </div>
              </div>

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Parcela</th>
                      <th>Vencimento</th>
                      <th>Valor Base</th>
                      <th>Multa / Juros Atraso</th>
                      <th>Total Hoje</th>
                      <th>Situação</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {(c.installments || []).map((inst: any) => {
                      const lateExtra =
                        Number(inst.late_fee_amount || 0) + Number(inst.late_interest_amount || 0);
                      const updatedDue = Number(
                        inst.updated_total_due ??
                          Math.max(0, Number(inst.total_amount) - Number(inst.paid_amount))
                      );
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
                            {lateExtra > 0 ? (
                              <span style={{ color: "var(--danger-text)", fontWeight: 600 }}>
                                + {formatBRL(lateExtra)}
                              </span>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td className="mono fw-700 nowrap">
                            {inst.status === "pago" ? formatBRL(inst.paid_amount) : formatBRL(updatedDue)}
                          </td>
                          <td>
                            <InstallmentStatusBadge
                              status={inst.status}
                              daysOverdue={inst.days_overdue}
                            />
                          </td>
                          <td className="nowrap">
                            {inst.status !== "pago" ? (
                              <div className="flex-row">
                                <button
                                  className="btn btn-secondary btn-sm"
                                  disabled={loadingPixId === inst.id}
                                  onClick={() => handleGeneratePix(inst, c.contract_code)}
                                >
                                  <QrCode size={13} /> {loadingPixId === inst.id ? "..." : "PIX"}
                                </button>
                                <button
                                  className="btn btn-primary btn-sm"
                                  onClick={() => {
                                    setPayingInst({ ...inst, contract_code: c.contract_code });
                                    setPayAmount(updatedDue.toFixed(2));
                                  }}
                                >
                                  <CheckCircle2 size={13} /> Baixar
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-muted">
                                Pago em {formatDateBR(inst.paid_at)}
                              </span>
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

      {/* Payments History & Documents */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Histórico de Pagamentos ({payments.length})</h3>
          </div>
          {payments.length === 0 ? (
            <div className="empty-state text-sm">Nenhum pagamento registrado ainda.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Ref.</th>
                    <th>Valor</th>
                    <th>Recibo</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p: any) => (
                    <tr key={p.id}>
                      <td className="mono">{formatDateBR(p.payment_date_str)}</td>
                      <td className="text-xs">
                        <span className="mono fw-600">{p.contract_code}</span> P{p.installment_number} ({p.payment_method})
                      </td>
                      <td className="mono fw-700" style={{ color: "var(--success-text)" }}>
                        {formatBRL(p.amount)}
                      </td>
                      <td>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => downloadReceiptPdf(companyName, client, p)}
                        >
                          <Download size={12} /> PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card stack-sm">
          <div className="card-header" style={{ marginBottom: 4 }}>
            <h3 className="card-title">Documentos do Cliente ({documents.length})</h3>
            <label className="btn btn-secondary btn-sm">
              <Upload size={13} /> {uploadingDoc ? "Enviando..." : "Anexar Documento"}
              <input
                type="file"
                multiple
                accept="image/*,.pdf"
                style={{ display: "none" }}
                onChange={(e) => handleUploadClientDoc(e.target.files)}
              />
            </label>
          </div>
          {documents.length === 0 ? (
            <div className="empty-state text-sm">
              Anexe contratos assinados ou comprovantes para ficarem disponíveis na Área do Cliente.
            </div>
          ) : (
            documents.map((d: any) => (
              <div key={d.id} className="file-chip">
                <div>
                  <div className="fw-600 text-sm">{d.file_name}</div>
                  <div className="text-xs text-muted">{translateCategory(d.category)}</div>
                </div>
                <a
                  href={getDocumentDownloadUrl(d.id, getAdminToken())}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary btn-sm"
                >
                  <Download size={13} /> Abrir
                </a>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Manual Override Modal */}
      {showOverrideModal && (
        <div className="modal-backdrop" onClick={() => setShowOverrideModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="card-title">Ajuste Manual de Limite e Classificação</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowOverrideModal(false)}>
                Fechar
              </button>
            </div>
            <form className="stack-md" onSubmit={(e) => handleSaveOverride(e, false)}>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">Classificação Manual</label>
                  <select
                    className="form-select"
                    value={manualClass}
                    onChange={(e) => setManualClass(e.target.value)}
                  >
                    <option value="Excelente">Excelente</option>
                    <option value="Bom">Bom</option>
                    <option value="Regular">Regular</option>
                    <option value="Ruim">Ruim</option>
                    <option value="Alto risco">Alto risco</option>
                  </select>
                </div>
                <div className="form-field">
                  <label className="form-label">Limite de Crédito Manual (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="form-input mono"
                    value={manualLimit}
                    onChange={(e) => setManualLimit(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field full">
                  <label className="form-label">Motivo / Justificativa</label>
                  <input
                    className="form-input"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Ex: Cliente antigo de confiança, apresentou nova garantia"
                  />
                </div>
              </div>
              <div className="modal-footer" style={{ justifyContent: "space-between" }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={savingOverride}
                  onClick={(e) => handleSaveOverride(e, true)}
                >
                  Restaurar Cálculo Automático
                </button>
                <div className="flex-row">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowOverrideModal(false)}
                  >
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={savingOverride}>
                    Salvar Ajuste Manual
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Contract Modal */}
      {showContractModal && (
        <div className="modal-backdrop" onClick={() => setShowContractModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="card-title">Novo Contrato de Empréstimo — {client.full_name}</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowContractModal(false)}>
                Fechar
              </button>
            </div>
            <form className="stack-md" onSubmit={handleCreateContract}>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">Valor Emprestado (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="50"
                    className="form-input mono"
                    value={contractForm.principalAmount}
                    onChange={(e) =>
                      setContractForm({ ...contractForm, principalAmount: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Taxa de Juros Mensal (%) *</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    className="form-input mono"
                    value={contractForm.interestRateMonthly}
                    onChange={(e) =>
                      setContractForm({ ...contractForm, interestRateMonthly: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Prazo (Nº de Parcelas) *</label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    className="form-input mono"
                    value={contractForm.termMonths}
                    onChange={(e) =>
                      setContractForm({ ...contractForm, termMonths: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Modalidade *</label>
                  <select
                    className="form-select"
                    value={contractForm.modality}
                    onChange={(e) =>
                      setContractForm({
                        ...contractForm,
                        modality: e.target.value as "amortizacao" | "juros_mensais",
                      })
                    }
                  >
                    <option value="amortizacao">Parcelas com juros e amortização</option>
                    <option value="juros_mensais">Juros mensais + capital no final</option>
                  </select>
                </div>
                <div className="form-field">
                  <label className="form-label">Data de Início</label>
                  <input
                    type="date"
                    className="form-input"
                    value={contractForm.startDate}
                    onChange={(e) =>
                      setContractForm({ ...contractForm, startDate: e.target.value })
                    }
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">1º Vencimento</label>
                  <input
                    type="date"
                    className="form-input"
                    value={contractForm.firstDueDate}
                    onChange={(e) =>
                      setContractForm({ ...contractForm, firstDueDate: e.target.value })
                    }
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Multa por Atraso (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    className="form-input mono"
                    value={contractForm.lateFeePct}
                    onChange={(e) =>
                      setContractForm({ ...contractForm, lateFeePct: e.target.value })
                    }
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Juros de Mora ao Dia (%)</label>
                  <input
                    type="number"
                    step="0.0001"
                    min="0"
                    className="form-input mono"
                    value={contractForm.dailyInterestPct}
                    onChange={(e) =>
                      setContractForm({ ...contractForm, dailyInterestPct: e.target.value })
                    }
                  />
                </div>
                <div className="form-field full">
                  <label className="form-label">Finalidade / Garantia</label>
                  <input
                    className="form-input"
                    value={contractForm.purpose}
                    onChange={(e) => setContractForm({ ...contractForm, purpose: e.target.value })}
                    placeholder="Ex: Capital de giro com garantia de veículo"
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowContractModal(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingContract}>
                  {savingContract ? "Emitindo..." : "Emitir Contrato e Parcelas"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Register Payment Modal */}
      {payingInst && (
        <div className="modal-backdrop" onClick={() => setPayingInst(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="card-title">Registrar Pagamento</h3>
                <div className="text-xs text-muted">
                  {payingInst.contract_code} • Parcela {payingInst.installment_number} • Vencimento:{" "}
                  {formatDateBR(payingInst.due_date_str)}
                </div>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setPayingInst(null)}>
                Fechar
              </button>
            </div>
            <form className="stack-md" onSubmit={handleRegisterPayment}>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">Valor Recebido (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="form-input mono"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Data do Pagamento</label>
                  <input
                    type="date"
                    className="form-input"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Forma de Pagamento</label>
                  <select
                    className="form-select"
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                  >
                    <option value="PIX">PIX</option>
                    <option value="Transferência Bancária">Transferência Bancária</option>
                    <option value="Dinheiro">Dinheiro</option>
                    <option value="Cartão">Cartão</option>
                  </select>
                </div>
                <div className="form-field">
                  <label className="form-label">Observação (opcional)</label>
                  <input
                    className="form-input"
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    placeholder="Ex: Comprovante recebido no WhatsApp"
                  />
                </div>
              </div>
              <div className="alert alert-success text-xs">
                Atualização automática: saldo devedor e recibo PDF ficam disponíveis na hora para o
                cliente, as cobranças desta parcela são interrompidas e a nota de crédito é
                atualizada.
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setPayingInst(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingPay}>
                  {savingPay ? "Salvando..." : "Confirmar Pagamento"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PIX Charge Modal (Admin) */}
      <PixModal
        open={Boolean(pixModalData)}
        onClose={() => setPixModalData(null)}
        charge={pixModalData?.charge}
        breakdown={pixModalData?.breakdown}
        titleSubtitle={pixModalData?.subtitle}
        clientPhone={client.phone}
        clientName={client.full_name}
        isAdmin
        onConfirmAdminPix={handleConfirmPix}
      />

      {/* PIX Disbursement & 3-PDF Kit Modal (QI Tech + Facio Email) */}
      {disbursingContract && (
        <DisbursementModal
          open={Boolean(disbursingContract)}
          onClose={() => setDisbursingContract(null)}
          companyName={branding.tradeName || companyName}
          branding={branding}
          client={client}
          contract={disbursingContract}
          onDisbursed={loadClient}
          onToast={showToast}
        />
      )}
    </div>
  );
}
