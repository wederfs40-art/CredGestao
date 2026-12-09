import React, { useEffect, useState } from "react";
import { AlertTriangle, ShieldCheck, ShieldAlert } from "lucide-react";
import { apiFetch } from "../lib/api";

interface FraudAlert {
  code: string;
  severity: "bloqueio" | "alto" | "medio";
  title: string;
  detail: string;
  matchedRef?: string;
}

export default function AntifraudRadarBanner({ preAnalysisId }: { preAnalysisId: number }) {
  const [loading, setLoading] = useState(true);
  const [riskLevel, setRiskLevel] = useState<string>("baixo");
  const [alerts, setAlerts] = useState<FraudAlert[]>([]);

  useEffect(() => {
    if (!preAnalysisId) return;
    setLoading(true);
    apiFetch<{ antifraud: { riskLevel: string; alerts: FraudAlert[] } }>(
      `/api/admin/antifraud/pre-analysis/${preAnalysisId}`
    )
      .then((res) => {
        if (res.antifraud) {
          setRiskLevel(res.antifraud.riskLevel || "baixo");
          setAlerts(res.antifraud.alerts || []);
        }
      })
      .catch(() => {
        setAlerts([]);
      })
      .finally(() => setLoading(false));
  }, [preAnalysisId]);

  if (loading) {
    return (
      <div className="alert alert-info text-xs">
        Verificando vínculos internos no Radar Antifraude...
      </div>
    );
  }

  if (alerts.length === 0) {
    return (
      <div
        className="flex-row text-xs fw-600"
        style={{
          padding: "10px 14px",
          borderRadius: 12,
          background: "var(--success-bg)",
          color: "var(--success-text)",
        }}
      >
        <ShieldCheck size={16} />
        Radar Antifraude Interno: nenhum vínculo duplicado (telefone, endereço, placa ou lista
        restritiva) encontrado nesta ficha.
      </div>
    );
  }

  const isHigh = riskLevel === "alto" || riskLevel === "bloqueado";

  return (
    <div
      className="stack-sm"
      style={{
        padding: 14,
        borderRadius: 14,
        background: isHigh ? "var(--danger-bg)" : "var(--warning-bg)",
        border: `1.5px solid ${isHigh ? "rgba(244,63,94,0.4)" : "rgba(245,158,11,0.4)"}`,
      }}
    >
      <div
        className="flex-row fw-700 text-sm"
        style={{ color: isHigh ? "var(--danger-text)" : "var(--warning-text)" }}
      >
        {isHigh ? <ShieldAlert size={17} /> : <AlertTriangle size={17} />}
        Radar Antifraude Interno — {alerts.length} alerta(s) de vínculo detectado(s)
      </div>
      {alerts.map((al, idx) => (
        <div key={idx} className="text-xs">
          <strong>• {al.title}:</strong> {al.detail}
        </div>
      ))}
    </div>
  );
}
