import React, { useMemo, useState } from "react";
import { Calculator, Check } from "lucide-react";
import { formatBRL } from "../lib/api";

interface LoanSimulatorProps {
  defaultRateMonthly?: number;
  initialAmount?: number;
  initialMonths?: number;
  initialModality?: "amortizacao" | "juros_mensais";
  onApply?: (values: {
    amount: number;
    months: number;
    modality: "amortizacao" | "juros_mensais";
    estimatedInstallment: number;
  }) => void;
}

export default function LoanSimulator({
  defaultRateMonthly = 5.5,
  initialAmount = 5000,
  initialMonths = 6,
  initialModality = "amortizacao",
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

  function handleApply() {
    onApply?.({
      amount,
      months,
      modality,
      estimatedInstallment: calc.monthlyPayment,
    });
    setApplied(true);
    setTimeout(() => setApplied(false), 2500);
  }

  return (
    <div className="card stack-md" style={{ marginBottom: 20 }}>
      <div className="flex-between flex-wrap">
        <div className="flex-row">
          <Calculator size={18} style={{ color: "var(--brand-primary)" }} />
          <div>
            <div className="fw-700" style={{ fontSize: 15 }}>
              Simulador Rápido de Empréstimo
            </div>
            <div className="text-xs text-muted">
              Simule o valor e o prazo estimados antes de preencher sua ficha (taxa de referência:{" "}
              {defaultRateMonthly.toFixed(1)}% a.m.).
            </div>
          </div>
        </div>
        <div className="flex-row">
          <button
            type="button"
            className={`btn btn-sm ${modality === "amortizacao" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setModality("amortizacao")}
          >
            Parcelas Fixas
          </button>
          <button
            type="button"
            className={`btn btn-sm ${modality === "juros_mensais" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setModality("juros_mensais")}
          >
            Só Juros + Capital no Final
          </button>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: "center" }}>
        <div className="stack-md">
          <div>
            <div className="flex-between text-sm" style={{ marginBottom: 6 }}>
              <span className="text-secondary fw-600">Quanto você precisa?</span>
              <span className="mono fw-700" style={{ fontSize: 17, color: "var(--brand-primary)" }}>
                {formatBRL(amount)}
              </span>
            </div>
            <input
              type="range"
              min={500}
              max={50000}
              step={250}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              style={{ width: "100%", accentColor: "var(--brand-primary)" }}
            />
            <div className="flex-between text-xs text-muted mono">
              <span>R$ 500</span>
              <span>R$ 50.000</span>
            </div>
          </div>

          <div>
            <div className="flex-between text-sm" style={{ marginBottom: 6 }}>
              <span className="text-secondary fw-600">Em quantos meses pretende quitar?</span>
              <span className="mono fw-700" style={{ fontSize: 17 }}>
                {months} {months === 1 ? "mês" : "meses"}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={24}
              step={1}
              value={months}
              onChange={(e) => setMonths(Number(e.target.value))}
              style={{ width: "100%", accentColor: "var(--brand-primary)" }}
            />
            <div className="flex-between text-xs text-muted mono">
              <span>1 mês</span>
              <span>24 meses</span>
            </div>
          </div>
        </div>

        <div
          style={{
            background: "var(--bg-subtle)",
            borderRadius: 12,
            padding: 16,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div>
            <div className="text-xs text-muted">
              {modality === "juros_mensais"
                ? "JUROS MENSAIS ESTIMADOS"
                : "PARCELA MENSAL ESTIMADA"}
            </div>
            <div className="mono fw-700" style={{ fontSize: 24, color: "var(--brand-primary)" }}>
              {formatBRL(calc.monthlyPayment)}
              <span className="text-xs text-muted" style={{ fontWeight: 500 }}>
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
          </div>

          <div className="flex-between text-xs" style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 8 }}>
            <span className="text-muted">Total estimado com juros:</span>
            <strong className="mono">{formatBRL(calc.totalPayable)}</strong>
          </div>

          {onApply && (
            <button type="button" className="btn btn-primary btn-sm" onClick={handleApply}>
              {applied ? (
                <>
                  <Check size={14} /> Valores aplicados na Etapa 5!
                </>
              ) : (
                "Aplicar esta simulação na minha ficha"
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
