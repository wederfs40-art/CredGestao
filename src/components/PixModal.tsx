import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { CheckCircle2, Copy, MessageCircle, QrCode } from "lucide-react";
import { buildWhatsAppUrl, formatBRL } from "../lib/api";

interface PixModalProps {
  open: boolean;
  onClose: () => void;
  charge: any;
  breakdown?: {
    baseRemaining: number;
    daysOverdue: number;
    lateFeeAmount: number;
    lateInterestAmount: number;
    updatedTotalDue: number;
  };
  titleSubtitle?: string;
  clientPhone?: string;
  clientName?: string;
  isAdmin?: boolean;
  onConfirmAdminPix?: (txid: string) => Promise<void>;
}

export default function PixModal({
  open,
  onClose,
  charge,
  breakdown,
  titleSubtitle,
  clientPhone,
  clientName,
  isAdmin = false,
  onConfirmAdminPix,
}: PixModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!open || !charge?.pix_copy_paste) return;
    QRCode.toDataURL(charge.pix_copy_paste, {
      width: 240,
      margin: 2,
      color: { dark: "#4C0677", light: "#FFFFFF" },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [open, charge]);

  if (!open || !charge) return null;

  function copyCode() {
    navigator.clipboard.writeText(charge.pix_copy_paste);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  async function handleConfirm() {
    if (!onConfirmAdminPix) return;
    setConfirming(true);
    try {
      await onConfirmAdminPix(charge.txid);
    } finally {
      setConfirming(false);
    }
  }

  const totalAmt = Number(charge.total_amount || 0);
  const lateFee = Number(charge.late_fee_amount ?? breakdown?.lateFeeAmount ?? 0);
  const lateInt = Number(charge.late_interest_amount ?? breakdown?.lateInterestAmount ?? 0);
  const baseAmt = Number(charge.principal_due ?? breakdown?.baseRemaining ?? totalAmt);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="flex-row">
            <QrCode size={18} style={{ color: "var(--brand-primary)" }} />
            <div>
              <h3 className="card-title">Pagamento via PIX</h3>
              {titleSubtitle && <div className="text-xs text-muted">{titleSubtitle}</div>}
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            Fechar
          </button>
        </div>

        <div className="stack-md" style={{ alignItems: "center" }}>
          {qrDataUrl && (
            <div
              style={{
                padding: 12,
                background: "#fff",
                border: "1px solid var(--border-subtle)",
                borderRadius: 14,
              }}
            >
              <img src={qrDataUrl} alt="QR Code PIX" width={210} height={210} />
            </div>
          )}

          <div
            style={{
              width: "100%",
              background: "var(--bg-subtle)",
              borderRadius: 10,
              padding: 14,
            }}
            className="stack-sm text-sm"
          >
            <div className="flex-between">
              <span className="text-muted">Valor base da parcela:</span>
              <span className="mono fw-600">{formatBRL(baseAmt)}</span>
            </div>
            {(lateFee > 0 || lateInt > 0) && (
              <>
                <div className="flex-between" style={{ color: "var(--danger-text)" }}>
                  <span>Multa por atraso:</span>
                  <span className="mono fw-600">+ {formatBRL(lateFee)}</span>
                </div>
                <div className="flex-between" style={{ color: "var(--danger-text)" }}>
                  <span>
                    Juros moratórios ({breakdown?.daysOverdue || ""} dia(s)):
                  </span>
                  <span className="mono fw-600">+ {formatBRL(lateInt)}</span>
                </div>
              </>
            )}
            <div
              className="flex-between"
              style={{
                borderTop: "1px solid var(--border-subtle)",
                paddingTop: 8,
                fontSize: 16,
              }}
            >
              <span className="fw-700">Total a Pagar Hoje:</span>
              <span className="mono fw-700" style={{ color: "var(--brand-primary)" }}>
                {formatBRL(totalAmt)}
              </span>
            </div>
          </div>

          <div style={{ width: "100%" }} className="stack-sm">
            <div className="text-xs text-muted fw-600">PIX COPIA E COLA (TXID: {charge.txid})</div>
            <div
              className="link-box"
              style={{
                wordBreak: "break-all",
                whiteSpace: "normal",
                fontSize: 11,
                maxHeight: 84,
                overflowY: "auto",
              }}
            >
              {charge.pix_copy_paste}
            </div>
            <button type="button" className="btn btn-primary" onClick={copyCode} style={{ width: "100%" }}>
              <Copy size={15} /> {copied ? "Código PIX copiado!" : "Copiar Código PIX (Copia e Cola)"}
            </button>
          </div>

          {isAdmin && (
            <div className="flex-row flex-wrap" style={{ width: "100%", justifyContent: "space-between" }}>
              {clientPhone && (
                <a
                  href={buildWhatsAppUrl(
                    clientPhone,
                    `Olá${clientName ? ` ${clientName}` : ""}! Segue o código PIX Copia e Cola atualizado (${formatBRL(totalAmt)}) para pagamento da sua parcela:\n\n${charge.pix_copy_paste}`
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-whatsapp btn-sm"
                >
                  <MessageCircle size={14} /> Enviar PIX no WhatsApp
                </a>
              )}
              {charge.status !== "paga" && onConfirmAdminPix && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={confirming}
                  onClick={handleConfirm}
                >
                  <CheckCircle2 size={14} />{" "}
                  {confirming ? "Liquidando..." : "Confirmar Baixa PIX"}
                </button>
              )}
            </div>
          )}

          <div className="text-xs text-muted" style={{ textAlign: "center" }}>
            {charge.provider === "chave_pix"
              ? "Código PIX EMV oficial gerado com sua chave PIX. Assim que liquidado, o recibo PDF fica disponível instantaneamente."
              : `Cobrança integrada via ${charge.provider.toUpperCase()} — baixa automática instantânea ao confirmar pagamento no banco.`}
          </div>
        </div>
      </div>
    </div>
  );
}
