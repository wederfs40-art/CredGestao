import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Gift,
  Handshake,
  MessageCircle,
  QrCode,
  Sparkles,
} from "lucide-react";
import { apiFetch, buildWhatsAppUrl, formatBRL } from "../lib/api";

interface PortalEnterpriseCardsProps {
  accessToken: string;
  companyName: string;
  referral?: {
    enabled?: boolean;
    eligible?: boolean;
    minScore?: number;
    clientScore?: number;
    code?: string;
    shareUrl?: string;
    bonusAmount?: number;
    limitBoost?: number;
    bonusBalance?: number;
    totalReferrals?: number;
    convertedReferrals?: number;
  } | null;
  hasOverdue: boolean;
  onToast: (msg: string) => void;
}

export default function PortalEnterpriseCards({
  accessToken,
  companyName,
  referral,
  hasOverdue,
  onToast,
}: PortalEnterpriseCardsProps) {
  const [proposals, setProposals] = useState<any[]>([]);
  const [acceptingKey, setAcceptingKey] = useState<string | null>(null);
  const [activeAgreement, setActiveAgreement] = useState<any | null>(null);

  useEffect(() => {
    if (!hasOverdue || !accessToken) return;
    apiFetch<{ enabled?: boolean; proposals?: any[] }>(
      `/api/portal/${encodeURIComponent(accessToken)}/renegotiation/options`,
      { authMode: "portal" }
    )
      .then((res) => {
        if (res.enabled && Array.isArray(res.proposals)) {
          setProposals(res.proposals);
          const pending = res.proposals.find((p) => p.pendingAgreement)?.pendingAgreement;
          if (pending) setActiveAgreement(pending);
        }
      })
      .catch(() => {
        // Optional before migration 20261209100000
      });
  }, [accessToken, hasOverdue]);

  async function handleAccept(
    contractId: number,
    optionType: "avista_pix" | "parcelado",
    installmentsCount = 3
  ) {
    const key = `${contractId}-${optionType}`;
    setAcceptingKey(key);
    try {
      const res = await apiFetch<{ agreement: any }>(
        `/api/portal/${encodeURIComponent(accessToken)}/renegotiation/accept`,
        {
          method: "POST",
          authMode: "portal",
          body: JSON.stringify({ contractId, optionType, installmentsCount }),
        }
      );
      setActiveAgreement(res.agreement);
      onToast("Acordo gerado! Copie o código PIX abaixo para regularizar agora mesmo.");
    } catch (err: any) {
      onToast(err.message || "Erro ao gerar acordo.");
    } finally {
      setAcceptingKey(null);
    }
  }

  return (
    <div className="stack-md">
      {/* 1. Self-Service Renegotiation Card (Only when overdue & eligible) */}
      {proposals.length > 0 && (
        <div
          className="card stack-md"
          style={{
            borderColor: "var(--brand-primary)",
            background: "linear-gradient(160deg, var(--brand-soft) 0%, var(--bg-surface) 60%)",
          }}
        >
          <div className="flex-between flex-wrap">
            <div className="flex-row">
              <div className="kpi-icon purple">
                <Handshake size={18} />
              </div>
              <div>
                <h3 className="card-title">
                  Regularize sem falar com ninguém — Acordo em 1 Clique
                </h3>
                <div className="text-xs text-secondary">
                  Escolha uma condição especial abaixo e gere seu PIX de regularização na hora.
                </div>
              </div>
            </div>
            <span className="badge badge-info">Self-Service 24h</span>
          </div>

          {proposals.map((prop) => (
            <div key={prop.contractId} className="stack-sm">
              <div className="text-xs text-muted">
                Contrato <strong className="mono">{prop.contractCode}</strong> •{" "}
                {prop.maxDaysOverdue} dia(s) de atraso • Total atualizado:{" "}
                <strong className="mono">{formatBRL(prop.totalWithCharges)}</strong> (inclui{" "}
                {formatBRL(prop.lateChargesTotal)} de encargos)
              </div>

              <div className="grid-2">
                {/* Option A: Cash PIX with discount */}
                <div className="card stack-sm" style={{ padding: 18 }}>
                  <div className="flex-between">
                    <span className="badge badge-success">
                      {prop.avistaOption.discountPct}% OFF nos encargos
                    </span>
                    <span className="text-xs text-muted">À vista no PIX</span>
                  </div>
                  <div className="mono fw-700" style={{ fontSize: 24, color: "var(--brand-mint)" }}>
                    {formatBRL(prop.avistaOption.agreedTotal)}
                  </div>
                  <div className="text-xs text-secondary">
                    Economia de <strong>{formatBRL(prop.avistaOption.discountAmount)}</strong> para
                    quitar todo o saldo hoje no PIX.
                  </div>
                  <button
                    type="button"
                    className="btn btn-mint btn-sm"
                    disabled={acceptingKey !== null}
                    onClick={() => handleAccept(prop.contractId, "avista_pix", 1)}
                  >
                    <QrCode size={14} />{" "}
                    {acceptingKey === `${prop.contractId}-avista_pix`
                      ? "Gerando PIX..."
                      : "Quitar à vista no PIX"}
                  </button>
                </div>

                {/* Option B: Installments with PIX down payment */}
                <div className="card stack-sm" style={{ padding: 18 }}>
                  <div className="flex-between">
                    <span className="badge badge-info">
                      Entrada + {prop.parceladoOption.installmentsCount}x
                    </span>
                    <span className="text-xs text-muted">Parcelado</span>
                  </div>
                  <div className="mono fw-700" style={{ fontSize: 22 }}>
                    Entrada {formatBRL(prop.parceladoOption.downPayment)}
                  </div>
                  <div className="text-xs text-secondary">
                    + {prop.parceladoOption.installmentsCount} parcelas de{" "}
                    <strong>{formatBRL(prop.parceladoOption.monthlyParcel)}</strong> (desconto de{" "}
                    {prop.parceladoOption.discountPct}% nos encargos).
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={acceptingKey !== null}
                    onClick={() =>
                      handleAccept(
                        prop.contractId,
                        "parcelado",
                        prop.parceladoOption.installmentsCount
                      )
                    }
                  >
                    <Handshake size={14} />{" "}
                    {acceptingKey === `${prop.contractId}-parcelado`
                      ? "Gerando acordo..."
                      : "Fechar Parcelado com PIX"}
                  </button>
                </div>
              </div>
            </div>
          ))}

          {activeAgreement && activeAgreement.pix_copy_paste && (
            <div
              className="card stack-sm"
              style={{ background: "var(--success-bg)", borderColor: "var(--brand-mint)" }}
            >
              <div className="flex-between flex-wrap">
                <span className="fw-700 text-sm flex-row">
                  <CheckCircle2 size={16} style={{ color: "var(--success-text)" }} />
                  Acordo #{activeAgreement.id} gerado — PIX de{" "}
                  {formatBRL(activeAgreement.down_payment_amount)}
                </span>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(activeAgreement.pix_copy_paste);
                    onToast("Código PIX Copia e Cola do acordo copiado!");
                  }}
                >
                  <Copy size={13} /> Copiar PIX Copia e Cola
                </button>
              </div>
              <div className="link-box">{activeAgreement.pix_copy_paste}</div>
              <div className="text-xs text-secondary">
                Após realizar o PIX no seu banco, o gestor confirma automaticamente e seu contrato é
                regularizado!
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Viral "Indique e Ganhe" Card (Only for eligible good payers) */}
      {referral?.enabled && referral?.eligible && referral?.shareUrl && (
        <div
          className="card stack-sm"
          style={{
            background: "linear-gradient(135deg, var(--brand-soft) 0%, var(--brand-mint-soft) 100%)",
            borderColor: "var(--brand-soft-border)",
          }}
        >
          <div className="flex-between flex-wrap">
            <div className="flex-row">
              <div className="kpi-icon mint">
                <Gift size={18} />
              </div>
              <div>
                <div className="fw-700 flex-row" style={{ fontSize: 16 }}>
                  Indique um Amigo e Ganhe {formatBRL(referral.bonusAmount || 100)}
                  <span className="badge badge-success">
                    <Sparkles size={11} /> VIP Score {referral.clientScore}
                  </span>
                </div>
                <div className="text-xs text-secondary" style={{ marginTop: 2 }}>
                  A cada amigo aprovado pelo seu link exclusivo, você ganha{" "}
                  <strong>{formatBRL(referral.bonusAmount || 100)} de bônus</strong> +{" "}
                  <strong>{formatBRL(referral.limitBoost || 500)} extra de limite</strong>!
                </div>
              </div>
            </div>

            <div className="text-xs" style={{ textAlign: "right" }}>
              <div>
                Indicados: <strong>{referral.convertedReferrals || 0}</strong> aprovado(s) /{" "}
                {referral.totalReferrals || 0} total
              </div>
              <div>
                Saldo de bônus:{" "}
                <strong className="mono" style={{ color: "var(--brand-mint)" }}>
                  {formatBRL(referral.bonusBalance || 0)}
                </strong>
              </div>
            </div>
          </div>

          <div className="flex-between flex-wrap" style={{ gap: 10 }}>
            <div className="link-box" style={{ flex: 1, minWidth: 220 }}>
              {referral.shareUrl}
            </div>
            <div className="flex-row">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  navigator.clipboard?.writeText(referral.shareUrl || "");
                  onToast("Seu link de indicação VIP foi copiado!");
                }}
              >
                <Copy size={13} /> Copiar Link
              </button>
              <a
                href={buildWhatsAppUrl(
                  "",
                  `Oi! Eu uso o crédito digital da ${companyName} e recomendo demais (tudo rápido no PIX). Se precisar, faz sua pré-análise pelo meu link VIP de indicação: ${referral.shareUrl}`
                )}
                target="_blank"
                rel="noreferrer"
                className="btn btn-whatsapp btn-sm"
              >
                <MessageCircle size={14} /> Indicar no WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
