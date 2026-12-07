import React, { useEffect, useRef, useState } from "react";
import { Eraser, PenTool, ShieldCheck } from "lucide-react";
import { formatBRL, formatDateBR } from "../lib/api";

interface SignaturePadModalProps {
  open: boolean;
  onClose: () => void;
  contract: any;
  clientName: string;
  clientCpf: string;
  onSign: (signatureDataUrl: string) => Promise<void>;
}

export default function SignaturePadModal({
  open,
  onClose,
  contract,
  clientName,
  clientCpf,
  onSign,
}: SignaturePadModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setHasStroke(false);
    setAccepted(false);
    setError("");
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = "#2A0845";
        ctx.lineWidth = 2.4;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
      }
    }
  }, [open, contract?.id]);

  if (!open || !contract) return null;

  function getCoords(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setDrawing(true);
    setHasStroke(true);
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function onPointerUp() {
    setDrawing(false);
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  }

  async function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!hasStroke) {
      setError("Desenhe sua assinatura no quadro acima.");
      return;
    }
    if (!accepted) {
      setError("Marque a caixa confirmando que leu e concorda com o contrato.");
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    setError("");
    setSubmitting(true);
    try {
      const dataUrl = canvas.toDataURL("image/png");
      await onSign(dataUrl);
      onClose();
    } catch (err: any) {
      setError(err.message || "Falha ao registrar assinatura digital.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="flex-row">
            <PenTool size={18} style={{ color: "var(--brand-primary)" }} />
            <div>
              <h3 className="card-title">Assinatura Eletrônica de Contrato</h3>
              <div className="text-xs text-muted mono">
                Contrato {contract.contract_code} • {clientName} ({clientCpf})
              </div>
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            Fechar
          </button>
        </div>

        <form className="stack-md" onSubmit={handleConfirm}>
          {error && <div className="alert alert-danger">{error}</div>}

          <div
            className="card text-xs stack-sm"
            style={{ background: "var(--bg-subtle)", padding: 14, maxHeight: 165, overflowY: "auto" }}
          >
            <div className="fw-700 text-sm">Resumo das Condições Contratadas</div>
            <div>
              <strong>Valor Emprestado:</strong> {formatBRL(contract.principal_amount)} •{" "}
              <strong>Taxa:</strong> {Number(contract.interest_rate_monthly).toFixed(2)}% a.m. •{" "}
              <strong>Prazo:</strong> {contract.term_months} parcela(s)
            </div>
            <div>
              <strong>1º Vencimento:</strong> {formatDateBR(contract.first_due_date)} •{" "}
              <strong>Modalidade:</strong>{" "}
              {contract.modality === "juros_mensais"
                ? "Juros mensais + capital no final"
                : "Parcelas fixas com juros e amortização"}
            </div>
            <div>
              <strong>Encargos por Atraso:</strong> multa de{" "}
              {Number(contract.late_fee_pct ?? 2).toFixed(2)}% sobre a parcela em aberto + juros
              moratórios de {Number(contract.daily_interest_pct ?? 0.0333).toFixed(4)}% ao dia.
            </div>
            <div className="text-muted">
              Ao assinar eletronicamente abaixo, serão registrados de forma imutável a imagem da sua
              assinatura, data e horário exatos, endereço IP, dispositivo e hash criptográfico
              SHA-256 de integridade do documento, incorporados ao PDF do contrato.
            </div>
          </div>

          <div className="stack-sm">
            <div className="flex-between">
              <label className="form-label">Desenhe sua assinatura abaixo (dedo ou mouse)</label>
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearCanvas}>
                <Eraser size={13} /> Limpar
              </button>
            </div>
            <div
              style={{
                border: "1.5px dashed var(--border-strong)",
                borderRadius: 12,
                overflow: "hidden",
                background: "#fff",
                touchAction: "none",
              }}
            >
              <canvas
                ref={canvasRef}
                width={560}
                height={165}
                style={{ width: "100%", height: 165, display: "block", cursor: "crosshair" }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerLeave={onPointerUp}
              />
            </div>
          </div>

          <label className={`checkbox-card ${accepted ? "checked" : ""}`}>
            <input
              type="checkbox"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
            />
            <span className="text-xs fw-600">
              Declaro que li integralmente os termos, valores, vencimentos e encargos deste contrato
              e concordo com a assinatura eletrônica.
            </span>
          </label>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <ShieldCheck size={15} /> {submitting ? "Registrando..." : "Confirmar Assinatura Digital"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
