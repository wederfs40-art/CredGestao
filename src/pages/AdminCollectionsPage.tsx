import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Copy,
  Edit3,
  MessageCircle,
  Play,
  RefreshCw,
  Save,
  Send,
  Settings2,
} from "lucide-react";
import { apiFetch, formatBRL, formatDateBR, formatDateTimeBR } from "../lib/api";
import { useAdmin } from "./AdminLayout";

const TEMPLATE_VARS = [
  "{nome}",
  "{valor}",
  "{vencimento}",
  "{dias_atraso}",
  "{contrato}",
  "{parcela}",
  "{link_cliente}",
  "{pin}",
];

export default function AdminCollectionsPage() {
  const { showToast } = useAdmin();
  const [tab, setTab] = useState<"fila" | "regua" | "historico" | "whatsapp">("fila");

  const [queue, setQueue] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [waSettings, setWaSettings] = useState<any>({
    provider: "wa_link",
    autoEnabled: true,
    enforceBusinessHours: true,
    startHourBrt: 8,
    endHourBrt: 18,
    allowWeekends: false,
    notifyAdminOnNewPreAnalysis: true,
    evolutionUrl: "",
    evolutionInstance: "",
    evolutionApiKey: "",
    zapiInstance: "",
    zapiToken: "",
    zapiClientToken: "",
    metaPhoneNumberId: "",
    metaAccessToken: "",
  });
  const [webhookUrl, setWebhookUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [runningCycle, setRunningCycle] = useState(false);
  const [savingRuleId, setSavingRuleId] = useState<number | null>(null);
  const [savingWa, setSavingWa] = useState(false);

  // Edit log response / payment promise modal
  const [editingLog, setEditingLog] = useState<any>(null);
  const [logForm, setLogForm] = useState({
    clientResponse: "",
    paymentPromiseDate: "",
    paymentPromiseAmount: "",
    paymentPromiseNotes: "",
    pendingStatus: "em_aberto",
  });
  const [savingLog, setSavingLog] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const [qRes, rRes, lRes, sRes] = await Promise.all([
        apiFetch("/api/admin/collections/queue"),
        apiFetch("/api/admin/collections/rules"),
        apiFetch("/api/admin/collections/logs"),
        apiFetch("/api/admin/settings"),
      ]);
      setQueue(qRes.queue || []);
      setRules(rRes.rules || []);
      setLogs(lRes.logs || []);
      if (sRes.whatsapp) {
        setWaSettings((prev: any) => ({ ...prev, ...sRes.whatsapp }));
      }
      if (sRes.webhookUrl) setWebhookUrl(sRes.webhookUrl);
    } catch (err: any) {
      showToast(err.message || "Erro ao carregar cobranças.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleRunAll(force = false) {
    setRunningCycle(true);
    try {
      const res = await apiFetch("/api/admin/collections/run", {
        method: "POST",
        body: JSON.stringify({ force }),
      });
      if (res.skippedBySchedule) {
        showToast(res.scheduleMessage || "Disparo pausado fora da janela comercial permitida.");
      } else {
        showToast(
          res.processed > 0
            ? `Régua executada! ${res.processed} cobrança(s) processada(s) e registradas no histórico.`
            : "Nenhuma nova cobrança pendente para disparar hoje (já enviadas hoje ou sem parcelas elegíveis)."
        );
      }
      await loadAll();
    } catch (err: any) {
      showToast(err.message || "Erro ao executar régua de cobrança.");
    } finally {
      setRunningCycle(false);
    }
  }

  async function handleSendSingle(item: any, openWhatsAppAfter: boolean) {
    try {
      const res = await apiFetch("/api/admin/collections/run", {
        method: "POST",
        body: JSON.stringify({
          installmentId: item.installmentId,
          force: true,
        }),
      });
      if (openWhatsAppAfter && item.waUrl) {
        window.open(item.waUrl, "_blank", "noopener,noreferrer");
      }
      showToast(
        res.provider === "wa_link"
          ? "Cobrança registrada no histórico e aberta no WhatsApp!"
          : "Cobrança enviada via API do WhatsApp e registrada no histórico!"
      );
      await loadAll();
    } catch (err: any) {
      showToast(err.message || "Erro ao enviar cobrança.");
    }
  }

  function updateLocalRule(id: number, field: string, value: any) {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
  }

  async function handleSaveRule(rule: any) {
    setSavingRuleId(rule.id);
    try {
      await apiFetch(`/api/admin/collections/rules/${rule.id}`, {
        method: "PUT",
        body: JSON.stringify({
          name: rule.name,
          tone: rule.tone,
          minDaysOverdue: Number(rule.min_days_overdue),
          maxDaysOverdue:
            rule.max_days_overdue === "" || rule.max_days_overdue === null
              ? null
              : Number(rule.max_days_overdue),
          messageTemplate: rule.message_template,
          active: Boolean(rule.active),
        }),
      });
      showToast(`Etapa "${rule.name}" salva com sucesso!`);
      await loadAll();
    } catch (err: any) {
      showToast(err.message || "Erro ao salvar etapa.");
    } finally {
      setSavingRuleId(null);
    }
  }

  function openLogEdit(log: any) {
    setEditingLog(log);
    setLogForm({
      clientResponse: log.client_response || "",
      paymentPromiseDate: log.payment_promise_date_str || "",
      paymentPromiseAmount:
        log.payment_promise_amount !== null && log.payment_promise_amount !== undefined
          ? String(log.payment_promise_amount)
          : "",
      paymentPromiseNotes: log.payment_promise_notes || "",
      pendingStatus: log.pending_status || "em_aberto",
    });
  }

  async function handleSaveLog(e: React.FormEvent) {
    e.preventDefault();
    if (!editingLog) return;
    setSavingLog(true);
    try {
      await apiFetch(`/api/admin/collections/logs/${editingLog.id}`, {
        method: "PUT",
        body: JSON.stringify(logForm),
      });
      showToast("Histórico de cobrança atualizado!");
      setEditingLog(null);
      await loadAll();
    } catch (err: any) {
      showToast(err.message || "Erro ao atualizar registro.");
    } finally {
      setSavingLog(false);
    }
  }

  async function handleSaveWhatsApp(e: React.FormEvent) {
    e.preventDefault();
    setSavingWa(true);
    try {
      await apiFetch("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({ whatsapp: waSettings }),
      });
      showToast("Configurações de integração do WhatsApp salvas!");
    } catch (err: any) {
      showToast(err.message || "Erro ao salvar configuração do WhatsApp.");
    } finally {
      setSavingWa(false);
    }
  }

  const pendingBadge = (st: string) => {
    if (st === "regularizado") return <span className="badge badge-success">Regularizada (Paga)</span>;
    if (st === "promessa") return <span className="badge badge-info">Promessa de Pagamento</span>;
    if (st === "negociacao") return <span className="badge badge-warning">Em Negociação</span>;
    return <span className="badge badge-danger">Em Aberto</span>;
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Sistema Automático de Cobranças (WhatsApp)</h1>
          <p className="page-subtitle">
            Régua escalonada por dias de atraso, disparo automático diário às 09h e interrupção
            imediata assim que o pagamento é registrado.
          </p>
        </div>
        <div className="flex-row flex-wrap">
          <button className="btn btn-secondary" onClick={loadAll} disabled={loading}>
            <RefreshCw size={14} /> Atualizar
          </button>
          <button
            className="btn btn-primary"
            onClick={() => handleRunAll(false)}
            disabled={runningCycle}
          >
            <Play size={14} /> {runningCycle ? "Executando..." : "Executar Régua Agora"}
          </button>
        </div>
      </div>

      <div className="tabs" style={{ marginBottom: 0 }}>
        <button
          className={`tab-btn ${tab === "fila" ? "active" : ""}`}
          onClick={() => setTab("fila")}
        >
          Fila de Cobrança Hoje ({queue.length})
        </button>
        <button
          className={`tab-btn ${tab === "regua" ? "active" : ""}`}
          onClick={() => setTab("regua")}
        >
          Régua e Textos ({rules.length} etapas)
        </button>
        <button
          className={`tab-btn ${tab === "historico" ? "active" : ""}`}
          onClick={() => setTab("historico")}
        >
          Histórico & Promessas ({logs.length})
        </button>
        <button
          className={`tab-btn ${tab === "whatsapp" ? "active" : ""}`}
          onClick={() => setTab("whatsapp")}
        >
          Integração WhatsApp
        </button>
      </div>

      {/* TAB 1: QUEUE */}
      {tab === "fila" && (
        <div className="stack-md">
          <div className="alert alert-info">
            <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              <strong>Parada automática ativa:</strong> somente parcelas em aberto ou vencidas
              entram nesta fila. Assim que você registra o pagamento no painel, a parcela sai
              imediatamente da régua e o histórico é marcado como <strong>Regularizada</strong>.
            </span>
          </div>

          <div className="card">
            {loading ? (
              <div className="empty-state">Avaliando régua de cobrança...</div>
            ) : queue.length === 0 ? (
              <div className="empty-state">
                Nenhuma parcela enquadrada nas faixas da régua hoje!
              </div>
            ) : (
              <div className="stack-md">
                {queue.map((item) => (
                  <div
                    key={`${item.installmentId}-${item.ruleId}`}
                    className="card"
                    style={{ background: "var(--bg-canvas)", padding: 16 }}
                  >
                    <div className="flex-between flex-wrap" style={{ marginBottom: 10 }}>
                      <div>
                        <div className="flex-row flex-wrap">
                          <Link to={`/admin/clientes/${item.clientId}`} className="fw-700">
                            {item.clientName}
                          </Link>
                          <span
                            className={`badge ${
                              item.daysOverdue > 15
                                ? "badge-danger"
                                : item.daysOverdue > 0
                                ? "badge-warning"
                                : "badge-info"
                            }`}
                          >
                            {item.stageName} • {item.tone}
                          </span>
                          {item.alreadySentToday && (
                            <span className="badge badge-success">Enviada hoje ✓</span>
                          )}
                        </div>
                        <div className="text-xs text-muted mono" style={{ marginTop: 3 }}>
                          {item.contractCode} • Parcela {item.installmentNumber} • Vencimento:{" "}
                          {formatDateBR(item.dueDate)} • Em aberto:{" "}
                          <strong>{formatBRL(item.remainingAmount)}</strong> •{" "}
                          {item.daysOverdue > 0
                            ? `${item.daysOverdue} dia(s) de atraso`
                            : item.daysOverdue === 0
                            ? "Vence hoje"
                            : `Vence em ${Math.abs(item.daysOverdue)} dia(s)`}
                        </div>
                      </div>
                      <div className="flex-row flex-wrap">
                        {waSettings.provider !== "wa_link" && (
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => handleSendSingle(item, false)}
                          >
                            <Send size={13} /> Enviar via API
                          </button>
                        )}
                        <button
                          className="btn btn-whatsapp btn-sm"
                          onClick={() => handleSendSingle(item, true)}
                        >
                          <MessageCircle size={13} /> Enviar no WhatsApp e Registrar
                        </button>
                      </div>
                    </div>
                    <div
                      style={{
                        background: "#fff",
                        border: "1px solid var(--border-subtle)",
                        borderRadius: 8,
                        padding: "10px 12px",
                        fontSize: 13,
                        color: "var(--ink-secondary)",
                        whiteSpace: "pre-wrap",
                      }}
                    >
                      {item.messagePreview}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CUSTOMIZABLE 6-STAGE RULES */}
      {tab === "regua" && (
        <div className="stack-md">
          <div className="card">
            <div className="fw-700 text-sm" style={{ marginBottom: 8 }}>
              Variáveis dinâmicas disponíveis para seus textos:
            </div>
            <div className="flex-row flex-wrap">
              {TEMPLATE_VARS.map((v) => (
                <button
                  key={v}
                  type="button"
                  className="var-chip"
                  onClick={() => {
                    navigator.clipboard.writeText(v);
                    showToast(`Variável ${v} copiada!`);
                  }}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          {rules.map((rule) => (
            <div key={rule.id} className="card stack-md">
              <div className="flex-between flex-wrap">
                <div className="flex-row">
                  <span className="badge badge-info mono">Etapa {rule.sort_order}</span>
                  <strong style={{ fontSize: 15 }}>{rule.name}</strong>
                </div>
                <label className="flex-row text-sm" style={{ cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={Boolean(rule.active)}
                    onChange={(e) => updateLocalRule(rule.id, "active", e.target.checked)}
                  />
                  <span>Etapa ativa</span>
                </label>
              </div>

              <div className="form-grid-3">
                <div className="form-field">
                  <label className="form-label">Nome da Etapa</label>
                  <input
                    className="form-input"
                    value={rule.name}
                    onChange={(e) => updateLocalRule(rule.id, "name", e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Tom da Mensagem</label>
                  <input
                    className="form-input"
                    value={rule.tone}
                    onChange={(e) => updateLocalRule(rule.id, "tone", e.target.value)}
                  />
                </div>
                <div className="form-grid" style={{ gap: 8 }}>
                  <div className="form-field">
                    <label className="form-label">Dia Mín. (atraso)</label>
                    <input
                      type="number"
                      className="form-input mono"
                      value={rule.min_days_overdue}
                      onChange={(e) =>
                        updateLocalRule(rule.id, "min_days_overdue", e.target.value)
                      }
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Dia Máx.</label>
                    <input
                      type="number"
                      className="form-input mono"
                      value={rule.max_days_overdue ?? ""}
                      onChange={(e) =>
                        updateLocalRule(rule.id, "max_days_overdue", e.target.value)
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="form-field">
                <label className="form-label">Texto da Mensagem WhatsApp</label>
                <textarea
                  className="form-textarea"
                  value={rule.message_template}
                  onChange={(e) => updateLocalRule(rule.id, "message_template", e.target.value)}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button
                  className="btn btn-primary btn-sm"
                  disabled={savingRuleId === rule.id}
                  onClick={() => handleSaveRule(rule)}
                >
                  <Save size={14} /> {savingRuleId === rule.id ? "Salvando..." : "Salvar Etapa"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: COLLECTION HISTORY */}
      {tab === "historico" && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Histórico de Cobranças, Respostas e Promessas</h2>
          </div>
          {logs.length === 0 ? (
            <div className="empty-state">Nenhuma cobrança registrada ainda.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Data / Hora</th>
                    <th>Cliente / Contrato</th>
                    <th>Etapa e Mensagem Enviada</th>
                    <th>Resposta do Cliente</th>
                    <th>Promessa de Pagamento</th>
                    <th>Situação</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="mono text-xs" style={{ whiteSpace: "nowrap" }}>
                        {formatDateTimeBR(log.sent_at)}
                        <div className="text-muted">{log.channel}</div>
                      </td>
                      <td>
                        <Link to={`/admin/clientes/${log.client_id}`} className="fw-600">
                          {log.client_name}
                        </Link>
                        <div className="text-xs text-muted mono">
                          {log.contract_code} • P{log.installment_number}
                        </div>
                      </td>
                      <td style={{ maxWidth: 280 }}>
                        <div className="fw-600 text-xs" style={{ marginBottom: 4 }}>
                          {log.stage_name} ({log.tone})
                        </div>
                        <div className="text-xs text-secondary" style={{ lineHeight: 1.4 }}>
                          {log.message_sent}
                        </div>
                      </td>
                      <td style={{ maxWidth: 200 }}>
                        {log.client_response ? (
                          <span className="text-xs">{log.client_response}</span>
                        ) : (
                          <span className="text-xs text-muted">Sem resposta registrada</span>
                        )}
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        {log.payment_promise_date_str ? (
                          <div className="text-xs">
                            <div className="mono fw-600">
                              {formatDateBR(log.payment_promise_date_str)}
                            </div>
                            {log.payment_promise_amount && (
                              <div className="mono">{formatBRL(log.payment_promise_amount)}</div>
                            )}
                            {log.payment_promise_notes && (
                              <div className="text-muted" style={{ whiteSpace: "normal", maxWidth: 160 }}>
                                {log.payment_promise_notes}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </td>
                      <td>{pendingBadge(log.pending_status)}</td>
                      <td>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => openLogEdit(log)}
                        >
                          <Edit3 size={13} /> Atualizar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: WHATSAPP PROVIDER CONFIG */}
      {tab === "whatsapp" && (
        <form className="card stack-md" onSubmit={handleSaveWhatsApp}>
          <div className="flex-row">
            <Settings2 size={18} />
            <div>
              <h2 className="card-title">Configuração de Envio pelo WhatsApp</h2>
              <div className="text-xs text-muted">
                Escolha entre envio imediato por link WhatsApp (wa.me) ou automação total via API.
              </div>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">Provedor de WhatsApp</label>
              <select
                className="form-select"
                value={waSettings.provider}
                onChange={(e) => setWaSettings({ ...waSettings, provider: e.target.value })}
              >
                <option value="wa_link">
                  Link Direto WhatsApp (wa.me) + Modo Demonstração (Sem custo)
                </option>
                <option value="evolution">Evolution API (Disparo 100% automático)</option>
                <option value="zapi">Z-API (Disparo 100% automático)</option>
                <option value="meta">API Oficial Meta / WhatsApp Cloud API</option>
              </select>
            </div>
            <div className="form-field" style={{ justifyContent: "flex-end" }}>
              <label className={`checkbox-card ${waSettings.autoEnabled ? "checked" : ""}`}>
                <input
                  type="checkbox"
                  checked={Boolean(waSettings.autoEnabled)}
                  onChange={(e) =>
                    setWaSettings({ ...waSettings, autoEnabled: e.target.checked })
                  }
                />
                <span className="fw-600">Ativar disparo agendado diário automático (09h BRT)</span>
              </label>
            </div>
          </div>

          {/* CDC Business Hours Window & New Pre-Analysis Manager Alert */}
          <div className="card stack-md" style={{ background: "var(--bg-canvas)", padding: 16 }}>
            <div className="fw-700 text-sm">
              Janela de Horário Permitido (CDC) &amp; Avisos ao Gestor
            </div>
            <div className="form-grid-3">
              <label
                className={`checkbox-card ${waSettings.enforceBusinessHours !== false ? "checked" : ""}`}
              >
                <input
                  type="checkbox"
                  checked={waSettings.enforceBusinessHours !== false}
                  onChange={(e) =>
                    setWaSettings({ ...waSettings, enforceBusinessHours: e.target.checked })
                  }
                />
                <span className="text-xs fw-600">Bloquear disparos fora do horário comercial</span>
              </label>

              <div className="form-field">
                <label className="form-label">Início permitido (hora BRT)</label>
                <input
                  type="number"
                  min={6}
                  max={21}
                  className="form-input mono"
                  value={waSettings.startHourBrt ?? 8}
                  onChange={(e) =>
                    setWaSettings({ ...waSettings, startHourBrt: Number(e.target.value) })
                  }
                />
              </div>

              <div className="form-field">
                <label className="form-label">Fim permitido (hora BRT)</label>
                <input
                  type="number"
                  min={7}
                  max={22}
                  className="form-input mono"
                  value={waSettings.endHourBrt ?? 18}
                  onChange={(e) =>
                    setWaSettings({ ...waSettings, endHourBrt: Number(e.target.value) })
                  }
                />
              </div>
            </div>

            <div className="grid-2">
              <label className={`checkbox-card ${waSettings.allowWeekends ? "checked" : ""}`}>
                <input
                  type="checkbox"
                  checked={Boolean(waSettings.allowWeekends)}
                  onChange={(e) =>
                    setWaSettings({ ...waSettings, allowWeekends: e.target.checked })
                  }
                />
                <span className="text-xs fw-600">Permitir cobranças automáticas aos fins de semana</span>
              </label>

              <label
                className={`checkbox-card ${waSettings.notifyAdminOnNewPreAnalysis !== false ? "checked" : ""}`}
              >
                <input
                  type="checkbox"
                  checked={waSettings.notifyAdminOnNewPreAnalysis !== false}
                  onChange={(e) =>
                    setWaSettings({
                      ...waSettings,
                      notifyAdminOnNewPreAnalysis: e.target.checked,
                    })
                  }
                />
                <span className="text-xs fw-600">
                  Avisar gestor no WhatsApp a cada nova ficha de pré-análise (via API)
                </span>
              </label>
            </div>
          </div>

          {waSettings.provider === "evolution" && (
            <div className="form-grid-3">
              <div className="form-field">
                <label className="form-label">URL Base da Evolution API</label>
                <input
                  className="form-input"
                  value={waSettings.evolutionUrl || ""}
                  onChange={(e) => setWaSettings({ ...waSettings, evolutionUrl: e.target.value })}
                  placeholder="https://api.seudominio.com"
                />
              </div>
              <div className="form-field">
                <label className="form-label">Nome da Instância</label>
                <input
                  className="form-input"
                  value={waSettings.evolutionInstance || ""}
                  onChange={(e) =>
                    setWaSettings({ ...waSettings, evolutionInstance: e.target.value })
                  }
                  placeholder="credgestao"
                />
              </div>
              <div className="form-field">
                <label className="form-label">API Key</label>
                <input
                  type="password"
                  className="form-input"
                  value={waSettings.evolutionApiKey || ""}
                  onChange={(e) =>
                    setWaSettings({ ...waSettings, evolutionApiKey: e.target.value })
                  }
                />
              </div>
            </div>
          )}

          {waSettings.provider === "zapi" && (
            <div className="form-grid-3">
              <div className="form-field">
                <label className="form-label">Instance ID (Z-API)</label>
                <input
                  className="form-input"
                  value={waSettings.zapiInstance || ""}
                  onChange={(e) => setWaSettings({ ...waSettings, zapiInstance: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label className="form-label">Token da Instância</label>
                <input
                  type="password"
                  className="form-input"
                  value={waSettings.zapiToken || ""}
                  onChange={(e) => setWaSettings({ ...waSettings, zapiToken: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label className="form-label">Client-Token (Opcional)</label>
                <input
                  type="password"
                  className="form-input"
                  value={waSettings.zapiClientToken || ""}
                  onChange={(e) =>
                    setWaSettings({ ...waSettings, zapiClientToken: e.target.value })
                  }
                />
              </div>
            </div>
          )}

          {waSettings.provider === "meta" && (
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label">Phone Number ID (Meta)</label>
                <input
                  className="form-input mono"
                  value={waSettings.metaPhoneNumberId || ""}
                  onChange={(e) =>
                    setWaSettings({ ...waSettings, metaPhoneNumberId: e.target.value })
                  }
                />
              </div>
              <div className="form-field">
                <label className="form-label">Access Token Permanente</label>
                <input
                  type="password"
                  className="form-input"
                  value={waSettings.metaAccessToken || ""}
                  onChange={(e) =>
                    setWaSettings({ ...waSettings, metaAccessToken: e.target.value })
                  }
                />
              </div>
            </div>
          )}

          <div className="card" style={{ background: "var(--bg-subtle)" }}>
            <div className="fw-600 text-sm" style={{ marginBottom: 4 }}>
              Webhook para Captura Automática de Respostas do Cliente
            </div>
            <div className="text-xs text-muted" style={{ marginBottom: 8 }}>
              Configure esta URL na sua Evolution API, Z-API ou Meta Cloud API para gravar
              automaticamente as respostas dos clientes no histórico de cobranças:
            </div>
            <div className="flex-row flex-wrap">
              <div className="link-box">{webhookUrl}</div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  navigator.clipboard.writeText(webhookUrl);
                  showToast("URL de Webhook copiada!");
                }}
              >
                <Copy size={13} /> Copiar Webhook
              </button>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="btn btn-primary" disabled={savingWa}>
              <Save size={15} /> {savingWa ? "Salvando..." : "Salvar Integração WhatsApp"}
            </button>
          </div>
        </form>
      )}

      {/* Modal: Update Collection Log Response & Payment Promise */}
      {editingLog && (
        <div className="modal-backdrop" onClick={() => setEditingLog(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="card-title">Registrar Resposta e Promessa de Pagamento</h3>
                <div className="text-xs text-muted">
                  {editingLog.client_name} • {editingLog.contract_code} • {editingLog.stage_name}
                </div>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setEditingLog(null)}>
                Fechar
              </button>
            </div>
            <form className="stack-md" onSubmit={handleSaveLog}>
              <div className="form-field">
                <label className="form-label">Resposta do Cliente</label>
                <textarea
                  className="form-textarea"
                  value={logForm.clientResponse}
                  onChange={(e) => setLogForm({ ...logForm, clientResponse: e.target.value })}
                  placeholder="O que o cliente respondeu no WhatsApp?"
                />
              </div>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">Data da Promessa de Pagamento</label>
                  <input
                    type="date"
                    className="form-input"
                    value={logForm.paymentPromiseDate}
                    onChange={(e) =>
                      setLogForm({ ...logForm, paymentPromiseDate: e.target.value })
                    }
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Valor Prometido (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="form-input mono"
                    value={logForm.paymentPromiseAmount}
                    onChange={(e) =>
                      setLogForm({ ...logForm, paymentPromiseAmount: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="form-field">
                <label className="form-label">Observações da Promessa / Negociação</label>
                <input
                  className="form-input"
                  value={logForm.paymentPromiseNotes}
                  onChange={(e) =>
                    setLogForm({ ...logForm, paymentPromiseNotes: e.target.value })
                  }
                />
              </div>
              <div className="form-field">
                <label className="form-label">Situação Atual da Pendência</label>
                <select
                  className="form-select"
                  value={logForm.pendingStatus}
                  onChange={(e) => setLogForm({ ...logForm, pendingStatus: e.target.value })}
                >
                  <option value="em_aberto">Em Aberto</option>
                  <option value="promessa">Promessa de Pagamento</option>
                  <option value="negociacao">Em Negociação</option>
                  <option value="regularizado">Regularizada</option>
                </select>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingLog(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingLog}>
                  {savingLog ? "Salvando..." : "Salvar Registro"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
