import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Gift,
  Handshake,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { apiFetch, formatBRL, formatDateTimeBR, maskCpf, maskPhone } from "../lib/api";
import { useAdmin } from "./AdminLayout";

interface EnterpriseRules {
  referralEnabled: boolean;
  referralMinScore: number;
  referralBonusAmount: number;
  referralLimitBoost: number;
  renegotiationEnabled: boolean;
  renegotiationMinDaysOverdue: number;
  renegotiationMaxLateDiscountPct: number;
  renegotiationMaxInstallments: number;
  renegotiationMinDownPaymentPct: number;
  antifraudAutoBlockBlacklist: boolean;
}

export default function AdminGrowthSafetyPage() {
  const { adminRole, showToast } = useAdmin();
  const isOwner = adminRole === "owner";

  const [tab, setTab] = useState<"indique" | "acordos" | "antifraude" | "equipe">("indique");
  const [loading, setLoading] = useState(true);

  const [rules, setRules] = useState<EnterpriseRules>({
    referralEnabled: true,
    referralMinScore: 650,
    referralBonusAmount: 100,
    referralLimitBoost: 500,
    renegotiationEnabled: true,
    renegotiationMinDaysOverdue: 5,
    renegotiationMaxLateDiscountPct: 50,
    renegotiationMaxInstallments: 6,
    renegotiationMinDownPaymentPct: 25,
    antifraudAutoBlockBlacklist: true,
  });

  const [referrals, setReferrals] = useState<any[]>([]);
  const [ambassadors, setAmbassadors] = useState<any[]>([]);
  const [agreements, setAgreements] = useState<any[]>([]);
  const [blacklist, setBlacklist] = useState<any[]>([]);
  const [flaggedPre, setFlaggedPre] = useState<any[]>([]);
  const [teamUsers, setTeamUsers] = useState<any[]>([]);

  // Forms
  const [blForm, setBlForm] = useState({
    fullName: "",
    cpf: "",
    phone: "",
    reason: "",
    severity: "bloqueio",
  });
  const [userForm, setUserForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "operator",
    commissionPct: "3.5",
  });
  const [savingRules, setSavingRules] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const promises: Promise<any>[] = [
        apiFetch<{ rules: EnterpriseRules; referrals: any[]; ambassadors: any[] }>(
          "/api/admin/referrals"
        ),
        apiFetch<{ agreements: any[] }>("/api/admin/renegotiations"),
        apiFetch<{ blacklist: any[]; flaggedPreAnalyses: any[] }>(
          "/api/admin/antifraud/overview"
        ),
      ];
      if (isOwner) {
        promises.push(apiFetch<{ users: any[] }>("/api/admin/team"));
      }
      const [refRes, renRes, afRes, teamRes] = await Promise.all(promises);
      if (refRes.rules) setRules(refRes.rules);
      setReferrals(refRes.referrals || []);
      setAmbassadors(refRes.ambassadors || []);
      setAgreements(renRes.agreements || []);
      setBlacklist(afRes.blacklist || []);
      setFlaggedPre(afRes.flaggedPreAnalyses || []);
      if (teamRes?.users) setTeamUsers(teamRes.users);
    } catch (err: any) {
      showToast(err.message || "Erro ao carregar Central Enterprise. Aplique a 8ª migração.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [isOwner]);

  async function handleSaveRules(e: React.FormEvent) {
    e.preventDefault();
    setSavingRules(true);
    try {
      const res = await apiFetch<{ rules: EnterpriseRules }>("/api/admin/enterprise-rules", {
        method: "PUT",
        body: JSON.stringify(rules),
      });
      if (res.rules) setRules(res.rules);
      showToast("Regras salvas com sucesso!");
    } catch (err: any) {
      showToast(err.message || "Erro ao salvar regras.");
    } finally {
      setSavingRules(false);
    }
  }

  async function handlePayReferralBonus(id: number) {
    try {
      await apiFetch(`/api/admin/referrals/${id}/pay-bonus`, { method: "POST" });
      showToast("Bônus de indicação marcado como pago/aplicado!");
      await loadAll();
    } catch (err: any) {
      showToast(err.message || "Erro ao baixar bônus.");
    }
  }

  async function handleConfirmAgreement(id: number) {
    if (!window.confirm("Confirmar o recebimento do PIX e efetivar este acordo agora?")) return;
    try {
      await apiFetch(`/api/admin/renegotiations/${id}/confirm`, { method: "POST" });
      showToast("Acordo confirmado, pagamento registrado e score recalculado!");
      await loadAll();
    } catch (err: any) {
      showToast(err.message || "Erro ao confirmar acordo.");
    }
  }

  async function handleCancelAgreement(id: number) {
    try {
      await apiFetch(`/api/admin/renegotiations/${id}/cancel`, { method: "POST" });
      showToast("Proposta de acordo cancelada.");
      await loadAll();
    } catch (err: any) {
      showToast(err.message || "Erro ao cancelar.");
    }
  }

  async function handleAddBlacklist(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/admin/antifraud/blacklist", {
        method: "POST",
        body: JSON.stringify(blForm),
      });
      setBlForm({ fullName: "", cpf: "", phone: "", reason: "", severity: "bloqueio" });
      showToast("Registro adicionado à Lista Restritiva Interna!");
      await loadAll();
    } catch (err: any) {
      showToast(err.message || "Erro ao adicionar na lista restritiva.");
    }
  }

  async function handleRemoveBlacklist(id: number) {
    try {
      await apiFetch(`/api/admin/antifraud/blacklist/${id}`, { method: "DELETE" });
      showToast("Registro removido da lista restritiva.");
      await loadAll();
    } catch (err: any) {
      showToast(err.message || "Erro ao remover registro.");
    }
  }

  async function handleCreateOperator(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/admin/team", {
        method: "POST",
        body: JSON.stringify({
          name: userForm.name,
          email: userForm.email,
          password: userForm.password,
          role: userForm.role,
          commissionPct: Number(userForm.commissionPct || 0),
        }),
      });
      setUserForm({ name: "", email: "", password: "", role: "operator", commissionPct: "3.5" });
      showToast("Membro da equipe cadastrado com sucesso!");
      await loadAll();
    } catch (err: any) {
      showToast(err.message || "Erro ao criar membro da equipe.");
    }
  }

  async function handleToggleOperator(user: any) {
    try {
      await apiFetch(`/api/admin/team/${user.id}`, {
        method: "PUT",
        body: JSON.stringify({ active: !user.active }),
      });
      showToast(`Usuário ${!user.active ? "ativado" : "desativado"}!`);
      await loadAll();
    } catch (err: any) {
      showToast(err.message || "Erro ao atualizar usuário.");
    }
  }

  async function handleDeleteOperator(id: number) {
    if (!window.confirm("Remover este operador permanentemente?")) return;
    try {
      await apiFetch(`/api/admin/team/${id}`, { method: "DELETE" });
      showToast("Operador removido.");
      await loadAll();
    } catch (err: any) {
      showToast(err.message || "Erro ao remover.");
    }
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <div className="stack-lg">
      <div className="flex-between flex-wrap">
        <div>
          <h1 className="page-title flex-row">
            <ShieldAlert size={24} style={{ color: "var(--brand-primary)" }} />
            Crescimento, Acordos, Antifraude &amp; Equipe
          </h1>
          <p className="page-subtitle">
            Programa viral <strong>Indique e Ganhe</strong>,{" "}
            <strong>Acordos Self-Service PIX</strong>,{" "}
            <strong>Radar Antifraude Interno</strong> e{" "}
            <strong>Gestão de Equipe com Comissões</strong>.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadAll}>
          <RefreshCw size={14} /> Atualizar
        </button>
      </div>

      {/* Tabs */}
      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${tab === "indique" ? "active" : ""}`}
          onClick={() => setTab("indique")}
        >
          <Gift size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
          1. Indique e Ganhe ({referrals.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "acordos" ? "active" : ""}`}
          onClick={() => setTab("acordos")}
        >
          <Handshake size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
          2. Acordos Self-Service ({agreements.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "antifraude" ? "active" : ""}`}
          onClick={() => setTab("antifraude")}
        >
          <ShieldAlert size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
          3. Radar Antifraude ({blacklist.length + flaggedPre.length})
        </button>
        {isOwner && (
          <button
            type="button"
            className={`tab-btn ${tab === "equipe" ? "active" : ""}`}
            onClick={() => setTab("equipe")}
          >
            <Users size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
            4. Equipe &amp; Comissões ({teamUsers.length})
          </button>
        )}
      </div>

      {loading ? (
        <div className="card empty-state">Carregando dados da suíte Enterprise...</div>
      ) : (
        <>
          {/* TAB 1: VIRAL REFERRALS */}
          {tab === "indique" && (
            <div className="stack-lg">
              {isOwner && (
                <form className="card stack-md" onSubmit={handleSaveRules}>
                  <div className="flex-between flex-wrap">
                    <div>
                      <h2 className="card-title">Regras do Programa "Indique e Ganhe"</h2>
                      <div className="text-xs text-muted">
                        Somente bons pagadores acima do Score mínimo ganham o botão de indicação no
                        Portal do Cliente.
                      </div>
                    </div>
                    <label className="flex-row text-sm fw-600">
                      <input
                        type="checkbox"
                        checked={rules.referralEnabled}
                        onChange={(e) =>
                          setRules({ ...rules, referralEnabled: e.target.checked })
                        }
                      />
                      Programa Ativo
                    </label>
                  </div>

                  <div className="form-grid-3">
                    <div className="form-field">
                      <label className="form-label">Score Mínimo p/ Indicar</label>
                      <input
                        type="number"
                        className="form-input mono"
                        value={rules.referralMinScore}
                        onChange={(e) =>
                          setRules({ ...rules, referralMinScore: Number(e.target.value) })
                        }
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">Bônus por Indicação Aprovada (R$)</label>
                      <input
                        type="number"
                        className="form-input mono"
                        value={rules.referralBonusAmount}
                        onChange={(e) =>
                          setRules({ ...rules, referralBonusAmount: Number(e.target.value) })
                        }
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">Aumento de Limite Automático (R$)</label>
                      <input
                        type="number"
                        className="form-input mono"
                        value={rules.referralLimitBoost}
                        onChange={(e) =>
                          setRules({ ...rules, referralLimitBoost: Number(e.target.value) })
                        }
                      />
                    </div>
                  </div>
                  <div>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={savingRules}>
                      <Save size={14} /> Salvar Regras de Indicação
                    </button>
                  </div>
                </form>
              )}

              <div className="grid-2" style={{ alignItems: "start" }}>
                <div className="card stack-md">
                  <h3 className="card-title">Embaixadores Elegíveis (Links Ativos)</h3>
                  {ambassadors.length === 0 ? (
                    <div className="empty-state">Nenhum cliente elegível ainda.</div>
                  ) : (
                    <div className="stack-sm">
                      {ambassadors.map((a) => {
                        const url = a.referral_code
                          ? `${origin}/pre-analise?ref=${a.referral_code}`
                          : "";
                        return (
                          <div key={a.id} className="file-chip">
                            <div>
                              <div className="fw-700">{a.full_name}</div>
                              <div className="text-xs text-muted">
                                Score {a.score_auto} • Código{" "}
                                <code className="mono">{a.referral_code || "Gerado no portal"}</code>{" "}
                                • {a.converted_referrals}/{a.total_referrals} convertidas • Saldo:{" "}
                                <strong>{formatBRL(a.referral_bonus_balance)}</strong>
                              </div>
                            </div>
                            {url && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => {
                                  navigator.clipboard?.writeText(url);
                                  showToast("Link de indicação copiado!");
                                }}
                              >
                                <Copy size={13} /> Link
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="card stack-md">
                  <h3 className="card-title">Indicações Recebidas</h3>
                  {referrals.length === 0 ? (
                    <div className="empty-state">
                      Nenhuma indicação recebida ainda. Compartilhe um link `?ref=CARLOS885` para
                      testar!
                    </div>
                  ) : (
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Indicado</th>
                            <th>Indicado Por</th>
                            <th>Bônus</th>
                            <th>Status</th>
                            <th></th>
                          </tr>
                        </thead>
                        <tbody>
                          {referrals.map((r) => (
                            <tr key={r.id}>
                              <td>
                                <div className="fw-600">{r.referred_name}</div>
                                <div className="text-xs text-muted mono">{r.referred_cpf}</div>
                              </td>
                              <td className="text-sm">{r.referrer_name}</td>
                              <td className="mono fw-700">{formatBRL(r.bonus_amount)}</td>
                              <td>
                                <span
                                  className={`badge ${
                                    r.status === "bonus_pago"
                                      ? "badge-success"
                                      : r.status === "convertido"
                                      ? "badge-info"
                                      : "badge-warning"
                                  }`}
                                >
                                  {r.status}
                                </span>
                              </td>
                              <td>
                                {r.status === "convertido" && (
                                  <button
                                    type="button"
                                    className="btn btn-mint btn-sm"
                                    onClick={() => handlePayReferralBonus(r.id)}
                                  >
                                    <CheckCircle2 size={13} /> Pagar Bônus
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SELF-SERVICE RENEGOTIATIONS */}
          {tab === "acordos" && (
            <div className="stack-lg">
              {isOwner && (
                <form className="card stack-md" onSubmit={handleSaveRules}>
                  <div className="flex-between flex-wrap">
                    <div>
                      <h2 className="card-title">Regras de Acordo Self-Service no Portal</h2>
                      <div className="text-xs text-muted">
                        Quando um cliente atrasa, o portal oferece quitação no PIX com desconto nos
                        encargos ou parcelamento com entrada — sem constrangimento.
                      </div>
                    </div>
                    <label className="flex-row text-sm fw-600">
                      <input
                        type="checkbox"
                        checked={rules.renegotiationEnabled}
                        onChange={(e) =>
                          setRules({ ...rules, renegotiationEnabled: e.target.checked })
                        }
                      />
                      Self-Service Ativo
                    </label>
                  </div>

                  <div className="form-grid">
                    <div className="form-field">
                      <label className="form-label">Liberar a partir de quantos dias de atraso?</label>
                      <input
                        type="number"
                        className="form-input mono"
                        value={rules.renegotiationMinDaysOverdue}
                        onChange={(e) =>
                          setRules({
                            ...rules,
                            renegotiationMinDaysOverdue: Number(e.target.value),
                          })
                        }
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">Desconto máximo na Multa/Mora à vista (%)</label>
                      <input
                        type="number"
                        className="form-input mono"
                        value={rules.renegotiationMaxLateDiscountPct}
                        onChange={(e) =>
                          setRules({
                            ...rules,
                            renegotiationMaxLateDiscountPct: Number(e.target.value),
                          })
                        }
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">Entrada mínima no Parcelado (%)</label>
                      <input
                        type="number"
                        className="form-input mono"
                        value={rules.renegotiationMinDownPaymentPct}
                        onChange={(e) =>
                          setRules({
                            ...rules,
                            renegotiationMinDownPaymentPct: Number(e.target.value),
                          })
                        }
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">Máximo de parcelas no acordo</label>
                      <input
                        type="number"
                        className="form-input mono"
                        value={rules.renegotiationMaxInstallments}
                        onChange={(e) =>
                          setRules({
                            ...rules,
                            renegotiationMaxInstallments: Number(e.target.value),
                          })
                        }
                      />
                    </div>
                  </div>
                  <div>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={savingRules}>
                      <Save size={14} /> Salvar Regras de Acordo
                    </button>
                  </div>
                </form>
              )}

              <div className="card stack-md">
                <h3 className="card-title">Acordos Solicitados pelos Clientes</h3>
                {agreements.length === 0 ? (
                  <div className="empty-state">
                    Nenhum acordo solicitado ainda. Acesse o portal do cliente demo inadimplente
                    (Bruno: `/cliente/cli-bruno-ferreira-9d1e`, CPF `333.444.555-66`, PIN `159357`)
                    para testar!
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Data</th>
                          <th>Cliente / Contrato</th>
                          <th>Modalidade</th>
                          <th>Valor Acordado</th>
                          <th>Entrada PIX</th>
                          <th>Status</th>
                          <th>Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {agreements.map((a) => (
                          <tr key={a.id}>
                            <td className="mono text-xs nowrap">{formatDateTimeBR(a.created_at)}</td>
                            <td>
                              <div className="fw-700">{a.client_name}</div>
                              <div className="text-xs text-muted mono">
                                {a.contract_code} • {a.client_phone}
                              </div>
                            </td>
                            <td className="text-sm">
                              {a.option_type === "avista_pix"
                                ? `À vista PIX (${a.discount_pct}% desc. encargos)`
                                : `Entrada + ${a.installments_count}x`}
                            </td>
                            <td className="mono fw-700">{formatBRL(a.agreed_total)}</td>
                            <td className="mono fw-700" style={{ color: "var(--brand-mint)" }}>
                              {formatBRL(a.down_payment_amount)}
                            </td>
                            <td>
                              <span
                                className={`badge ${
                                  a.status === "confirmado"
                                    ? "badge-success"
                                    : a.status === "cancelado"
                                    ? "badge-neutral"
                                    : "badge-warning"
                                }`}
                              >
                                {a.status}
                              </span>
                            </td>
                            <td className="nowrap">
                              {a.status === "pendente" && (
                                <div className="flex-row">
                                  <button
                                    type="button"
                                    className="btn btn-mint btn-sm"
                                    onClick={() => handleConfirmAgreement(a.id)}
                                  >
                                    <CheckCircle2 size={13} /> Confirmar PIX
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => handleCancelAgreement(a.id)}
                                  >
                                    <XCircle size={13} />
                                  </button>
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
            </div>
          )}

          {/* TAB 3: INTERNAL ANTIFRAUD RADAR & BLACKLIST */}
          {tab === "antifraude" && (
            <div className="grid-2" style={{ alignItems: "start" }}>
              <div className="stack-md">
                <form className="card stack-md" onSubmit={handleAddBlacklist}>
                  <div>
                    <h2 className="card-title">Adicionar à Lista Restritiva Interna</h2>
                    <div className="text-xs text-muted">
                      CPFs ou telefones marcados como <strong>Bloqueio</strong> são barrados
                      automaticamente no formulário de pré-análise.
                    </div>
                  </div>
                  <div className="form-grid">
                    <div className="form-field">
                      <label className="form-label">Nome (opcional)</label>
                      <input
                        className="form-input"
                        value={blForm.fullName}
                        onChange={(e) => setBlForm({ ...blForm, fullName: e.target.value })}
                        placeholder="Nome do suspeito/inadimplente"
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">CPF</label>
                      <input
                        className="form-input mono"
                        value={blForm.cpf}
                        onChange={(e) => setBlForm({ ...blForm, cpf: maskCpf(e.target.value) })}
                        placeholder="000.000.000-00"
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">Telefone / WhatsApp</label>
                      <input
                        className="form-input mono"
                        value={blForm.phone}
                        onChange={(e) =>
                          setBlForm({ ...blForm, phone: maskPhone(e.target.value) })
                        }
                        placeholder="(11) 99999-9999"
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">Ação Automática</label>
                      <select
                        className="form-select"
                        value={blForm.severity}
                        onChange={(e) => setBlForm({ ...blForm, severity: e.target.value })}
                      >
                        <option value="bloqueio">Bloqueio Automático no Envio</option>
                        <option value="alerta">Apenas Alerta Vermelho no Relatório</option>
                      </select>
                    </div>
                    <div className="form-field full">
                      <label className="form-label">Motivo da Restrição *</label>
                      <input
                        className="form-input"
                        value={blForm.reason}
                        onChange={(e) => setBlForm({ ...blForm, reason: e.target.value })}
                        placeholder="Ex: Comprovante adulterado / tentativa de fraude / calote anterior"
                        required
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-danger btn-sm">
                    <Plus size={14} /> Incluir na Lista Restritiva
                  </button>
                </form>

                <div className="card stack-sm">
                  <h3 className="card-title">Registros na Lista Restritiva ({blacklist.length})</h3>
                  {blacklist.length === 0 ? (
                    <div className="empty-state text-sm">Lista restritiva vazia.</div>
                  ) : (
                    blacklist.map((b) => (
                      <div key={b.id} className="file-chip">
                        <div>
                          <div className="flex-row">
                            <span
                              className={`badge ${
                                b.severity === "bloqueio" ? "badge-danger" : "badge-warning"
                              }`}
                            >
                              {b.severity === "bloqueio" ? "Bloqueio" : "Alerta"}
                            </span>
                            <strong>{b.full_name || b.cpf || b.phone}</strong>
                          </div>
                          <div className="text-xs text-muted mono" style={{ marginTop: 3 }}>
                            {[b.cpf, b.phone].filter(Boolean).join(" • ")} — {b.reason}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleRemoveBlacklist(b.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="card stack-md">
                <div>
                  <h3 className="card-title flex-row">
                    <AlertTriangle size={16} style={{ color: "var(--warning-text)" }} />
                    Fichas com Alertas de Vínculo Cruzado ({flaggedPre.length})
                  </h3>
                  <div className="text-xs text-muted" style={{ marginTop: 3 }}>
                    Detecta automaticamente telefone, endereço ou placa repetidos em CPFs distintos.
                  </div>
                </div>
                {flaggedPre.length === 0 ? (
                  <div className="empty-state">
                    Nenhum vínculo suspeito detectado nas fichas recentes.
                  </div>
                ) : (
                  <div className="stack-sm">
                    {flaggedPre.map((pa) => (
                      <div
                        key={pa.id}
                        style={{
                          padding: 14,
                          borderRadius: 12,
                          background: "var(--danger-bg)",
                          border: "1px solid rgba(244,63,94,0.28)",
                        }}
                      >
                        <div className="flex-between">
                          <strong>
                            {pa.protocol_code} — {pa.full_name}
                          </strong>
                          <span className="badge badge-danger">
                            {(pa.fraud_alerts_json || []).length} alerta(s)
                          </span>
                        </div>
                        <div className="stack-sm" style={{ marginTop: 8 }}>
                          {(pa.fraud_alerts_json || []).map((al: any, idx: number) => (
                            <div key={idx} className="text-xs">
                              <strong>• {al.title}:</strong> {al.detail}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: TEAM RBAC & COMMISSIONS (OWNER ONLY) */}
          {tab === "equipe" && isOwner && (
            <div className="grid-2" style={{ alignItems: "start" }}>
              <form className="card stack-md" onSubmit={handleCreateOperator}>
                <div>
                  <h2 className="card-title flex-row">
                    <UserPlus size={18} style={{ color: "var(--brand-primary)" }} />
                    Cadastrar Operador / Cobrador (Blindado)
                  </h2>
                  <p className="text-xs text-muted" style={{ margin: "4px 0 0" }}>
                    <strong>Blindagem de Carteira:</strong> Operadores operam Pré-Análises,
                    Cobranças e CRM, mas <strong>NÃO</strong> veem o DRE/Lucro Real,{" "}
                    <strong>NÃO</strong> alteram Configurações e <strong>NÃO</strong> conseguem
                    baixar o Backup da base!
                  </p>
                </div>

                <div className="form-grid">
                  <div className="form-field full">
                    <label className="form-label">Nome Completo *</label>
                    <input
                      className="form-input"
                      value={userForm.name}
                      onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                      placeholder="Ex: Juliana Mendes"
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">E-mail de Login *</label>
                    <input
                      type="email"
                      className="form-input"
                      value={userForm.email}
                      onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                      placeholder="juliana@empresa.com.br"
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Senha Inicial *</label>
                    <input
                      type="password"
                      className="form-input"
                      value={userForm.password}
                      onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                      placeholder="Mínimo 4 caracteres"
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Perfil de Acesso</label>
                    <select
                      className="form-select"
                      value={userForm.role}
                      onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                    >
                      <option value="operator">Operador / Cobrador (Blindado)</option>
                      <option value="owner">Sócio / Gestor (Acesso Total)</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">Comissão sobre Baixas (%)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="30"
                      className="form-input mono"
                      value={userForm.commissionPct}
                      onChange={(e) =>
                        setUserForm({ ...userForm, commissionPct: e.target.value })
                      }
                    />
                  </div>
                </div>

                <button type="submit" className="btn btn-primary">
                  <UserPlus size={15} /> Cadastrar Membro da Equipe
                </button>
              </form>

              <div className="card stack-md">
                <h3 className="card-title flex-row">
                  <UserCheck size={17} style={{ color: "var(--brand-mint)" }} />
                  Equipe Cadastrada &amp; Comissões Acumuladas
                </h3>

                {teamUsers.length === 0 ? (
                  <div className="empty-state">Nenhum operador cadastrado ainda.</div>
                ) : (
                  <div className="stack-sm">
                    {teamUsers.map((u) => (
                      <div key={u.id} className="file-chip" style={{ alignItems: "flex-start" }}>
                        <div>
                          <div className="flex-row flex-wrap">
                            <strong>{u.name}</strong>
                            <span
                              className={`badge ${
                                u.role === "owner" ? "badge-info" : "badge-neutral"
                              }`}
                            >
                              {u.role === "owner" ? "Dono" : "Operador Blindado"}
                            </span>
                            <span
                              className={`badge ${u.active ? "badge-success" : "badge-danger"}`}
                            >
                              {u.active ? "Ativo" : "Inativo"}
                            </span>
                          </div>
                          <div className="text-xs text-muted mono" style={{ marginTop: 4 }}>
                            {u.email} • Comissão: {Number(u.commission_pct || 0).toFixed(1)}%
                          </div>
                          <div className="text-xs" style={{ marginTop: 4 }}>
                            Baixas registradas: <strong>{u.payments_recorded}</strong> • Recuperado:{" "}
                            <strong className="mono">{formatBRL(u.total_recovered)}</strong> •
                            Comissão a pagar:{" "}
                            <strong className="mono" style={{ color: "var(--brand-mint)" }}>
                              {formatBRL(u.total_commission)}
                            </strong>
                          </div>
                        </div>
                        <div className="flex-row">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleToggleOperator(u)}
                          >
                            {u.active ? "Pausar" : "Ativar"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleDeleteOperator(u.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
