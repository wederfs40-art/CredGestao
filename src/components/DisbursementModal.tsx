import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Download,
  FileCheck2,
  FileText,
  Mail,
  MessageCircle,
  Receipt,
  Send,
} from "lucide-react";
import { apiFetch, formatBRL, formatDateTimeBR } from "../lib/api";
import {
  downloadAuthorizationTermPdf,
  downloadContractPdf,
  downloadDisbursementReceiptPdf,
  PdfBrandingMeta,
  PdfClientData,
  PdfContractData,
} from "../lib/pdf";

interface DisbursementModalProps {
  open: boolean;
  onClose: () => void;
  companyName: string;
  branding?: PdfBrandingMeta;
  client: PdfClientData;
  contract: PdfContractData & { id: number };
  onDisbursed: () => Promise<void>;
  onToast: (msg: string) => void;
}

export default function DisbursementModal({
  open,
  onClose,
  companyName,
  branding,
  client,
  contract,
  onDisbursed,
  onToast,
}: DisbursementModalProps) {
  const [tab, setTab] = useState<"form" | "receipt" | "email">("form");
  const [disbursementMethod, setDisbursementMethod] = useState("PIX");
  const [paymentAuthorizationMode, setPaymentAuthorizationMode] = useState("PIX");
  const [disbursementBank, setDisbursementBank] = useState("");
  const [disbursementAgency, setDisbursementAgency] = useState("");
  const [disbursementAccount, setDisbursementAccount] = useState("");
  const [disbursementAccountType, setDisbursementAccountType] = useState("Conta Corrente");
  const [disbursementPixKey, setDisbursementPixKey] = useState("");
  const [disbursementOriginBank, setDisbursementOriginBank] = useState("");
  const [disbursementOriginAccount, setDisbursementOriginAccount] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [sendWhatsApp, setSendWhatsApp] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [liveContract, setLiveContract] = useState<PdfContractData & { id: number }>(contract);
  const [emailHtml, setEmailHtml] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const [deliverySummary, setDeliverySummary] = useState<string>("");

  useEffect(() => {
    if (!open || !contract) return;
    setLiveContract(contract);
    setDisbursementMethod(contract.disbursement_method || "PIX");
    setPaymentAuthorizationMode(contract.payment_authorization_mode || "PIX");
    setDisbursementBank(contract.disbursement_bank || "");
    setDisbursementAgency(contract.disbursement_agency || "");
    setDisbursementAccount(contract.disbursement_account || "");
    setDisbursementAccountType(contract.disbursement_account_type || "Conta Corrente");
    setDisbursementPixKey(contract.disbursement_pix_key || client.cpf || "");
    setDisbursementOriginBank(
      contract.disbursement_origin_bank || branding?.legalName || branding?.tradeName || companyName
    );
    setDisbursementOriginAccount(contract.disbursement_origin_account || "Conta de Pagamento PIX");
    setClientEmail(client.email || "");
    setEmailHtml("");
    setWhatsappUrl("");
    setDeliverySummary("");
    setTab(contract.disbursed_at ? "receipt" : "form");
  }, [open, contract?.id]);

  if (!open || !contract) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        contract: PdfContractData & { id: number };
        emailHtml: string;
        emailSubject: string;
        whatsappUrl: string;
        emailDelivery?: { delivered: boolean; status: string; info: string } | null;
        whatsappDelivery?: { deliveryStatus?: string; detail?: string } | null;
      }>(`/api/admin/contracts/${contract.id}/disburse`, {
        method: "POST",
        body: JSON.stringify({
          disbursementMethod,
          paymentAuthorizationMode,
          disbursementBank,
          disbursementAgency,
          disbursementAccount,
          disbursementAccountType,
          disbursementPixKey,
          disbursementOriginBank,
          disbursementOriginAccount,
          clientEmail,
          sendEmail,
          sendWhatsApp,
        }),
      });
      const merged = { ...contract, ...res.contract };
      setLiveContract(merged);
      setEmailHtml(res.emailHtml || "");
      setEmailSubject(res.emailSubject || "");
      setWhatsappUrl(res.whatsappUrl || "");

      const notes: string[] = ["Depósito PIX registrado com código de autenticação oficial!"];
      if (res.emailDelivery) notes.push(`E-mail: ${res.emailDelivery.info}`);
      if (res.whatsappDelivery?.detail) notes.push(`WhatsApp: ${res.whatsappDelivery.detail}`);
      setDeliverySummary(notes.join(" • "));
      onToast("Desembolso confirmado! Comprovante PIX e E-mail gerados.");
      setTab("receipt");
      await onDisbursed();
    } catch (err: any) {
      onToast(err.message || "Erro ao confirmar desembolso.");
    } finally {
      setSubmitting(false);
    }
  }

  const primaryColor = branding?.primaryColor || "#182280";
  const accentColor = branding?.accentColor || "#EE2B7B";

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card stack-md"
        style={{ maxWidth: 760, maxHeight: "92vh", overflowY: "auto" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 className="card-title">
              Desembolso PIX &amp; Kit de 3 Documentos — {liveContract.contract_code}
            </h3>
            <div className="text-xs text-muted">
              {client.full_name} ({client.cpf}) • Valor Liberado: {formatBRL(liveContract.principal_amount)}
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Fechar
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="tabs" style={{ marginBottom: 0 }}>
          <button
            type="button"
            className={`tab-btn ${tab === "form" ? "active" : ""}`}
            onClick={() => setTab("form")}
          >
            <Send size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />
            1. Dados do Depósito &amp; Envio
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === "receipt" ? "active" : ""}`}
            onClick={() => setTab("receipt")}
          >
            <Receipt size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />
            2. Comprovante PIX &amp; 3 PDFs
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === "email" ? "active" : ""}`}
            onClick={() => setTab("email")}
            disabled={!emailHtml}
          >
            <Mail size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />
            3. E-mail "Depósito Realizado"
          </button>
        </div>

        {deliverySummary && (
          <div className="alert alert-success text-xs">
            <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
            <span>{deliverySummary}</span>
          </div>
        )}

        {/* TAB 1: Form */}
        {tab === "form" && (
          <form className="stack-md" onSubmit={handleSubmit}>
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label">Forma de Liberação</label>
                <select
                  className="form-select"
                  value={disbursementMethod}
                  onChange={(e) => setDisbursementMethod(e.target.value)}
                >
                  <option value="PIX">PIX Instantâneo</option>
                  <option value="TED">Transferência TED</option>
                  <option value="Transferência Bancária">Transferência Bancária</option>
                </select>
              </div>
              <div className="form-field">
                <label className="form-label">Forma de Cobrança / Termo</label>
                <select
                  className="form-select"
                  value={paymentAuthorizationMode}
                  onChange={(e) => setPaymentAuthorizationMode(e.target.value)}
                >
                  <option value="PIX">PIX (QR Code / Copia e Cola)</option>
                  <option value="Transferência Automática">Transferência Automática / PIX Inteligente</option>
                  <option value="Boleto / PIX">Boleto / PIX</option>
                </select>
              </div>

              <div className="form-field">
                <label className="form-label">Instituição Destino (Banco do Cliente)</label>
                <input
                  className="form-input"
                  value={disbursementBank}
                  onChange={(e) => setDisbursementBank(e.target.value)}
                  placeholder="Ex: ITAÚ UNIBANCO S.A. (341) ou Nubank"
                  required
                />
              </div>
              <div className="form-field">
                <label className="form-label">Chave PIX Destino (opcional)</label>
                <input
                  className="form-input mono"
                  value={disbursementPixKey}
                  onChange={(e) => setDisbursementPixKey(e.target.value)}
                  placeholder="CPF, telefone, e-mail ou chave aleatória"
                />
              </div>

              <div className="form-field">
                <label className="form-label">Agência</label>
                <input
                  className="form-input mono"
                  value={disbursementAgency}
                  onChange={(e) => setDisbursementAgency(e.target.value)}
                  placeholder="Ex: 6545"
                />
              </div>
              <div className="form-field">
                <label className="form-label">Conta</label>
                <input
                  className="form-input mono"
                  value={disbursementAccount}
                  onChange={(e) => setDisbursementAccount(e.target.value)}
                  placeholder="Ex: 00015507-6"
                />
              </div>

              <div className="form-field">
                <label className="form-label">Tipo de Conta</label>
                <select
                  className="form-select"
                  value={disbursementAccountType}
                  onChange={(e) => setDisbursementAccountType(e.target.value)}
                >
                  <option value="Conta Corrente">Conta Corrente</option>
                  <option value="Conta Poupança">Conta Poupança</option>
                  <option value="Conta de Pagamento">Conta de Pagamento</option>
                </select>
              </div>
              <div className="form-field">
                <label className="form-label">E-mail do Cliente (para envio)</label>
                <input
                  type="email"
                  className="form-input"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="cliente@email.com"
                />
              </div>

              <div className="form-field">
                <label className="form-label">Instituição de Origem (Sua Empresa)</label>
                <input
                  className="form-input"
                  value={disbursementOriginBank}
                  onChange={(e) => setDisbursementOriginBank(e.target.value)}
                  placeholder="Ex: Banco Cora / Banco Inter / Sua Credora"
                />
              </div>
              <div className="form-field">
                <label className="form-label">Conta de Origem</label>
                <input
                  className="form-input mono"
                  value={disbursementOriginAccount}
                  onChange={(e) => setDisbursementOriginAccount(e.target.value)}
                  placeholder="Ex: Ag 0001 • Cc 9900217-1"
                />
              </div>
            </div>

            <div className="grid-2">
              <label className={`checkbox-card ${sendEmail ? "checked" : ""}`}>
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(e) => setSendEmail(e.target.checked)}
                />
                <span className="text-xs fw-600">
                  Gerar &amp; disparar E-mail "Eba! Seu depósito foi realizado 💰"
                </span>
              </label>
              <label className={`checkbox-card ${sendWhatsApp ? "checked" : ""}`}>
                <input
                  type="checkbox"
                  checked={sendWhatsApp}
                  onChange={(e) => setSendWhatsApp(e.target.checked)}
                />
                <span className="text-xs fw-600">
                  Notificar cliente no WhatsApp com link do Portal &amp; Indique e Ganhe
                </span>
              </label>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <CheckCircle2 size={15} />{" "}
                {submitting
                  ? "Confirmando..."
                  : liveContract.disbursed_at
                  ? "Atualizar & Gerar Comprovante/E-mail"
                  : "Confirmar Depósito PIX & Gerar Kit"}
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: Live QI Tech-style Visual Receipt + 3 PDF downloads */}
        {tab === "receipt" && (
          <div className="stack-md">
            <div className="flex-row flex-wrap" style={{ justifyContent: "center", gap: 10 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => downloadDisbursementReceiptPdf(companyName, client, liveContract, branding)}
              >
                <Download size={14} /> Baixar Comprovante PIX (PDF)
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => downloadContractPdf(companyName, client, liveContract, branding)}
              >
                <FileText size={14} /> Baixar Contrato Completo (PDF)
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => downloadAuthorizationTermPdf(companyName, client, liveContract, branding)}
              >
                <FileCheck2 size={14} /> Baixar Termo de Autorização (PDF)
              </button>
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-whatsapp btn-sm"
                >
                  <MessageCircle size={14} /> Enviar no WhatsApp
                </a>
              )}
            </div>

            {/* QI Tech-style Visual Receipt Preview */}
            <div
              style={{
                maxWidth: 440,
                width: "100%",
                margin: "0 auto",
                borderRadius: 16,
                overflow: "hidden",
                border: "1px solid var(--border-subtle)",
                background: "#ffffff",
                color: "#1e293b",
                boxShadow: "var(--shadow-md)",
              }}
            >
              <div
                style={{
                  background: primaryColor,
                  borderTop: `4px solid ${accentColor}`,
                  color: "#ffffff",
                  padding: "22px 20px 28px",
                  textAlign: "center",
                  position: "relative",
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.9, letterSpacing: "0.06em" }}>
                  {(branding?.tradeName || companyName).toUpperCase()}
                </div>
                <div style={{ fontSize: 18, fontWeight: 800, marginTop: 6 }}>
                  Comprovante de Transação
                </div>
                <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>
                  {formatDateTimeBR(liveContract.disbursed_at || liveContract.start_date)}
                </div>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: "50%",
                    background: accentColor,
                    color: "#ffffff",
                    fontWeight: 800,
                    fontSize: 17,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    position: "absolute",
                    left: "50%",
                    bottom: -17,
                    transform: "translateX(-50%)",
                    boxShadow: "0 4px 10px rgba(0,0,0,0.18)",
                  }}
                >
                  $
                </div>
              </div>

              <div style={{ padding: "28px 24px 20px" }}>
                <div style={{ textAlign: "center", marginBottom: 22 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", letterSpacing: "0.05em" }}>
                    PAGAMENTO VIA {(liveContract.disbursement_method || "PIX").toUpperCase()}
                  </div>
                  <div className="mono" style={{ fontSize: 28, fontWeight: 800, color: "#1e293b", marginTop: 2 }}>
                    {formatBRL(liveContract.principal_amount)}
                  </div>
                </div>

                {/* Origem */}
                <div style={{ marginBottom: 18 }}>
                  <div
                    style={{
                      display: "inline-block",
                      fontSize: 13.5,
                      fontWeight: 800,
                      color: primaryColor,
                      background: "linear-gradient(transparent 55%, rgba(238,43,123,0.14) 55%)",
                      paddingRight: 8,
                      marginBottom: 10,
                    }}
                  >
                    Origem
                  </div>
                  <div className="stack-sm" style={{ gap: 7, fontSize: 12.2 }}>
                    <div className="flex-between" style={{ gap: 12 }}>
                      <span style={{ color: "#64748b" }}>Nome</span>
                      <strong style={{ textAlign: "right" }}>
                        {(branding?.legalName || branding?.tradeName || companyName).toUpperCase()}
                      </strong>
                    </div>
                    {branding?.cnpj && (
                      <div className="flex-between" style={{ gap: 12 }}>
                        <span style={{ color: "#64748b" }}>CPF/CNPJ</span>
                        <strong className="mono">{branding.cnpj}</strong>
                      </div>
                    )}
                    <div className="flex-between" style={{ gap: 12 }}>
                      <span style={{ color: "#64748b" }}>Instituição</span>
                      <strong>{liveContract.disbursement_origin_bank || companyName}</strong>
                    </div>
                    <div className="flex-between" style={{ gap: 12 }}>
                      <span style={{ color: "#64748b" }}>Conta / Ref.</span>
                      <strong>{liveContract.disbursement_origin_account || "Conta de Pagamento"}</strong>
                    </div>
                  </div>
                </div>

                {/* Destino */}
                <div>
                  <div
                    style={{
                      display: "inline-block",
                      fontSize: 13.5,
                      fontWeight: 800,
                      color: primaryColor,
                      background: "linear-gradient(transparent 55%, rgba(238,43,123,0.14) 55%)",
                      paddingRight: 8,
                      marginBottom: 10,
                    }}
                  >
                    Destino
                  </div>
                  <div className="stack-sm" style={{ gap: 7, fontSize: 12.2 }}>
                    <div className="flex-between" style={{ gap: 12 }}>
                      <span style={{ color: "#64748b" }}>Nome do Beneficiário</span>
                      <strong style={{ textAlign: "right" }}>{client.full_name.toUpperCase()}</strong>
                    </div>
                    <div className="flex-between" style={{ gap: 12 }}>
                      <span style={{ color: "#64748b" }}>CPF/CNPJ</span>
                      <strong className="mono">{client.cpf}</strong>
                    </div>
                    <div className="flex-between" style={{ gap: 12 }}>
                      <span style={{ color: "#64748b" }}>Instituição Financeira</span>
                      <strong style={{ textAlign: "right" }}>
                        {liveContract.disbursement_bank || "PIX do Beneficiário"}
                      </strong>
                    </div>
                    {liveContract.disbursement_agency && (
                      <div className="flex-between" style={{ gap: 12 }}>
                        <span style={{ color: "#64748b" }}>Agência</span>
                        <strong className="mono">{liveContract.disbursement_agency}</strong>
                      </div>
                    )}
                    {(liveContract.disbursement_account || liveContract.disbursement_pix_key) && (
                      <div className="flex-between" style={{ gap: 12 }}>
                        <span style={{ color: "#64748b" }}>
                          {liveContract.disbursement_account ? "Conta" : "Chave PIX"}
                        </span>
                        <strong className="mono">
                          {liveContract.disbursement_account || liveContract.disbursement_pix_key}
                        </strong>
                      </div>
                    )}
                    <div className="flex-between" style={{ gap: 12 }}>
                      <span style={{ color: "#64748b" }}>Tipo da Conta</span>
                      <strong>{liveContract.disbursement_account_type || "Conta Corrente"}</strong>
                    </div>
                  </div>
                </div>
              </div>

              <div
                style={{
                  background: "#f8fafc",
                  borderTop: "1.5px dashed #cbd5e1",
                  padding: "14px 20px",
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: 11, color: "#64748b" }}>Código de autenticação</div>
                <div className="mono fw-700" style={{ fontSize: 11.5, color: "#0f172a", marginTop: 2 }}>
                  {liveContract.disbursement_auth_code || `AUTH-${liveContract.contract_code}`}
                </div>
                <div style={{ fontSize: 10.5, color: "#64748b", marginTop: 6 }}>
                  {branding?.legalName || companyName}
                  {branding?.cnpj ? ` • CNPJ ${branding.cnpj}` : ""}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Live Facio-style Email Preview */}
        {tab === "email" && emailHtml && (
          <div className="stack-md">
            <div className="flex-between flex-wrap">
              <div className="text-xs text-muted">
                <strong>Assunto:</strong> {emailSubject}
              </div>
              <div className="flex-row">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(emailHtml);
                    onToast("HTML do E-mail de Depósito copiado!");
                  }}
                >
                  <Copy size={13} /> Copiar HTML
                </button>
                {whatsappUrl && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-whatsapp btn-sm"
                  >
                    <MessageCircle size={13} /> Abrir WhatsApp
                  </a>
                )}
              </div>
            </div>
            <iframe
              title="Prévia do E-mail de Depósito Realizado"
              srcDoc={emailHtml}
              style={{
                width: "100%",
                height: 540,
                border: "1px solid var(--border-subtle)",
                borderRadius: 12,
                background: "#ffffff",
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
