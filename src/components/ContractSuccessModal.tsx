import React from "react";
import {
  Calendar,
  Download,
  FileCheck2,
  FileText,
  Gift,
  Receipt,
  Share2,
  Wallet,
  Banknote,
} from "lucide-react";
import { buildWhatsAppUrl, formatBRL } from "../lib/api";
import {
  downloadAuthorizationTermPdf,
  downloadContractPdf,
  downloadDisbursementReceiptPdf,
  PdfBrandingMeta,
  PdfClientData,
  PdfContractData,
} from "../lib/pdf";

interface ContractSuccessModalProps {
  open: boolean;
  onClose: () => void;
  companyName: string;
  branding?: PdfBrandingMeta;
  client: PdfClientData;
  contract: PdfContractData | null;
  referral?: {
    enabled?: boolean;
    referralCode?: string;
    code?: string;
    shareUrl?: string;
    bonusAmount?: number;
  } | null;
  onToast?: (msg: string) => void;
}

function formatShortDayMonth(dateStr?: string): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr.length === 10 ? `${dateStr}T12:00:00` : dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return `dia ${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}`;
}

export default function ContractSuccessModal({
  open,
  onClose,
  companyName,
  branding,
  client,
  contract,
  referral,
  onToast,
}: ContractSuccessModalProps) {
  if (!open || !contract) return null;

  const firstInst =
    contract.installments && contract.installments.length > 0 ? contract.installments[0] : null;
  const dueValue = firstInst
    ? Number(firstInst.total_amount)
    : Number(contract.total_with_interest || contract.principal_amount || 0);
  const dueDateLabel = formatShortDayMonth(firstInst?.due_date_str || firstInst?.due_date || contract.first_due_date);
  const payMode = contract.payment_authorization_mode || contract.disbursement_method || "PIX";
  const bonusAmount = Number(referral?.bonusAmount || 30);
  // O payload do portal usa `code`/`shareUrl`; `referralCode` mantido por compatibilidade.
  const refCode = referral?.code || referral?.referralCode || "";
  const referralLink =
    referral?.shareUrl ||
    (refCode
      ? `${window.location.origin}/pre-analise?ref=${encodeURIComponent(refCode)}`
      : `${window.location.origin}/pre-analise`);

  function handleShareReferral() {
    const text = `Acabei de contratar meu crédito digital na ${companyName} e foi super rápido! Faça sua pré-análise pelo meu link de indicação: ${referralLink}`;
    navigator.clipboard?.writeText(referralLink).catch(() => {});
    onToast?.("Link de indicação copiado! Abrindo WhatsApp...");
    window.open(buildWhatsAppUrl("", text), "_blank", "noopener,noreferrer");
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card stack-md"
        style={{ maxWidth: 460, padding: "28px 24px 24px" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top brand bar */}
        <div style={{ textAlign: "center", fontWeight: 800, fontSize: 16, letterSpacing: "-0.02em" }}>
          {companyName}
        </div>

        {/* Celebratory Hero (Facio style) */}
        <div className="stack-sm">
          <div style={{ fontSize: 52, lineHeight: 1 }} aria-hidden="true">
            🎉
          </div>
          <h2
            style={{
              margin: "4px 0 0",
              fontSize: 30,
              fontWeight: 800,
              letterSpacing: "-0.035em",
              lineHeight: 1.1,
            }}
          >
            Tudo certo!
          </h2>
          <p className="text-secondary" style={{ margin: 0, fontSize: 15, lineHeight: 1.45 }}>
            {contract.disbursed_at
              ? "Seu depósito já foi realizado e o comprovante está pronto abaixo."
              : "Assinatura confirmada! O dinheiro já está sendo enviado para sua conta."}
          </p>
        </div>

        {/* High-Conversion "Indique e Ganhe" Banner (Facio amber card) */}
        <div
          style={{
            background: "linear-gradient(135deg, #fff4e2 0%, #ffedd5 100%)",
            border: "1px solid #fed7aa",
            borderRadius: 16,
            padding: "16px 18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
            color: "#1f2937",
          }}
        >
          <div className="stack-sm" style={{ gap: 6, flex: 1 }}>
            <div style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.2 }}>
              Ganhe{" "}
              <span
                style={{
                  background: "linear-gradient(transparent 52%, #6ee7b7 52%)",
                  padding: "0 3px",
                }}
              >
                {formatBRL(bonusAmount)}
              </span>{" "}
              por cada indicação
            </div>
            <div style={{ fontSize: 12.2, color: "#4b5563", lineHeight: 1.4 }}>
              Vale para cada pessoa indicada que contratar e pagar em dia
            </div>
            <div style={{ marginTop: 4 }}>
              <button
                type="button"
                onClick={handleShareReferral}
                style={{
                  border: "none",
                  borderRadius: 999,
                  background: "#1f2937",
                  color: "#ffffff",
                  padding: "8px 14px",
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <Share2 size={13} /> Indique agora
              </button>
            </div>
          </div>
          <div
            style={{
              width: 66,
              height: 66,
              borderRadius: 16,
              background: "rgba(255,255,255,0.75)",
              border: "1px solid #fdba74",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--brand-primary)",
              flexShrink: 0,
            }}
          >
            <Gift size={32} />
          </div>
        </div>

        {/* Clean 3-Row Summary Card (Facio style) */}
        <div
          className="card stack-sm"
          style={{ padding: "14px 16px", boxShadow: "var(--shadow-sm)", gap: 12 }}
        >
          <div className="flex-between">
            <div className="flex-row" style={{ gap: 10 }}>
              <span
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: "50%",
                  background: "#e6fbf2",
                  color: "#059669",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Banknote size={16} />
              </span>
              <span className="text-sm text-secondary fw-600">Valor solicitado</span>
            </div>
            <span className="mono fw-700" style={{ fontSize: 15 }}>
              {formatBRL(contract.principal_amount)}
            </span>
          </div>

          <div className="flex-between">
            <div className="flex-row" style={{ gap: 10 }}>
              <span
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: "50%",
                  background: "#fef3c7",
                  color: "#d97706",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Wallet size={16} />
              </span>
              <span className="text-sm text-secondary fw-600">
                {contract.term_months > 1 ? "Valor da 1ª parcela" : "Valor a pagar no vencimento"}
              </span>
            </div>
            <span className="mono fw-700" style={{ fontSize: 15 }}>
              {formatBRL(dueValue)}
            </span>
          </div>

          <div className="flex-between">
            <div className="flex-row" style={{ gap: 10 }}>
              <span
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: "50%",
                  background: "#e0e7ff",
                  color: "#4338ca",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Calendar size={16} />
              </span>
              <span className="text-sm text-secondary fw-600">{payMode}</span>
            </div>
            <span className="fw-700 text-sm">{dueDateLabel}</span>
          </div>
        </div>

        {/* 3-PDF Official Kit Quick Downloads */}
        <div className="stack-sm" style={{ gap: 8 }}>
          <div className="text-xs fw-700 text-muted">SEUS DOCUMENTOS OFICIAIS (PDF)</div>
          <div className="flex-row flex-wrap" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ flex: 1 }}
              onClick={() => downloadContractPdf(companyName, client, contract, branding)}
            >
              <FileText size={13} /> Contrato
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ flex: 1 }}
              onClick={() => downloadAuthorizationTermPdf(companyName, client, contract, branding)}
            >
              <FileCheck2 size={13} /> Termo
            </button>
            {contract.disbursed_at && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ flex: 1 }}
                onClick={() => downloadDisbursementReceiptPdf(companyName, client, contract, branding)}
              >
                <Receipt size={13} /> Comprovante
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          style={{ width: "100%" }}
          onClick={onClose}
        >
          <Download size={15} style={{ display: "none" }} /> Voltar ao início
        </button>
      </div>
    </div>
  );
}
