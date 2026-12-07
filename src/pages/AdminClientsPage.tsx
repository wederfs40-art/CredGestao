import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Copy, ExternalLink, MessageCircle, Plus, Search } from "lucide-react";
import {
  apiFetch,
  buildWhatsAppUrl,
  formatBRL,
  maskCpf,
  maskPhone,
} from "../lib/api";
import { ClassificationBadge } from "../components/ScoreVisuals";
import { useAdmin } from "./AdminLayout";

export default function AdminClientsPage() {
  const { showToast } = useAdmin();
  const navigate = useNavigate();

  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filterClass, setFilterClass] = useState("todos");

  const [showNewModal, setShowNewModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newForm, setNewForm] = useState({
    fullName: "",
    cpf: "",
    phone: "",
    address: "",
    companyName: "",
    profession: "",
    employmentType: "CLT",
    employmentMonths: "12",
    monthlyIncome: "",
    otherIncome: "0",
    monthlyExpenses: "",
    existingDebtPayments: "0",
    collateralSummary: "",
  });

  async function loadClients() {
    setLoading(true);
    try {
      const res = await apiFetch("/api/admin/clients");
      setClients(res.clients || []);
    } catch (err: any) {
      showToast(err.message || "Erro ao carregar clientes.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadClients();
  }, []);

  async function handleCreateClient(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await apiFetch("/api/admin/clients", {
        method: "POST",
        body: JSON.stringify(newForm),
      });
      showToast(`Cliente cadastrado! PIN de acesso: ${res.client.access_pin}`);
      setShowNewModal(false);
      navigate(`/admin/clientes/${res.client.id}`);
    } catch (err: any) {
      showToast(err.message || "Erro ao cadastrar cliente.");
    } finally {
      setCreating(false);
    }
  }

  const filtered = clients.filter((c) => {
    const q = query.trim().toLowerCase();
    const matchesQ =
      !q ||
      String(c.full_name).toLowerCase().includes(q) ||
      String(c.cpf).toLowerCase().includes(q) ||
      String(c.phone).toLowerCase().includes(q);
    const matchesClass =
      filterClass === "todos" ||
      String(c.effective_classification || "").toLowerCase() === filterClass.toLowerCase();
    return matchesQ && matchesClass;
  });

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Clientes, Contratos e Score de Crédito</h1>
          <p className="page-subtitle">
            Consulte pontuação (0 a 1.000), limites sugerido/utilizado/disponível e envie o link
            exclusivo da área do cliente.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowNewModal(true)}>
          <Plus size={15} /> Novo Cliente
        </button>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="flex-between flex-wrap">
          <div style={{ position: "relative", flex: "1 1 280px", maxWidth: 420 }}>
            <Search
              size={15}
              style={{ position: "absolute", left: 12, top: 12, color: "var(--ink-muted)" }}
            />
            <input
              className="form-input"
              style={{ paddingLeft: 34 }}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nome, CPF ou telefone..."
            />
          </div>
          <div className="flex-row flex-wrap">
            {["todos", "Excelente", "Bom", "Regular", "Ruim", "Alto risco"].map((cls) => (
              <button
                key={cls}
                className={`btn btn-sm ${filterClass === cls ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setFilterClass(cls)}
              >
                {cls === "todos" ? "Todas" : cls}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Clients Table */}
      <div className="card">
        {loading ? (
          <div className="empty-state">Carregando clientes...</div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">Nenhum cliente encontrado com os filtros atuais.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Score / Classificação</th>
                  <th>Limite de Crédito</th>
                  <th>Contratos</th>
                  <th>Área Exclusiva</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => {
                  const pctUsed =
                    c.effective_credit_limit > 0
                      ? Math.min(100, Math.round((c.used_limit / c.effective_credit_limit) * 100))
                      : 0;
                  return (
                    <tr key={c.id}>
                      <td>
                        <Link to={`/admin/clientes/${c.id}`} className="fw-700">
                          {c.full_name}
                        </Link>
                        <div className="text-xs text-muted mono nowrap">
                          {c.cpf} • {c.phone}
                        </div>
                      </td>
                      <td>
                        <div className="flex-row">
                          <span className="mono fw-700" style={{ fontSize: 15 }}>
                            {c.score_auto}
                          </span>
                          <ClassificationBadge classification={c.effective_classification} />
                        </div>
                        {c.manual_classification && (
                          <div className="text-xs text-muted" style={{ marginTop: 2 }}>
                            Ajuste manual (auto: {c.classification_auto})
                          </div>
                        )}
                      </td>
                      <td style={{ minWidth: 190 }}>
                        <div className="flex-between text-xs">
                          <span>Disp: <strong className="mono">{formatBRL(c.available_limit)}</strong></span>
                          <span className="text-muted mono">Lim: {formatBRL(c.effective_credit_limit)}</span>
                        </div>
                        <div className="progress-track" style={{ marginTop: 5 }}>
                          <div
                            className="progress-fill"
                            style={{
                              width: `${pctUsed}%`,
                              background: pctUsed > 85 ? "var(--danger-text)" : "var(--brand-primary)",
                            }}
                          />
                        </div>
                        <div className="text-xs text-muted" style={{ marginTop: 3 }}>
                          Utilizado: <span className="mono">{formatBRL(c.used_limit)}</span>
                        </div>
                      </td>
                      <td>
                        <div className="text-sm fw-600">{c.active_contracts_count} ativo(s)</div>
                        <div className="text-xs text-muted">
                          {c.closed_contracts_count} quitado(s)
                          {c.overdue_count > 0 && (
                            <span style={{ color: "var(--danger-text)", fontWeight: 700 }}>
                              {" "}
                              • {c.overdue_count} atrasada(s)
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="flex-row">
                          <button
                            className="btn btn-secondary btn-sm"
                            title="Copiar Link + PIN"
                            onClick={() => {
                              navigator.clipboard.writeText(
                                `Link da sua Área do Cliente: ${c.portal_url}\nCPF: ${c.cpf}\nCódigo PIN: ${c.access_pin}`
                              );
                              showToast(`Link e PIN (${c.access_pin}) copiados!`);
                            }}
                          >
                            <Copy size={13} /> Link/PIN
                          </button>
                          <a
                            href={buildWhatsAppUrl(
                              c.phone,
                              `Olá ${c.full_name}! Acesse sua Área Exclusiva para acompanhar contratos, parcelas e recibos:\n${c.portal_url}\n\nPara entrar, informe seu CPF e o código PIN: ${c.access_pin}`
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-whatsapp btn-sm"
                            title="Enviar acesso no WhatsApp"
                          >
                            <MessageCircle size={13} />
                          </a>
                          <a
                            href={`/cliente/${c.access_token}`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-ghost btn-sm"
                            title="Abrir Área do Cliente"
                          >
                            <ExternalLink size={13} />
                          </a>
                        </div>
                      </td>
                      <td>
                        <Link to={`/admin/clientes/${c.id}`} className="btn btn-primary btn-sm">
                          Abrir Ficha
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Client Modal */}
      {showNewModal && (
        <div className="modal-backdrop" onClick={() => setShowNewModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="card-title">Cadastrar Novo Cliente</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowNewModal(false)}>
                Fechar
              </button>
            </div>
            <form className="stack-md" onSubmit={handleCreateClient}>
              <div className="form-grid">
                <div className="form-field full">
                  <label className="form-label">Nome completo *</label>
                  <input
                    className="form-input"
                    value={newForm.fullName}
                    onChange={(e) => setNewForm({ ...newForm, fullName: e.target.value })}
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">CPF *</label>
                  <input
                    className="form-input mono"
                    value={newForm.cpf}
                    onChange={(e) => setNewForm({ ...newForm, cpf: maskCpf(e.target.value) })}
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Telefone / WhatsApp *</label>
                  <input
                    className="form-input mono"
                    value={newForm.phone}
                    onChange={(e) => setNewForm({ ...newForm, phone: maskPhone(e.target.value) })}
                    required
                  />
                </div>
                <div className="form-field full">
                  <label className="form-label">Endereço</label>
                  <input
                    className="form-input"
                    value={newForm.address}
                    onChange={(e) => setNewForm({ ...newForm, address: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Renda Mensal (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="form-input mono"
                    value={newForm.monthlyIncome}
                    onChange={(e) => setNewForm({ ...newForm, monthlyIncome: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Despesas Mensais (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="form-input mono"
                    value={newForm.monthlyExpenses}
                    onChange={(e) => setNewForm({ ...newForm, monthlyExpenses: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Profissão / Empresa</label>
                  <input
                    className="form-input"
                    value={newForm.profession}
                    onChange={(e) => setNewForm({ ...newForm, profession: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Garantia / Bens</label>
                  <input
                    className="form-input"
                    value={newForm.collateralSummary}
                    onChange={(e) => setNewForm({ ...newForm, collateralSummary: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowNewModal(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={creating}>
                  {creating ? "Salvando..." : "Cadastrar e Gerar Link Exclusivo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
