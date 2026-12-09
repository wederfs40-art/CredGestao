import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Link2,
  MessageCircle,
  Plus,
  ThumbsDown,
  ThumbsUp,
  XCircle,
} from "lucide-react";
import {
  apiFetch,
  buildWhatsAppUrl,
  formatBRL,
  formatDateBR,
  formatDateTimeBR,
  getAdminToken,
  getDocumentDownloadUrl,
  maskPhone,
  translateCategory,
} from "../lib/api";
import { downloadPreAnalysisReportPdf } from "../lib/pdf";
import { ScoreGauge, VerdictBadge } from "../components/ScoreVisuals";
import RealCreditAnalysisPanel from "../components/RealCreditAnalysisPanel";
import AntifraudRadarBanner from "../components/AntifraudRadarBanner";
import { useAdmin } from "./AdminLayout";

export default function AdminPreAnalysesPage() {
  const { companyName, showToast } = useAdmin();
  const navigate = useNavigate();

  const [items, setItems] = useState<any[]>([]);
  const [invites, setInvites] = useState<any[]>([]);
  const [publicFormUrl, setPublicFormUrl] = useState("");
  const [loading, setLoading] = useState(true);

  const [selectedDetail, setSelectedDetail] = useState<any>(null);
  const [selectedDocs, setSelectedDocs] = useState<any[]>([]);
  const [selectedChecks, setSelectedChecks] = useState<any[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Create individual invite modal
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [inviteNotes, setInviteNotes] = useState("");
  const [creatingInvite, setCreatingInvite] = useState(false);

  // Approval / Contract creation state inside detail modal
  const [createContractOnApprove, setCreateContractOnApprove] = useState(true);
  const [approvedAmount, setApprovedAmount] = useState("");
  const [interestRate, setInterestRate] = useState("5.5");
  const [termMonths, setTermMonths] = useState("6");
  const [modality, setModality] = useState<"amortizacao" | "juros_mensais">("amortizacao");
  const [firstDueDate, setFirstDueDate] = useState(
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );
  const [adminNotes, setAdminNotes] = useState("");
  const [deciding, setDeciding] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const [preRes, invRes] = await Promise.all([
        apiFetch("/api/admin/pre-analyses"),
        apiFetch("/api/admin/invites"),
      ]);
      setItems(preRes.preAnalyses || []);
      setPublicFormUrl(preRes.publicFormUrl || `${window.location.origin}/pre-analise`);
      setInvites(invRes.invites || []);
    } catch (err: any) {
      showToast(err.message || "Erro ao carregar pré-análises.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function openReport(id: number) {
    setLoadingDetail(true);
    try {
      const res = await apiFetch(`/api/admin/pre-analyses/${id}`);
      const pre = res.preAnalysis;
      setSelectedDetail(pre);
      setSelectedDocs(res.documents || []);
      setSelectedChecks(res.checks || []);
      setApprovedAmount(String(pre.requested_amount || ""));
      setTermMonths(String(pre.desired_payoff_months || 6));
      setModality(pre.preferred_modality === "juros_mensais" ? "juros_mensais" : "amortizacao");
      setAdminNotes(pre.admin_notes || "");
    } catch (err: any) {
      showToast(err.message || "Erro ao carregar relatório.");
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleCreateInvite(e: React.FormEvent) {
    e.preventDefault();
    setCreatingInvite(true);
    try {
      const res = await apiFetch("/api/admin/invites", {
        method: "POST",
        body: JSON.stringify({
          leadName: inviteName,
          leadPhone: invitePhone,
          notes: inviteNotes,
        }),
      });
      setInvites((prev) => [res.invite, ...prev]);
      navigator.clipboard.writeText(res.invite.url).catch(() => {});
      showToast("Link individual criado e copiado!");
      setInviteName("");
      setInvitePhone("");
      setInviteNotes("");
      setShowInviteModal(false);
    } catch (err: any) {
      showToast(err.message || "Erro ao gerar convite.");
    } finally {
      setCreatingInvite(false);
    }
  }

  async function handleDecision(decision: "aprovada" | "recusada" | "em_analise") {
    if (!selectedDetail) return;
    setDeciding(true);
    try {
      const res = await apiFetch(`/api/admin/pre-analyses/${selectedDetail.id}/decide`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          adminNotes,
          createContract: decision === "aprovada" && createContractOnApprove,
          approvedAmount: Number(approvedAmount),
          interestRateMonthly: Number(interestRate),
          termMonths: Number(termMonths),
          modality,
          firstDueDate,
        }),
      });

      if (decision === "aprovada" && res.client) {
        showToast(
          `Cliente aprovado! PIN de acesso: ${res.client.access_pin}. Redirecionando para a ficha...`
        );
        setSelectedDetail(null);
        await loadAll();
        navigate(`/admin/clientes/${res.client.id}`);
      } else {
        showToast(
          decision === "recusada"
            ? "Solicitação marcada como recusada."
            : "Status atualizado para Em Análise."
        );
        setSelectedDetail(null);
        await loadAll();
      }
    } catch (err: any) {
      showToast(err.message || "Erro ao salvar decisão.");
    } finally {
      setDeciding(false);
    }
  }

  const statusBadge = (st: string) => {
    if (st === "aprovada") return <span className="badge badge-success">Aprovada</span>;
    if (st === "recusada") return <span className="badge badge-danger">Recusada</span>;
    if (st === "em_analise") return <span className="badge badge-info">Em negociação</span>;
    return <span className="badge badge-warning">Nova</span>;
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Pré-Análises e Relatórios Automáticos</h1>
          <p className="page-subtitle">
            Envie links para novos interessados, avalie o relatório automático de risco e decida as
            condições finais do empréstimo.
          </p>
        </div>
        <div className="flex-row flex-wrap">
          <button
            className="btn btn-secondary"
            onClick={() => {
              navigator.clipboard.writeText(publicFormUrl);
              showToast("Link público copiado!");
            }}
          >
            <Copy size={15} /> Copiar Link Público
          </button>
          <button className="btn btn-primary" onClick={() => setShowInviteModal(true)}>
            <Plus size={15} /> Gerar Link Individual
          </button>
        </div>
      </div>

      {/* Links Section */}
      <div className="grid-2">
        <div className="card stack-sm">
          <div className="fw-700 flex-row">
            <Link2 size={16} /> Link Público Geral
          </div>
          <div className="text-xs text-secondary">
            Qualquer pessoa pode preencher sua ficha completa de pré-análise por este endereço:
          </div>
          <div className="link-box">{publicFormUrl}</div>
          <div className="flex-row flex-wrap" style={{ marginTop: 4 }}>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => {
                navigator.clipboard.writeText(publicFormUrl);
                showToast("Link público copiado!");
              }}
            >
              <Copy size={13} /> Copiar Link
            </button>
            <a
              href="/pre-analise"
              target="_blank"
              rel="noreferrer"
              className="btn btn-ghost btn-sm"
            >
              <ExternalLink size={13} /> Testar Formulário
            </a>
          </div>
        </div>

        <div className="card stack-sm">
          <div className="flex-between">
            <div className="fw-700">Links Individuais Recentes ({invites.length})</div>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowInviteModal(true)}>
              + Novo
            </button>
          </div>
          {invites.length === 0 ? (
            <div className="text-xs text-muted">
              Crie links personalizados com nome e WhatsApp do interessado para acompanhamento
              individual.
            </div>
          ) : (
            <div className="stack-sm" style={{ maxHeight: 140, overflowY: "auto" }}>
              {invites.slice(0, 5).map((inv) => (
                <div key={inv.id} className="file-chip">
                  <div>
                    <div className="fw-600 text-sm">{inv.lead_name || "Interessado sem nome"}</div>
                    <div className="text-xs text-muted">
                      Status: {inv.status === "preenchido" ? "Preenchido ✓" : "Aguardando preenchimento"}
                    </div>
                  </div>
                  <div className="flex-row">
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        navigator.clipboard.writeText(inv.url);
                        showToast("Link individual copiado!");
                      }}
                    >
                      <Copy size={12} />
                    </button>
                    <a
                      href={buildWhatsAppUrl(
                        inv.lead_phone || "",
                        `Olá${inv.lead_name ? ` ${inv.lead_name}` : ""}! Segue seu link individual para preencher a pré-análise do empréstimo pessoal: ${inv.url}`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-whatsapp btn-sm"
                    >
                      <MessageCircle size={12} /> WhatsApp
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Pre-analyses Table */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Fichas Recebidas ({items.length})</h2>
        </div>
        {loading ? (
          <div className="empty-state">Carregando fichas...</div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            Nenhuma pré-análise enviada ainda. Envie o link público ou individual para começar!
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Protocolo / Data</th>
                  <th>Interessado</th>
                  <th>Solicitado</th>
                  <th>Limite Sugerido</th>
                  <th>Nota Preliminar</th>
                  <th>Parecer</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.id}>
                    <td className="nowrap">
                      <div className="mono fw-600">{p.protocol_code}</div>
                      <div className="text-xs text-muted">{formatDateTimeBR(p.created_at)}</div>
                    </td>
                    <td>
                      <div className="fw-600">{p.full_name}</div>
                      <div className="text-xs text-muted mono nowrap">{p.cpf}</div>
                    </td>
                    <td className="mono fw-600 nowrap">
                      {formatBRL(p.requested_amount)}
                      <div className="text-xs text-muted">{p.desired_payoff_months} meses</div>
                    </td>
                    <td className="mono fw-600 nowrap">{formatBRL(p.suggested_limit)}</td>
                    <td className="mono fw-700 nowrap">{p.preliminary_score} / 1000</td>
                    <td>
                      <VerdictBadge verdict={p.verdict} />
                    </td>
                    <td>{statusBadge(p.status)}</td>
                    <td className="nowrap">
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => openReport(p.id)}
                        disabled={loadingDetail}
                      >
                        Relatório
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Individual Invite Modal */}
      {showInviteModal && (
        <div className="modal-backdrop" onClick={() => setShowInviteModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="card-title">Gerar Link Individual de Pré-Análise</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowInviteModal(false)}>
                Fechar
              </button>
            </div>
            <form className="stack-md" onSubmit={handleCreateInvite}>
              <div className="form-field">
                <label className="form-label">Nome do interessado</label>
                <input
                  className="form-input"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Ex: João Pedro Santos"
                  required
                />
              </div>
              <div className="form-field">
                <label className="form-label">WhatsApp / Telefone</label>
                <input
                  className="form-input mono"
                  value={invitePhone}
                  onChange={(e) => setInvitePhone(maskPhone(e.target.value))}
                  placeholder="(11) 99999-9999"
                />
              </div>
              <div className="form-field">
                <label className="form-label">Observação interna (opcional)</label>
                <input
                  className="form-input"
                  value={inviteNotes}
                  onChange={(e) => setInviteNotes(e.target.value)}
                  placeholder="Ex: Indicação do cliente Carlos"
                />
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowInviteModal(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={creatingInvite}>
                  {creatingInvite ? "Gerando..." : "Gerar e Copiar Link"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Full Automated Underwriting Report Modal */}
      {selectedDetail && (
        <div className="modal-backdrop" onClick={() => setSelectedDetail(null)}>
          <div className="modal-card wide stack-md" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <div className="flex-row flex-wrap">
                  <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>
                    Relatório Automático de Análise — {selectedDetail.full_name}
                  </h2>
                  <VerdictBadge verdict={selectedDetail.verdict} />
                </div>
                <div className="text-xs text-muted mono" style={{ marginTop: 4 }}>
                  Protocolo {selectedDetail.protocol_code} • CPF {selectedDetail.cpf} • Tel:{" "}
                  {selectedDetail.phone}
                </div>
              </div>
              <div className="flex-row">
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => downloadPreAnalysisReportPdf(companyName, selectedDetail)}
                >
                  <Download size={14} /> Baixar PDF
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => setSelectedDetail(null)}>
                  Fechar
                </button>
              </div>
            </div>

            {/* Internal Antifraud Radar Cross-Check */}
            <AntifraudRadarBanner preAnalysisId={selectedDetail.id} />

            {/* Score & Summary Top Row */}
            <div className="grid-2" style={{ alignItems: "center" }}>
              <div
                className="card flex-row"
                style={{ justifyContent: "space-around", background: "var(--bg-subtle)" }}
              >
                <ScoreGauge score={selectedDetail.preliminary_score} size={155} />
                <div className="stack-sm">
                  <div>
                    <div className="text-xs text-muted">VALOR SOLICITADO</div>
                    <div className="mono fw-700" style={{ fontSize: 18 }}>
                      {formatBRL(selectedDetail.requested_amount)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted">LIMITE SUGERIDO</div>
                    <div
                      className="mono fw-700"
                      style={{ fontSize: 18, color: "var(--brand-primary)" }}
                    >
                      {formatBRL(selectedDetail.suggested_limit)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted">COMPROMETIMENTO DA RENDA</div>
                    <div className="mono fw-700">
                      {Number(selectedDetail.income_commitment_pct || 0).toFixed(1)}%
                    </div>
                  </div>
                </div>
              </div>

              <div className="card stack-sm">
                <div className="fw-700">Parecer Automático do Sistema</div>
                <p className="text-sm" style={{ margin: 0 }}>
                  {selectedDetail.report_json?.parecer}
                </p>
                <div className="text-xs text-secondary">
                  <strong>Resumo Financeiro:</strong> {selectedDetail.report_json?.resumoFinanceiro}
                </div>
                <div className="text-xs text-secondary">
                  <strong>Estabilidade Profissional:</strong>{" "}
                  {selectedDetail.report_json?.estabilidadeProfissional}
                </div>
                <div className="text-xs text-muted">
                  * Apoio à decisão: a aprovação final e as condições do contrato são sempre suas.
                </div>
              </div>
            </div>

            {/* Phase 1 Real Credit Analysis Panel (Bureau + AI Document OCR + Tabela FIPE) */}
            <RealCreditAnalysisPanel
              preAnalysis={selectedDetail}
              documentsCount={selectedDocs.length}
              checks={selectedChecks}
              onToast={showToast}
              onUpdated={(updatedPre, updatedChecks) => {
                setSelectedDetail(updatedPre);
                setSelectedChecks(updatedChecks);
                setItems((prev) =>
                  prev.map((row) =>
                    row.id === updatedPre.id
                      ? {
                          ...row,
                          preliminary_score: updatedPre.preliminary_score,
                          suggested_limit: updatedPre.suggested_limit,
                          verdict: updatedPre.verdict,
                          bureau_status: updatedPre.bureau_status,
                          bureau_score: updatedPre.bureau_score,
                        }
                      : row
                  )
                );
              }}
            />

            {/* Positives / Negatives / Risks */}
            <div className="grid-3">
              <div className="card" style={{ background: "var(--success-bg)", borderColor: "transparent" }}>
                <div className="fw-700 text-sm flex-row" style={{ color: "var(--success-text)", marginBottom: 8 }}>
                  <ThumbsUp size={15} /> Pontos Positivos
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: "var(--success-text)" }}>
                  {(selectedDetail.report_json?.pontosPositivos || ["Nenhum ponto registrado"]).map(
                    (p: string, idx: number) => (
                      <li key={idx} style={{ marginBottom: 4 }}>
                        {p}
                      </li>
                    )
                  )}
                </ul>
              </div>
              <div className="card" style={{ background: "var(--warning-bg)", borderColor: "transparent" }}>
                <div className="fw-700 text-sm flex-row" style={{ color: "var(--warning-text)", marginBottom: 8 }}>
                  <ThumbsDown size={15} /> Pontos Negativos
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: "var(--warning-text)" }}>
                  {(selectedDetail.report_json?.pontosNegativos?.length
                    ? selectedDetail.report_json.pontosNegativos
                    : ["Nenhum ponto negativo relevante"]
                  ).map((n: string, idx: number) => (
                    <li key={idx} style={{ marginBottom: 4 }}>
                      {n}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="card" style={{ background: "var(--danger-bg)", borderColor: "transparent" }}>
                <div className="fw-700 text-sm flex-row" style={{ color: "var(--danger-text)", marginBottom: 8 }}>
                  <AlertTriangle size={15} /> Riscos Identificados
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: "var(--danger-text)" }}>
                  {(selectedDetail.report_json?.riscosIdentificados || []).map(
                    (r: string, idx: number) => (
                      <li key={idx} style={{ marginBottom: 4 }}>
                        {r}
                      </li>
                    )
                  )}
                </ul>
              </div>
            </div>

            {/* Full Applicant Details */}
            <div className="grid-2">
              <div className="card stack-sm text-sm">
                <div className="fw-700">Perfil Profissional e Financeiro</div>
                <div>
                  <span className="text-muted">Empresa / Local:</span>{" "}
                  <strong>
                    {selectedDetail.company_name || "—"} ({selectedDetail.work_location || "—"})
                  </strong>
                </div>
                <div>
                  <span className="text-muted">Cargo / Vínculo:</span>{" "}
                  <strong>
                    {selectedDetail.profession || "—"} • {selectedDetail.employment_type || "—"} (
                    {selectedDetail.employment_time || `${selectedDetail.employment_months} meses`})
                  </strong>
                </div>
                <div>
                  <span className="text-muted">Renda Mensal + Outras:</span>{" "}
                  <strong className="mono">
                    {formatBRL(selectedDetail.monthly_income)} +{" "}
                    {formatBRL(selectedDetail.other_income)}
                  </strong>
                </div>
                <div>
                  <span className="text-muted">Despesas + Empréstimos + Financiamentos:</span>{" "}
                  <strong className="mono">
                    {formatBRL(selectedDetail.monthly_expenses)} +{" "}
                    {formatBRL(selectedDetail.existing_loans_monthly)} +{" "}
                    {formatBRL(selectedDetail.existing_financing_monthly)}
                  </strong>
                </div>
                <div>
                  <span className="text-muted">Capacidade Estimada / Declarada:</span>{" "}
                  <strong className="mono">
                    {formatBRL(selectedDetail.estimated_payment_capacity)} /{" "}
                    {formatBRL(selectedDetail.stated_payment_capacity)}
                  </strong>
                </div>
              </div>

              <div className="card stack-sm text-sm">
                <div className="fw-700">Garantias e Condições Solicitadas</div>
                <div>
                  <span className="text-muted">Bens declarados:</span>{" "}
                  <strong>
                    {[
                      selectedDetail.has_vehicle && "Veículo",
                      selectedDetail.has_property && "Imóvel",
                      selectedDetail.has_gold_or_other && "Ouro/Outros",
                    ]
                      .filter(Boolean)
                      .join(", ") || "Nenhum"}
                  </strong>
                </div>
                <div>
                  <span className="text-muted">Garantia oferecida:</span>{" "}
                  <strong>{selectedDetail.collateral_description || "Não oferecida"}</strong>
                </div>
                <div>
                  <span className="text-muted">Valor estimado / Situação:</span>{" "}
                  <strong className="mono">{formatBRL(selectedDetail.collateral_estimated_value)}</strong>{" "}
                  ({selectedDetail.collateral_paid_off_and_owned ? "Quitado e em nome próprio" : "Não quitado / terceiros"})
                </div>
                <div>
                  <span className="text-muted">Finalidade:</span>{" "}
                  <strong>{selectedDetail.loan_purpose || "—"}</strong>
                </div>
                <div>
                  <span className="text-muted">Prazo / Modalidade desejada:</span>{" "}
                  <strong>
                    {selectedDetail.desired_payoff_months} meses •{" "}
                    {selectedDetail.preferred_modality === "juros_mensais"
                      ? "Juros mensais + capital no final"
                      : "Parcelas com juros e amortização"}
                  </strong>
                </div>
              </div>
            </div>

            {/* Uploaded Documents & KYC Selfie */}
            <div className="card stack-sm">
              <div className="flex-between flex-wrap">
                <div className="fw-700 flex-row">
                  <FileText size={15} /> Documentos, Selfie KYC e Fotos Enviados ({selectedDocs.length})
                </div>
                {selectedDetail.kyc_verified && (
                  <span className="badge badge-success">KYC com Selfie Verificado ✓</span>
                )}
              </div>
              {selectedDocs.some((d) => d.category === "kyc_selfie") && (
                <div className="flex-row" style={{ gap: 14, padding: "8px 0" }}>
                  {selectedDocs
                    .filter((d) => d.category === "kyc_selfie")
                    .map((d) => (
                      <a
                        key={d.id}
                        href={getDocumentDownloadUrl(d.id, getAdminToken())}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-row"
                        style={{
                          padding: 8,
                          border: "1px solid var(--border-subtle)",
                          borderRadius: 10,
                          background: "var(--success-bg)",
                        }}
                      >
                        <img
                          src={getDocumentDownloadUrl(d.id, getAdminToken())}
                          alt="Selfie KYC"
                          style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 8 }}
                        />
                        <div className="text-xs">
                          <div className="fw-700" style={{ color: "var(--success-text)" }}>
                            Selfie KYC
                          </div>
                          <div className="text-muted">Clique para ampliar</div>
                        </div>
                      </a>
                    ))}
                </div>
              )}
              {selectedDocs.length === 0 ? (
                <div className="text-xs text-muted">Nenhum arquivo anexado nesta ficha.</div>
              ) : (
                <div className="grid-2">
                  {selectedDocs.map((d) => (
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
                  ))}
                </div>
              )}
            </div>

            {/* Admin Final Decision Panel */}
            {selectedDetail.status !== "aprovada" ? (
              <div className="card stack-md" style={{ background: "var(--bg-subtle)" }}>
                <div className="fw-700" style={{ fontSize: 15 }}>
                  Decisão do Gestor e Definição de Condições
                </div>
                <label className="checkbox-card checked">
                  <input
                    type="checkbox"
                    checked={createContractOnApprove}
                    onChange={(e) => setCreateContractOnApprove(e.target.checked)}
                  />
                  <span className="fw-600">
                    Ao aprovar, já cadastrar o cliente (com link exclusivo + PIN) e emitir o
                    contrato abaixo
                  </span>
                </label>

                {createContractOnApprove && (
                  <div className="form-grid-3">
                    <div className="form-field">
                      <label className="form-label">Valor Aprovado (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        className="form-input mono"
                        value={approvedAmount}
                        onChange={(e) => setApprovedAmount(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">Taxa de Juros Mensal (%)</label>
                      <input
                        type="number"
                        step="0.1"
                        className="form-input mono"
                        value={interestRate}
                        onChange={(e) => setInterestRate(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">Parcelas (meses)</label>
                      <input
                        type="number"
                        min="1"
                        className="form-input mono"
                        value={termMonths}
                        onChange={(e) => setTermMonths(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">Modalidade</label>
                      <select
                        className="form-select"
                        value={modality}
                        onChange={(e) =>
                          setModality(e.target.value as "amortizacao" | "juros_mensais")
                        }
                      >
                        <option value="amortizacao">Parcelas com juros e amortização</option>
                        <option value="juros_mensais">Juros mensais + capital no final</option>
                      </select>
                    </div>
                    <div className="form-field">
                      <label className="form-label">Data do 1º Vencimento</label>
                      <input
                        type="date"
                        className="form-input"
                        value={firstDueDate}
                        onChange={(e) => setFirstDueDate(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                <div className="form-field">
                  <label className="form-label">Observações / Motivo da Decisão</label>
                  <input
                    className="form-input"
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    placeholder="Anote condições negociadas ou motivo de recusa"
                  />
                </div>

                <div className="flex-between flex-wrap">
                  <div className="flex-row flex-wrap">
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={deciding}
                      onClick={() => handleDecision("recusada")}
                    >
                      <XCircle size={15} /> Recusar Proposta
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={deciding}
                      onClick={() => handleDecision("em_analise")}
                    >
                      Manter em Negociação
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={deciding}
                    onClick={() => handleDecision("aprovada")}
                  >
                    <CheckCircle2 size={15} />{" "}
                    {deciding ? "Processando..." : "Aprovar e Gerar Acesso do Cliente"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="alert alert-success flex-between">
                <span>Esta ficha já foi aprovada e convertida em cliente.</span>
                {selectedDetail.converted_client_id && (
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => navigate(`/admin/clientes/${selectedDetail.converted_client_id}`)}
                  >
                    Abrir Ficha do Cliente →
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
