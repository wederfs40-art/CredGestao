import React from "react";
import { formatDateBR } from "../lib/api";

export function getScoreColor(score: number): string {
  if (score >= 800) return "hsl(148, 72%, 28%)";
  if (score >= 650) return "hsl(158, 56%, 36%)";
  if (score >= 500) return "hsl(36, 88%, 40%)";
  if (score >= 350) return "hsl(18, 82%, 44%)";
  return "hsl(0, 74%, 44%)";
}

export function ClassificationBadge({ classification }: { classification: string }) {
  const c = (classification || "").toLowerCase();
  let cls = "badge-neutral";
  if (c === "excelente" || c === "bom") cls = "badge-success";
  else if (c === "regular") cls = "badge-warning";
  else if (c === "ruim" || c === "alto risco") cls = "badge-danger";

  return <span className={`badge ${cls}`}>{classification || "Regular"}</span>;
}

export function VerdictBadge({ verdict }: { verdict: string }) {
  if (verdict === "favoravel") {
    return <span className="badge badge-success">Perfil Favorável</span>;
  }
  if (verdict === "alto_risco") {
    return <span className="badge badge-danger">Alto Risco</span>;
  }
  return <span className="badge badge-warning">Exige Atenção</span>;
}

export function InstallmentStatusBadge({
  status,
  daysOverdue,
}: {
  status: string;
  daysOverdue?: number;
}) {
  if (status === "pago") return <span className="badge badge-success">Paga</span>;
  if (status === "atrasado" || (daysOverdue !== undefined && daysOverdue > 0 && status !== "pago")) {
    return (
      <span className="badge badge-danger">
        Atrasada{daysOverdue && daysOverdue > 0 ? ` (${daysOverdue}d)` : ""}
      </span>
    );
  }
  if (status === "parcial") return <span className="badge badge-warning">Parcial</span>;
  if (daysOverdue === 0) return <span className="badge badge-warning">Vence Hoje</span>;
  return <span className="badge badge-info">Pendente</span>;
}

export function ScoreGauge({
  score,
  classification,
  size = 160,
}: {
  score: number;
  classification?: string;
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(1000, Number(score) || 0));
  const radius = 58;
  const circumference = Math.PI * radius; // semi-circle
  const dashOffset = circumference * (1 - clamped / 1000);
  const color = getScoreColor(clamped);

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: size }}>
      <svg viewBox="0 0 150 92" width={size} height={(size * 92) / 150}>
        <path
          d="M 17 78 A 58 58 0 0 1 133 78"
          fill="none"
          stroke="hsl(220, 14%, 90%)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M 17 78 A 58 58 0 0 1 133 78"
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: "stroke-dashoffset 0.5s ease" }}
        />
        <text
          x="75"
          y="64"
          textAnchor="middle"
          fontSize="26"
          fontWeight="800"
          fill="hsl(222, 32%, 12%)"
          fontFamily="JetBrains Mono, monospace"
        >
          {clamped}
        </text>
        <text x="75" y="80" textAnchor="middle" fontSize="10" fill="hsl(220, 10%, 54%)">
          de 1.000 pontos
        </text>
      </svg>
      {classification && (
        <div style={{ marginTop: 4 }}>
          <ClassificationBadge classification={classification} />
        </div>
      )}
    </div>
  );
}

export function ScoreEvolutionChart({
  history,
}: {
  history: Array<{ id?: number; score: number; classification: string; reason: string; recorded_at: string }>;
}) {
  if (!history || history.length === 0) {
    return <div className="empty-state text-sm">Sem histórico de evolução registrado ainda.</div>;
  }

  const width = 520;
  const height = 188;
  const padLeft = 58;
  const padRight = 28;
  const padY = 24;
  const plotW = width - padLeft - padRight;
  const plotH = height - padY * 2;

  const points = history.map((h, idx) => {
    const x = history.length === 1 ? padLeft + plotW / 2 : padLeft + (idx / (history.length - 1)) * plotW;
    const y = padY + plotH - (Math.max(0, Math.min(1000, h.score)) / 1000) * plotH;
    return { ...h, x, y };
  });

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padY + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padY + plotH).toFixed(1)} Z`
      : "";

  return (
    <div style={{ width: "100%", overflowX: "auto" }}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: "100%", height: "auto", minWidth: 320 }}>
        {[0, 250, 500, 750, 1000].map((tick) => {
          const y = padY + plotH - (tick / 1000) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padLeft - 14}
                y1={y}
                x2={width - padRight + 8}
                y2={y}
                stroke="hsl(220, 14%, 91%)"
                strokeDasharray="3 3"
              />
              <text x={padLeft - 20} y={y + 3} textAnchor="end" fontSize="9.5" fill="hsl(220, 10%, 54%)">
                {tick}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="rgba(19, 78, 58, 0.08)" />}
        {points.length > 1 && (
          <path d={linePath} fill="none" stroke="hsl(160, 61%, 22%)" strokeWidth="2.5" strokeLinecap="round" />
        )}

        {points.map((p, idx) => (
          <g key={p.id || idx}>
            <circle cx={p.x} cy={p.y} r="4.5" fill="#fff" stroke={getScoreColor(p.score)} strokeWidth="2.5">
              <title>{`${formatDateBR(p.recorded_at)} — ${p.score} pts (${p.classification}): ${p.reason}`}</title>
            </circle>
            <text x={p.x} y={p.y - 9} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="hsl(222, 32%, 18%)">
              {p.score}
            </text>
            <text x={p.x} y={height - 4} textAnchor="middle" fontSize="9" fill="hsl(220, 10%, 54%)">
              {formatDateBR(p.recorded_at).slice(0, 5)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
