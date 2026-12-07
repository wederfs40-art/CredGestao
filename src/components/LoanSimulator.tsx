import React, { useMemo, useState } from "react";
import { ArrowRight, Calculator, Check } from "lucide-react";
import { formatBRL } from "../lib/api";

interface LoanSimulatorProps {
  defaultRateMonthly?: number;
  initialAmount?: number;
  initialMonths?: number;
  initialModality?: "amortizacao" | "juros_mensais";
  ctaLabel?: string;
  appliedLabel?: string;
  variant?: "inline" | "hero";
  onApply?: (values: {
    amount: number;
    months: number;
    modality: "amortizacao" | "juros_mensais";
    estimatedInstallment: number;
  }) => void;
}

const QUICK_AMOUNTS = [2000, 5000, 10000, 20000];

export default function LoanSimulator({
  defaultRateMonthly = 5.5,
  initialAmount = 5000,
  initialMonths = 6,
  initialModality = "amortizacao",
  ctaLabel = "Aplicar esta simulação na minha ficha",
  appliedLabel = "Valores aplicados na Etapa 5!",
  variant = "inline",
  onApply,
}: LoanSimulatorProps) {
  const [amount, setAmount] = useState(initialAmount);
  const [months, setMonths] = useState(initialMonths);
  const [modality, setModality] = useState<"amortizacao" | "juros_mensais">(initialModality);
  const [applied, setApplied] = useState(false);

  const calc = useMemo(() => {
    const r = defaultRateMonthly / 100;
    if (modality === "juros_mensais") {
      const monthlyInterest = Math.round(amount * r * 100) / 100;
      const lastInstallment = Math.round((amount + monthlyInterest) * 100) / 100;
      const totalInterest = Math.round(monthlyInterest * months * 100) / 100;
      const totalPayable = Math.round((amount + totalInterest) * 100) / 100;
      return {
        monthlyPayment: monthlyInterest,
        lastInstallment,
        totalInterest,
        totalPayable,
      };
    }

    const factor = (r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
    const monthlyPayment = Math.round(amount * factor * 100) / 100;
    const totalPayable = Math.round(monthlyPayment * months * 100) / 100;
    const totalInterest = Math.max(0, Math.round((totalPayable - amount) * 100) / 100);
    return {
      monthlyPayment,
      lastInstallment: monthlyPayment,
      totalInterest,
      totalPayable,
    };
  }, [amount, months, modality, defaultRateMonthly]);

  const amountPct = ((amount - 500) / (50000 - 500)) * 100;
  const monthsPct = ((months - 1) / (24 - 1)) * 100;

  function handleApply() {
    onApply?.({
      amount,
      months,
      modality,
      estimatedInstallment: calc.monthlyPayment,
    });
    if (variant === "inline") {
      setApplied(true);
      setTimeout(() => setApplied(false), 2600);
    }
  }

  return (
    <div
      className={variant === "hero" ? "nu-sim-card stack-md" : "card stack-md"}
      style={{ marginBottom: variant === "hero" ? 0 : 22 }}
    >
      <div className="flex-between flex-wrap" style={{ gap: 12 }}>
        <div className="flex-row">
          <div className="kpi-icon purple" style={{ width: 36, height: 36 }}>
            <Calculator size={18} />
          </div>
          <div>
            <div className="fw-700" style={{ fontSize: 16, letterSpacing: "-0.02em" }}>
              Simule seu crédito agora
            </div>
            <div className="text-xs text-muted">
              Taxa de referência: {defaultRateMonthly.toFixed(1)}% a.m. • Resultado instantâneo
            </div>
          </div>
        </div>

        <div className="nu-sim-toggle" role="tablist" aria-label="Modalidade do empréstimo">
          <button
            type="button"
            className={`nu-sim-toggle-btn ${modality === "amortizacao" ? "active" : ""}`}
            onClick={() => setModality("amortizacao")}
          >
            Parcelas Fixas
          </button>
          <button
            type="button"
            className={`nu-sim-toggle-btn ${modality === "juros_mensais" ? "active" : ""}`}
            onClick={() => setModality("juros_mensais")}
          >
            Só Juros + Final
          </button>
        </div>
      </div>

      <div
        className={variant === "hero" ? "stack-md" : "grid-2"}
        style={{ alignItems: "center", gap: 22 }}
      >
        <div className="stack-md">
          <div>
            <div className="flex-between" style={{ marginBottom: 4 }}>
              <span className="text-sm text-secondary fw-600">De quanto você precisa?</span>
              <span
                className="mono fw-700"
                style={{ fontSize: 22, color: "var(--brand-primary)", letterSpacing: "-0.03em" }}
              >
                {formatBRL(amount)}
              </span>
            </div>
            <input
              type="range"
              aria-label="Valor desejado"
              className="nu-range"
              min={500}
              max={50000}
              step={250}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              style={{
                background: `linear-gradient(90deg, var(--brand-primary) 0%, var(--brand-primary) ${amountPct}%, var(--border-subtle) ${amountPct}%, var(--border-subtle) 100%)`,
              }}
            />
            <div className="flex-between text-xs text-muted mono">
              <span>R$ 500</span>
              <span>R$ 50.000</span>
            </div>
            <div className="nu-quick-chips">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  className={`nu-chip ${amount === val ? "active" : ""}`}
                  onClick={() => setAmount(val)}
                >
                  R$ {(val / 1000).toFixed(0)} mil
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex-between" style={{ marginBottom: 4 }}>
              <span className="text-sm text-secondary fw-600">Em quantas vezes quer pagar?</span>
              <span className="mono fw-700" style={{ fontSize: 20, letterSpacing: "-0.02em" }}>
                {months} {months === 1 ? "mês" : "meses"}
              </span>
            </div>
            <input
              type="range"
              aria-label="Prazo em meses"
              className="nu-range"
              min={1}
              max={24}
              step={1}
              value={months}
              onChange={(e) => setMonths(Number(e.target.value))}
              style={{
                background: `linear-gradient(90deg, var(--brand-primary) 0%, var(--brand-primary) ${monthsPct}%, var(--border-subtle) ${monthsPct}%, var(--border-subtle) 100%)`,
              }}
            />
            <div className="flex-between text-xs text-muted mono">
              <span>1 mês</span>
              <span>12 meses</span>
              <span>24 meses</span>
            </div>
          </div>
        </div>

        <div className="nu-sim-result">
          <div className="flex-between">
            <span className="text-xs fw-700" style={{ color: "var(--brand-primary)", letterSpacing: "0.05em" }}>
              {modality === "juros_mensais"
                ? "JUROS MENSAIS ESTIMADOS"
                : `${months}× PARCELA ESTIMADA`}
            </span>
            <span className="badge badge-success">Pré-análise grátis</span>
          </div>

          <div
            className="mono fw-700"
            style={{
              fontSize: 30,
              color: "var(--ink-primary)",
              letterSpacing: "-0.035em",
              lineHeight: 1.1,
            }}
          >
            {formatBRL(calc.monthlyPayment)}
            <span className="text-sm text-muted" style={{ fontWeight: 500 }}>
              {" "}
              /mês
            </span>
          </div>

          {modality === "juros_mensais" && (
            <div className="text-xs text-secondary">
              Último mês (capital + juros):{" "}
              <strong className="mono">{formatBRL(calc.lastInstallment)}</strong>
            </div>
          )}

          <div
            className="flex-between text-xs"
            style={{ borderTop: "1px solid rgba(130, 10, 209, 0.14)", paddingTop: 10 }}
          >
            <span className="text-secondary">Total estimado com juros</span>
            <strong className="mono" style={{ color: "var(--ink-primary)" }}>
              {formatBRL(calc.totalPayable)}
            </strong>
          </div>

          {onApply && (
            <button
              type="button"
              className={`btn ${applied ? "btn-mint" : "btn-primary"}`}
              onClick={handleApply}
              style={{ width: "100%", marginTop: 4 }}
            >
              {applied ? (
                <>
                  <Check size={16} /> {appliedLabel}
                </>
              ) : (
                <>
                  {ctaLabel} <ArrowRight size={16} />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
