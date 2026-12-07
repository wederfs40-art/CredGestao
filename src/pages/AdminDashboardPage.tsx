import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { apiFetch, buildWhatsAppUrl, formatBRL, formatDateBR } from "../lib/api";
import { InstallmentStatusBadge, VerdictBadge } from "../components/ScoreVisuals";
import { useAdmin } from "./AdminLayout";

export default function AdminDashboardPage() {
  const { showToast } = useAdmin();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [payingInst, setPayingInst] = useState<any>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("PIX");
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [savingPay, setSavingPay] = useState(false);

  async function loadDashboard() {
    setLoading(true);
    try {
      const res = await apiFetch("/api/admin/dashboard");
      setData(res);
    } catch (err: any) {
      showToast(err.message || "Erro ao carregar painel.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  async function handleQuickPay(e: React.FormEvent) {
    e.preventDefault();
    if (!payingInst) return;
    setSavingPay(true);
    try {
      await apiFetch("/api/admin/payments", {
        method: "POST",
        body: JSON.stringify({
          installmentId: payingInst.id,
          amount: Number(payAmount),
          paymentDate: payDate,
          paymentMethod: payMethod,
          notes: "Pagamento registrado via Visão Geral",
        }),
      });
      showToast("Pagamento registrado! Área do cliente atualizada e cobranças interrompidas.");
      setPayingInst(null);
      await loadDashboard();
    } catch (err: any) {
      showToast(err.message || "Erro ao registrar pagamento.");
    } finally {
      setSavingPay(false);
    }
  }

  function copyLink(url: string) {
    navigator.clipboard.writeText(url);
    showToast("Link copiado para a área de transferência!");
  }

  if (loading || !data) {
    return <div className="card empty-state">Carregando indicadores da carteira...</div>;
  }

  const { kpis, upcomingInstallments, recentPreAnalyses, publicPreAnalysisUrl } = data;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Visão Geral da Carteira</h1>
          <p className="page-subtitle">
            Acompanhe sua carteira ativa, vencimentos, pré-análises e saúde de crédito em tempo real.
          </p>
        </div>
        <button className="btn btn-secondary" onClick={loadDashboard}>
          <RefreshCw size={15} /> Atualizar Dados
        </button>
      </div>

      {/* KPIs */}
      <div className="kpi-grid" style={{ marginBottom: 0 }}>
        <div className="kpi-card">
          <div className="kpi-top">
            <div className="kpi-label">Saldo a Receber</div>
            <div className="kpi-icon purple">
              <Wallet size={18} />
            </div>
          </div>
          <div className="kpi-value mono">{formatBRL(kpis.totalReceivable)}</div>
          <div className="kpi-meta">
            {kpis.activeContracts} contrato(s) ativo(s) • {kpis.closedContracts} quitado(s)
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top">
            <div className="kpi-label">Recebido no Mês</div>
            <div className="kpi-icon mint">
              <TrendingUp size={18} />
            </div>
          </div>
          <div className="kpi-value mono" style={{ color: "var(--success-text)" }}>
            {formatBRL(kpis.receivedThisMonth)}
          </div>
          <div className="kpi-meta">{kpis.paymentsThisMonth} pagamento(s) confirmado(s)</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top">
            <div className="kpi-label">Em Atraso</div>
            <div className={`kpi-icon ${kpis.totalOverdue > 0 ? "danger" : "neutral"}`}>
              <AlertTriangle size={18} />
            </div>
          </div>
          <div
            className="kpi-value mono"
            style={{ color: kpis.totalOverdue > 0 ? "var(--danger-text)" : "var(--ink-primary)" }}
          >
            {formatBRL(kpis.totalOverdue)}
          </div>
          <div className="kpi-meta">
            {kpis.overdueInstallmentsCount} parcela(s) atrasada(s) • {kpis.dueNext7DaysCount} vencem
            em 7d
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top">
            <div className="kpi-label">Pré-Análises & Score</div>
            <div className="kpi-icon purple">
              <Sparkles size={18} />
            </div>
          </div>
          <div className="kpi-value mono">
            {kpis.pendingPreAnalyses} nova(s)
          </div>
          <div className="kpi-meta">
            {kpis.totalClients} clientes • Score médio: <strong>{kpis.avgScore}/1.000</strong>
          </div>
        </div>
      </div>

      {/* Quick Share Public Pre-Analysis Link */}
      <div className="card">
        <div className="flex-between flex-wrap">
          <div>
            <div className="fw-700" style={{ fontSize: 15 }}>
              Link Público de Pré-Análise para Novos Interessados
            </div>
            <div className="text-sm text-secondary" style={{ marginTop: 2 }}>
              Envie este link para qualquer interessado preencher a ficha completa e receber o
              relatório automático aqui no painel.
            </div>
          </div>
          <div className="flex-row flex-wrap">
            <div className="link-box">{publicPreAnalysisUrl}</div>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => copyLink(publicPreAnalysisUrl)}
            >
              <Copy size={14} /> Copiar
            </button>
            <a
              href={buildWhatsAppUrl(
                "",
                `Olá! Para fazermos sua pré-análise de empréstimo pessoal, por favor preencha sua ficha segura neste link: ${publicPreAnalysisUrl}`
              )}
              target="_blank"
              rel="noreferrer"
              className="btn btn-whatsapp btn-sm"
            >
              <MessageCircle size={14} /> Enviar no WhatsApp
            </a>
            <a
              href="/pre-analise"
              target="_blank"
              rel="noreferrer"
              className="btn btn-ghost btn-sm"
            >
              <ExternalLink size={14} /> Abrir
            </a>
          </div>
        </div>
      </div>

      <div className="grid-2-wide">
        {/* Upcoming & Overdue Installments */}
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Vencimentos e Atrasos Prioritários</h2>
            <Link to="/admin/cobrancas" className="text-xs fw-600" style={{ color: "var(--brand-primary)" }}>
              Ir para Cobranças →
            </Link>
          </div>
          {upcomingInstallments.length === 0 ? (
            <div className="empty-state text-sm">Nenhuma parcela pendente no momento.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Cliente / Contrato</th>
                    <th>Vencimento</th>
                    <th>Valor</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {upcomingInstallments.map((inst: any) => {
                    const remaining = Math.max(0, Number(inst.total_amount) - Number(inst.paid_amount));
                    return (
                      <tr key={inst.id}>
                        <td>
                          <Link to={`/admin/clientes/${inst.client_id}`} className="fw-600">
                            {inst.client_name}
                          </Link>
                          <div className="text-xs text-muted mono">
                            {inst.contract_code} • P{inst.installment_number}
                          </div>
                        </td>
                        <td className="mono">{formatDateBR(inst.due_date)}</td>
                        <td className="mono fw-600">{formatBRL(remaining)}</td>
                        <td>
                          <InstallmentStatusBadge
                            status={inst.status}
                            daysOverdue={inst.days_overdue}
                          />
                        </td>
                        <td>
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setPayingInst(inst);
                              setPayAmount(String(remaining.toFixed(2)));
                            }}
                          >
                            <CheckCircle2 size={13} /> Baixar
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Pre-Analyses */}
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Últimas Pré-Análises Recebidas</h2>
            <Link
              to="/admin/pre-analises"
              className="text-xs fw-600"
              style={{ color: "var(--brand-primary)" }}
            >
              Ver Todas →
            </Link>
          </div>
          {recentPreAnalyses.length === 0 ? (
            <div className="empty-state text-sm">
              Nenhuma ficha enviada ainda. Compartilhe o link acima!
            </div>
          ) : (
            <div className="stack-sm">
              {recentPreAnalyses.map((p: any) => (
                <Link
                  key={p.id}
                  to="/admin/pre-analises"
                  className="file-chip"
                  style={{ padding: "12px 14px" }}
                >
                  <div>
                    <div className="fw-600">{p.full_name}</div>
                    <div className="text-xs text-muted">
                      Solicitado: <strong className="mono">{formatBRL(p.requested_amount)}</strong>{" "}
                      • Sugerido: <strong className="mono">{formatBRL(p.suggested_limit)}</strong>
                    </div>
                  </div>
                  <div className="flex-row">
                    <span className="mono fw-700">{p.preliminary_score}</span>
                    <VerdictBadge verdict={p.verdict} />
                    <ArrowRight size={14} className="text-muted" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick Payment Modal */}
      {payingInst && (
        <div className="modal-backdrop" onClick={() => setPayingInst(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="card-title">Registrar Pagamento de Parcela</h3>
                <div className="text-xs text-muted">
                  {payingInst.client_name} • {payingInst.contract_code} • Parcela{" "}
                  {payingInst.installment_number}
                </div>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setPayingInst(null)}>
                Fechar
              </button>
            </div>
            <form className="stack-md" onSubmit={handleQuickPay}>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">Valor Recebido (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="form-input mono"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Data do Pagamento</label>
                  <input
                    type="date"
                    className="form-input"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field full">
                  <label className="form-label">Forma de Pagamento</label>
                  <select
                    className="form-select"
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                  >
                    <option value="PIX">PIX</option>
                    <option value="Transferência Bancária">Transferência Bancária</option>
                    <option value="Dinheiro">Dinheiro</option>
                    <option value="Cartão">Cartão</option>
                  </select>
                </div>
              </div>
              <div className="alert alert-success text-xs">
                Ao confirmar, o saldo do cliente é atualizado automaticamente na Área Exclusiva, o
                score de crédito é recalculado e cobranças desta parcela são interrompidas.
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setPayingInst(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingPay}>
                  {savingPay ? "Registrando..." : "Confirmar Pagamento"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
