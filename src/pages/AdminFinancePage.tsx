import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  Download,
  Landmark,
  Lock,
  Percent,
  RefreshCw,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { apiFetch, formatBRL, formatDateBR } from "../lib/api";
import { useAdmin } from "./AdminLayout";

interface DreResponse {
  kpis: {
    capitalOnStreet: number;
    capitalRecoveredTotal: number;
    interestProfitTotal: number;
    interestProfitMonth: number;
    totalReceivedMonth: number;
    interestReceivable: number;
    nplOver30Amount: number;
    nplRatePct: number;
    roiPct: number;
    forecast30d: number;
    forecast60d: number;
    forecast90d: number;
    activeContracts: number;
    defaultedContracts: number;
    paidOffContracts: number;
  };
  monthly: Array<{
    month_key: string;
    capital_returned: number;
    net_interest_profit: number;
    gross_received: number;
    paid_installments: number;
  }>;
  ledger: Array<{
    id: number;
    payment_date: string;
    receipt_code: string;
    client_name: string;
    client_cpf: string;
    contract_code: string;
    installment_number: number;
    principal_part: number;
    interest_part: number;
    amount_paid: number;
    payment_method: string;
    recorded_by_name?: string;
    commission_amount?: number;
  }>;
}

export default function AdminFinancePage() {
  const { adminRole, showToast } = useAdmin();
  const [data, setData] = useState<DreResponse | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadDre() {
    setLoading(true);
    try {
      const res = await apiFetch<DreResponse>("/api/admin/finance/dre");
      setData(res);
    } catch (err: any) {
      showToast(err.message || "Erro ao carregar DRE Financeiro.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (adminRole === "owner") {
      loadDre();
    } else {
      setLoading(false);
    }
  }, [adminRole]);

  if (adminRole !== "owner") {
    return (
      <div className="card stack-md" style={{ maxWidth: 580, margin: "40px auto", textAlign: "center" }}>
        <div className="kpi-icon red" style={{ margin: "0 auto" }}>
          <Lock size={22} />
        </div>
        <h2 className="card-title">Acesso Exclusivo do Gestor (Dono)</h2>
        <p className="text-secondary" style={{ margin: 0 }}>
          Por segurança e blindagem da carteira, o Painel de Lucro Real (DRE) e o extrato de juros
          são visíveis somente para o proprietário da empresa.
        </p>
      </div>
    );
  }

  function handleExportCsv() {
    if (!data?.ledger?.length) {
      showToast("Sem movimentações para exportar.");
      return;
    }
    const headers = [
      "Data",
      "Recibo",
      "Cliente",
      "CPF",
      "Contrato",
      "Parcela",
      "Capital Devolvido (R$)",
      "Lucro Juros (R$)",
      "Total Pago (R$)",
      "Forma",
      "Registrado Por",
      "Comissao (R$)",
    ];
    const rows = data.ledger.map((r) => [
      r.payment_date,
      r.receipt_code,
      `"${String(r.client_name || "").replaceAll('"', '""')}"`,
      r.client_cpf,
      r.contract_code,
      r.installment_number,
      Number(r.principal_part || 0).toFixed(2),
      Number(r.interest_part || 0).toFixed(2),
      Number(r.amount_paid || 0).toFixed(2),
      r.payment_method,
      `"${String(r.recorded_by_name || "Gestor").replaceAll('"', '""')}"`,
      Number(r.commission_amount || 0).toFixed(2),
    ]);

    const csv = "\uFEFF" + [headers.join(";"), ...rows.map((r) => r.join(";"))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dre-lucro-real-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Relatório Excel/CSV baixado com sucesso!");
  }

  const k = data?.kpis;
  const monthly = data?.monthly || [];
  const maxGross = Math.max(1, ...monthly.map((m) => Number(m.gross_received || 0)));

  return (
    <div className="stack-lg">
      <div className="flex-between flex-wrap">
        <div>
          <h1 className="page-title flex-row">
            <Landmark size={24} style={{ color: "var(--brand-primary)" }} />
            Lucro Real &amp; DRE da Carteira
          </h1>
          <p className="page-subtitle">
            Separação exata entre <strong>capital devolvido</strong> e{" "}
            <strong>lucro líquido em juros</strong>, previsão de caixa 30/60/90 dias e inadimplência
            real (NPL).
          </p>
        </div>

        <div className="flex-row flex-wrap">
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadDre}>
            <RefreshCw size={14} /> Atualizar DRE
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleExportCsv}>
            <Download size={14} /> Exportar Excel / CSV
          </button>
        </div>
      </div>

      {loading || !k ? (
        <div className="card empty-state">Calculando rentabilidade e fluxo de caixa...</div>
      ) : (
        <>
          {/* Executive KPIs */}
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="flex-between">
                <span className="kpi-label">Capital na Rua (Principal)</span>
                <div className="kpi-icon purple">
                  <Wallet size={18} />
                </div>
              </div>
              <div className="kpi-value mono">{formatBRL(k.capitalOnStreet)}</div>
              <div className="kpi-sub">
                {k.activeContracts} ativo(s) • {k.paidOffContracts} quitado(s) •{" "}
                {k.defaultedContracts} inadimplente(s)
              </div>
            </div>

            <div className="kpi-card">
              <div className="flex-between">
                <span className="kpi-label">Lucro Líquido em Juros</span>
                <div className="kpi-icon mint">
                  <TrendingUp size={18} />
                </div>
              </div>
              <div className="kpi-value mono" style={{ color: "var(--brand-mint)" }}>
                {formatBRL(k.interestProfitTotal)}
              </div>
              <div className="kpi-sub">
                Este mês: <strong>{formatBRL(k.interestProfitMonth)}</strong> (juros reais)
              </div>
            </div>

            <div className="kpi-card">
              <div className="flex-between">
                <span className="kpi-label">ROI Real da Carteira</span>
                <div className="kpi-icon mint">
                  <Percent size={18} />
                </div>
              </div>
              <div className="kpi-value mono">{k.roiPct.toFixed(1)}%</div>
              <div className="kpi-sub">
                Juros a receber nos contratos abertos:{" "}
                <strong>{formatBRL(k.interestReceivable)}</strong>
              </div>
            </div>

            <div className="kpi-card">
              <div className="flex-between">
                <span className="kpi-label">Inadimplência Real (&gt; 30d)</span>
                <div className="kpi-icon red">
                  <AlertTriangle size={18} />
                </div>
              </div>
              <div
                className="kpi-value mono"
                style={{
                  color: k.nplRatePct > 10 ? "var(--danger-text)" : "var(--ink-primary)",
                }}
              >
                {k.nplRatePct.toFixed(1)}%
              </div>
              <div className="kpi-sub">
                Volume vencido &gt; 30 dias: <strong>{formatBRL(k.nplOver30Amount)}</strong>
              </div>
            </div>
          </div>

          {/* 30 / 60 / 90 Cashflow Forecast */}
          <div className="card stack-md">
            <div className="flex-between flex-wrap">
              <div>
                <h2 className="card-title flex-row">
                  <CalendarClock size={18} style={{ color: "var(--brand-primary)" }} />
                  Previsão de Caixa — Próximos 30 / 60 / 90 Dias
                </h2>
                <p className="text-xs text-muted" style={{ margin: "4px 0 0" }}>
                  Parcelas em aberto com vencimento futuro (capital + juros contratados).
                </p>
              </div>
              <span className="badge badge-info">
                Total previsto 90d: {formatBRL(k.forecast30d + k.forecast60d + k.forecast90d)}
              </span>
            </div>

            <div className="grid-3">
              <div
                style={{
                  background: "var(--brand-soft)",
                  border: "1px solid var(--brand-soft-border)",
                  borderRadius: 16,
                  padding: 20,
                }}
              >
                <div className="text-xs fw-700" style={{ color: "var(--brand-primary)" }}>
                  PRÓXIMOS 30 DIAS
                </div>
                <div className="mono fw-700" style={{ fontSize: 26, marginTop: 6 }}>
                  {formatBRL(k.forecast30d)}
                </div>
                <div className="text-xs text-muted" style={{ marginTop: 4 }}>
                  Entradas previstas entre hoje e +30 dias
                </div>
              </div>

              <div
                style={{
                  background: "var(--bg-canvas)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: 16,
                  padding: 20,
                }}
              >
                <div className="text-xs fw-700 text-secondary">DE 31 A 60 DIAS</div>
                <div className="mono fw-700" style={{ fontSize: 26, marginTop: 6 }}>
                  {formatBRL(k.forecast60d)}
                </div>
                <div className="text-xs text-muted" style={{ marginTop: 4 }}>
                  Segunda janela de recebíveis
                </div>
              </div>

              <div
                style={{
                  background: "var(--bg-canvas)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: 16,
                  padding: 20,
                }}
              >
                <div className="text-xs fw-700 text-secondary">DE 61 A 90 DIAS</div>
                <div className="mono fw-700" style={{ fontSize: 26, marginTop: 6 }}>
                  {formatBRL(k.forecast90d)}
                </div>
                <div className="text-xs text-muted" style={{ marginTop: 4 }}>
                  Terceira janela de recebíveis
                </div>
              </div>
            </div>
          </div>

          {/* Monthly Capital vs Interest Profit Chart */}
          <div className="card stack-md">
            <div className="flex-between flex-wrap">
              <div>
                <h2 className="card-title flex-row">
                  <ArrowUpRight size={18} style={{ color: "var(--brand-mint)" }} />
                  Evolução Mensal: Capital Recuperado × Lucro em Juros
                </h2>
                <p className="text-xs text-muted" style={{ margin: "3px 0 0" }}>
                  Diferença visual clara entre o capital que voltou para o caixa e o lucro real.
                </p>
              </div>
              <div className="flex-row text-xs">
                <span className="flex-row" style={{ gap: 6 }}>
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 3,
                      background: "var(--brand-primary)",
                      display: "inline-block",
                    }}
                  />
                  Capital Devolvido
                </span>
                <span className="flex-row" style={{ gap: 6 }}>
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 3,
                      background: "var(--brand-mint)",
                      display: "inline-block",
                    }}
                  />
                  Lucro em Juros
                </span>
              </div>
            </div>

            {monthly.length === 0 ? (
              <div className="empty-state">
                Ainda não há parcelas pagas nos últimos 6 meses para plotar o histórico.
              </div>
            ) : (
              <div className="stack-sm">
                {monthly.map((m) => {
                  const cap = Number(m.capital_returned || 0);
                  const prof = Number(m.net_interest_profit || 0);
                  const gross = Number(m.gross_received || 0);
                  const capPct = Math.round((cap / maxGross) * 100);
                  const profPct = Math.round((prof / maxGross) * 100);
                  return (
                    <div
                      key={m.month_key}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "82px 1fr 190px",
                        alignItems: "center",
                        gap: 12,
                      }}
                    >
                      <span className="mono fw-700 text-sm">{m.month_key}</span>
                      <div
                        style={{
                          height: 24,
                          background: "var(--bg-subtle)",
                          borderRadius: 999,
                          overflow: "hidden",
                          display: "flex",
                        }}
                      >
                        <div
                          style={{
                            width: `${capPct}%`,
                            background: "var(--brand-primary)",
                            transition: "width 0.3s ease",
                          }}
                          title={`Capital: ${formatBRL(cap)}`}
                        />
                        <div
                          style={{
                            width: `${profPct}%`,
                            background: "var(--brand-mint)",
                            transition: "width 0.3s ease",
                          }}
                          title={`Lucro Juros: ${formatBRL(prof)}`}
                        />
                      </div>
                      <div className="mono text-xs" style={{ textAlign: "right" }}>
                        <strong>{formatBRL(gross)}</strong>{" "}
                        <span style={{ color: "var(--brand-mint)" }}>
                          (+{formatBRL(prof)})
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Detailed Financial Ledger */}
          <div className="card stack-md">
            <div className="flex-between flex-wrap">
              <h2 className="card-title">Extrato de Recebimentos (Capital × Juros × Comissão)</h2>
              <span className="text-xs text-muted">{data.ledger.length} lançamento(s)</span>
            </div>

            {data.ledger.length === 0 ? (
              <div className="empty-state">Nenhum pagamento registrado até o momento.</div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Cliente / Contrato</th>
                      <th>Capital</th>
                      <th>Lucro Juros</th>
                      <th>Total Recebido</th>
                      <th>Operador / Comissão</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.ledger.map((r) => (
                      <tr key={r.id}>
                        <td className="mono nowrap text-xs">{formatDateBR(r.payment_date)}</td>
                        <td>
                          <div className="fw-600">{r.client_name}</div>
                          <div className="text-xs text-muted mono">
                            {r.contract_code} • Parcela {r.installment_number} • {r.payment_method}
                          </div>
                        </td>
                        <td className="mono nowrap">{formatBRL(r.principal_part)}</td>
                        <td
                          className="mono fw-700 nowrap"
                          style={{ color: "var(--brand-mint)" }}
                        >
                          + {formatBRL(r.interest_part)}
                        </td>
                        <td className="mono fw-700 nowrap">{formatBRL(r.amount_paid)}</td>
                        <td className="text-xs nowrap">
                          <div>{r.recorded_by_name || "Gestor (Dono)"}</div>
                          {Number(r.commission_amount || 0) > 0 && (
                            <div className="mono" style={{ color: "var(--brand-primary)" }}>
                              Comissão: {formatBRL(r.commission_amount)}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
