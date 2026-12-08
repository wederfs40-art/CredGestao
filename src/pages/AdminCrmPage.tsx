import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  Flame,
  History,
  Mail,
  MessageCircle,
  RefreshCw,
  Save,
  Send,
  Settings2,
  Sparkles,
  TrendingUp,
  Users,
  Wand2,
  X,
} from "lucide-react";
import { apiFetch, formatBRL, formatDateTimeBR } from "../lib/api";
import { useAdmin } from "./AdminLayout";

interface CrmCampaign {
  id: number;
  trigger_key: string;
  name: string;
  trigger_type: string;
  psychological_trigger: string;
  min_days_inactive: number;
  min_score: number;
  email_subject: string;
  email_headline: string;
  email_body: string;
  email_cta_label: string;
  whatsapp_template: string;
  active: boolean;
  sort_order: number;
}

interface Opportunity {
  id: string;
  targetType: "client" | "pre_analysis";
  targetId: number;
  name: string;
  firstName: string;
  cpf: string;
  phone: string;
  email: string;
  score: number;
  classification: string;
  offerAmount: number;
  daysInactive: number;
  triggerType: string;
  recommendedCampaignKey: string;
  reasonBadge: string;
  reasonDetail: string;
  ctaUrl: string;
  lastDispatchedAt: string | null;
  inCooldown: boolean;
}

interface EmailConfig {
  provider: "preview_only" | "resend" | "brevo" | "webhook";
  fromName: string;
  fromEmail: string;
  replyTo: string;
  resendApiKey: string;
  brevoApiKey: string;
  webhookUrl: string;
  webhookSecret: string;
  cooldownDays: number;
  autoEnabled: boolean;
}

const VARS = [
  "{primeiro_nome}",
  "{nome}",
  "{oferta}",
  "{empresa}",
  "{score}",
  "{classificacao}",
  "{link}",
  "{dias_inativo}",
];

export default function AdminCrmPage() {
  const { showToast } = useAdmin();

  const [tab, setTab] = useState<"radar" | "templates" | "historico" | "email">("radar");
  const [loading, setLoading] = useState(true);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [campaigns, setCampaigns] = useState<CrmCampaign[]>([]);
  const [dispatches, setDispatches] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    totalOpportunities: 0,
    readyToContact: 0,
    totalPotentialOffer: 0,
    dispatches30d: 0,
    email30d: 0,
    whatsapp30d: 0,
  });
  const [emailConfig, setEmailConfig] = useState<EmailConfig>({
    provider: "preview_only",
    fromName: "",
    fromEmail: "",
    replyTo: "",
    resendApiKey: "",
    brevoApiKey: "",
    webhookUrl: "",
    webhookSecret: "",
    cooldownDays: 15,
    autoEnabled: false,
  });

  const [filterType, setFilterType] = useState<string>("all");
  const [sendingBatch, setSendingBatch] = useState(false);

  // Selected campaign in Tab 2
  const [selectedCampId, setSelectedCampId] = useState<number | null>(null);
  const [campForm, setCampForm] = useState<CrmCampaign | null>(null);
  const [livePreviewHtml, setLivePreviewHtml] = useState<string>("");
  const [livePreviewWa, setLivePreviewWa] = useState<string>("");
  const [livePreviewSubject, setLivePreviewSubject] = useState<string>("");
  const [savingCamp, setSavingCamp] = useState(false);
  const [generatingCopy, setGeneratingCopy] = useState(false);

  // Opportunity Preview & Send Modal
  const [activeOpp, setActiveOpp] = useState<Opportunity | null>(null);
  const [modalCampaignKey, setModalCampaignKey] = useState<string>("");
  const [modalOffer, setModalOffer] = useState<string>("");
  const [modalEmail, setModalEmail] = useState<string>("");
  const [modalPreview, setModalPreview] = useState<{
    subject: string;
    whatsappMessage: string;
    emailHtml: string;
  } | null>(null);
  const [loadingModalPreview, setLoadingModalPreview] = useState(false);
  const [dispatchingChannel, setDispatchingChannel] = useState<string | null>(null);
  const [savingEmailCfg, setSavingEmailCfg] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const [oppRes, dispRes] = await Promise.all([
        apiFetch<{
          opportunities: Opportunity[];
          campaigns: CrmCampaign[];
          emailConfig: EmailConfig;
          summary: typeof summary;
        }>("/api/admin/crm/opportunities"),
        apiFetch<{ dispatches: any[] }>("/api/admin/crm/dispatches"),
      ]);
      setOpportunities(oppRes.opportunities || []);
      setCampaigns(oppRes.campaigns || []);
      if (oppRes.summary) setSummary(oppRes.summary);
      if (oppRes.emailConfig) setEmailConfig(oppRes.emailConfig);
      setDispatches(dispRes.dispatches || []);

      if (oppRes.campaigns?.length && !selectedCampId) {
        setSelectedCampId(oppRes.campaigns[0].id);
        setCampForm(oppRes.campaigns[0]);
      }
    } catch (err: any) {
      showToast(err.message || "Erro ao carregar CRM de Reativação. Verifique as migrações.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  // Load live preview when editing a campaign in Tab 2
  useEffect(() => {
    if (tab !== "templates" || !campForm) return;
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<{
          subject: string;
          whatsappMessage: string;
          emailHtml: string;
        }>("/api/admin/crm/preview", {
          method: "POST",
          body: JSON.stringify({
            campaign: campForm,
            recipientName: "Carlos Eduardo Mendes",
            offerAmount: 3500,
            score: 885,
            classification: "Excelente",
            daysInactive: 22,
          }),
        });
        setLivePreviewHtml(res.emailHtml);
        setLivePreviewWa(res.whatsappMessage);
        setLivePreviewSubject(res.subject);
      } catch {
        // ignore transient preview error
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [
    tab,
    campForm?.email_subject,
    campForm?.email_headline,
    campForm?.email_body,
    campForm?.email_cta_label,
    campForm?.whatsapp_template,
    campForm?.trigger_type,
  ]);

  async function refreshModalPreview(opp: Opportunity, triggerKey: string, offerVal: number) {
    setLoadingModalPreview(true);
    try {
      const res = await apiFetch<{
        subject: string;
        whatsappMessage: string;
        emailHtml: string;
      }>("/api/admin/crm/preview", {
        method: "POST",
        body: JSON.stringify({
          triggerKey,
          recipientName: opp.name,
          offerAmount: offerVal,
          score: opp.score,
          classification: opp.classification,
          daysInactive: opp.daysInactive,
          ctaUrl: opp.ctaUrl,
        }),
      });
      setModalPreview(res);
    } catch (err: any) {
      showToast(err.message || "Erro ao gerar prévia.");
    } finally {
      setLoadingModalPreview(false);
    }
  }

  function openOpportunityModal(opp: Opportunity) {
    setActiveOpp(opp);
    setModalCampaignKey(opp.recommendedCampaignKey);
    setModalOffer(String(opp.offerAmount));
    setModalEmail(opp.email || "");
    setModalPreview(null);
    refreshModalPreview(opp, opp.recommendedCampaignKey, opp.offerAmount);
  }

  async function handleSendOpportunity(channel: "whatsapp" | "email" | "both") {
    if (!activeOpp) return;
    if ((channel === "email" || channel === "both") && !modalEmail.includes("@")) {
      showToast("Informe um e-mail válido do destinatário para enviar por e-mail.");
      return;
    }
    setDispatchingChannel(channel);
    try {
      const res = await apiFetch<{
        ok: boolean;
        whatsapp?: { waLink?: string; info?: string; status?: string };
        email?: { info?: string; delivered?: boolean; status?: string };
      }>("/api/admin/crm/send", {
        method: "POST",
        body: JSON.stringify({
          channel,
          targetType: activeOpp.targetType,
          targetId: activeOpp.targetId,
          triggerKey: modalCampaignKey,
          offerAmount: Number(modalOffer) || activeOpp.offerAmount,
          recipientEmail: modalEmail.trim(),
          recipientPhone: activeOpp.phone,
          daysInactive: activeOpp.daysInactive,
        }),
      });

      const msgs: string[] = [];
      if (res.whatsapp) {
        msgs.push(`WhatsApp: ${res.whatsapp.info}`);
        if (res.whatsapp.status === "link_gerado" && res.whatsapp.waLink) {
          window.open(res.whatsapp.waLink, "_blank", "noopener,noreferrer");
        }
      }
      if (res.email) {
        msgs.push(`E-mail: ${res.email.info}`);
      }
      showToast(msgs.join(" • ") || "Oferta registrada com sucesso!");
      await loadAll();
    } catch (err: any) {
      showToast(err.message || "Erro ao enviar oferta.");
    } finally {
      setDispatchingChannel(null);
    }
  }

  async function handleBatchSend(channel: "whatsapp" | "email" | "both") {
    setSendingBatch(true);
    try {
      const res = await apiFetch<{ processed: number; message: string }>(
        "/api/admin/crm/send-batch",
        {
          method: "POST",
          body: JSON.stringify({ channel, ignoreBusinessHours: true }),
        }
      );
      showToast(res.message || `${res.processed} campanha(s) disparada(s)!`);
      await loadAll();
    } catch (err: any) {
      showToast(err.message || "Erro no disparo em lote.");
    } finally {
      setSendingBatch(false);
    }
  }

  async function handleSaveCampaign(e: React.FormEvent) {
    e.preventDefault();
    if (!campForm) return;
    setSavingCamp(true);
    try {
      const res = await apiFetch<{ campaign: CrmCampaign }>(
        `/api/admin/crm/campaigns/${campForm.id}`,
        {
          method: "PUT",
          body: JSON.stringify(campForm),
        }
      );
      setCampaigns((prev) => prev.map((c) => (c.id === campForm.id ? res.campaign : c)));
      setCampForm(res.campaign);
      showToast("Template criativo salvo com sucesso!");
    } catch (err: any) {
      showToast(err.message || "Erro ao salvar template.");
    } finally {
      setSavingCamp(false);
    }
  }

  async function handleGenerateCreativeCopy() {
    if (!campForm) return;
    setGeneratingCopy(true);
    try {
      const res = await apiFetch<{
        generated: {
          source: string;
          angle: string;
          emailSubject: string;
          emailHeadline: string;
          emailBody: string;
          emailCtaLabel: string;
          whatsappTemplate: string;
        };
      }>("/api/admin/crm/generate-copy", {
        method: "POST",
        body: JSON.stringify({
          triggerType: campForm.trigger_type,
          psychologicalTrigger: campForm.psychological_trigger,
        }),
      });
      const g = res.generated;
      setCampForm((prev) =>
        prev
          ? {
              ...prev,
              email_subject: g.emailSubject,
              email_headline: g.emailHeadline,
              email_body: g.emailBody,
              email_cta_label: g.emailCtaLabel,
              whatsapp_template: g.whatsappTemplate,
            }
          : prev
      );
      showToast(
        `Nova variação criativa aplicada (${g.angle} — fonte: ${
          g.source === "library" ? "Biblioteca Fintech" : g.source.toUpperCase()
        })! Salve para fixar.`
      );
    } catch (err: any) {
      showToast(err.message || "Erro ao gerar copy.");
    } finally {
      setGeneratingCopy(false);
    }
  }

  async function handleSaveEmailConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingEmailCfg(true);
    try {
      await apiFetch("/api/admin/crm/email-settings", {
        method: "PUT",
        body: JSON.stringify(emailConfig),
      });
      showToast("Configurações de envio de e-mail e anti-spam salvas!");
      await loadAll();
    } catch (err: any) {
      showToast(err.message || "Erro ao salvar configurações de e-mail.");
    } finally {
      setSavingEmailCfg(false);
    }
  }

  function copyText(text: string, label: string) {
    navigator.clipboard?.writeText(text);
    showToast(`${label} copiado para a área de transferência!`);
  }

  const filteredOpps = opportunities.filter((o) =>
    filterType === "all" ? true : o.triggerType === filterType
  );

  return (
    <div className="stack-lg">
      {/* Header */}
      <div className="flex-between flex-wrap">
        <div>
          <h1 className="page-title flex-row">
            <Sparkles size={24} style={{ color: "var(--brand-primary)" }} />
            Reativação &amp; Ofertas (CRM)
          </h1>
          <p className="page-subtitle">
            Gatilhos psicológicos criativos via <strong>E-mail HTML White-Label (estilo Facio)</strong>{" "}
            e <strong>WhatsApp</strong> para reconquistar bons pagadores inativos e multiplicar
            reempréstimos.
          </p>
        </div>
        <div className="flex-row flex-wrap">
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadAll}>
            <RefreshCw size={14} /> Atualizar Radar
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={sendingBatch || summary.readyToContact === 0}
            onClick={() => handleBatchSend("both")}
          >
            <Send size={14} />{" "}
            {sendingBatch
              ? "Disparando..."
              : `Disparar Lote (${summary.readyToContact} pronto${summary.readyToContact === 1 ? "" : "s"})`}
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="flex-between">
            <span className="kpi-label">Oportunidades no Radar</span>
            <div className="kpi-icon purple">
              <Users size={18} />
            </div>
          </div>
          <div className="kpi-value mono">{summary.totalOpportunities}</div>
          <div className="kpi-sub">
            <strong>{summary.readyToContact}</strong> prontos fora do cooldown de{" "}
            {emailConfig.cooldownDays}d
          </div>
        </div>

        <div className="kpi-card">
          <div className="flex-between">
            <span className="kpi-label">Crédito Potencial na Mesa</span>
            <div className="kpi-icon mint">
              <TrendingUp size={18} />
            </div>
          </div>
          <div className="kpi-value mono">{formatBRL(summary.totalPotentialOffer)}</div>
          <div className="kpi-sub">Soma das ofertas pré-aprovadas a bons perfis</div>
        </div>

        <div className="kpi-card">
          <div className="flex-between">
            <span className="kpi-label">Disparos (30 dias)</span>
            <div className="kpi-icon amber">
              <Flame size={18} />
            </div>
          </div>
          <div className="kpi-value mono">{summary.dispatches30d}</div>
          <div className="kpi-sub">
            {summary.whatsapp30d} WhatsApp • {summary.email30d} E-mail
          </div>
        </div>

        <div className="kpi-card">
          <div className="flex-between">
            <span className="kpi-label">Gatilhos Ativos</span>
            <div className="kpi-icon purple">
              <Sparkles size={18} />
            </div>
          </div>
          <div className="kpi-value mono">{campaigns.filter((c) => c.active).length}</div>
          <div className="kpi-sub">Campanhas criativas com e-mail estilo Facio</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${tab === "radar" ? "active" : ""}`}
          onClick={() => setTab("radar")}
        >
          <Flame size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
          1. Radar de Oportunidades ({opportunities.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "templates" ? "active" : ""}`}
          onClick={() => setTab("templates")}
        >
          <Wand2 size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
          2. Templates Criativos &amp; E-mail Facio ({campaigns.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "historico" ? "active" : ""}`}
          onClick={() => setTab("historico")}
        >
          <History size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
          3. Histórico de Disparos ({dispatches.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "email" ? "active" : ""}`}
          onClick={() => setTab("email")}
        >
          <Settings2 size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
          4. Provedor de E-mail &amp; Anti-Spam
        </button>
      </div>

      {/* TAB 1: RADAR */}
      {tab === "radar" && (
        <div className="card stack-md">
          <div className="flex-between flex-wrap">
            <div>
              <h2 className="card-title">Clientes &amp; Leads com Oferta Pré-Aprovada</h2>
              <p className="text-xs text-muted" style={{ margin: "3px 0 0" }}>
                O radar filtra automaticamente apenas bons pagadores sem atraso ou fichas favoráveis.
              </p>
            </div>
            <div className="nu-quick-chips" style={{ marginTop: 0 }}>
              {[
                { key: "all", label: "Todos" },
                { key: "inactivity", label: "Inativos" },
                { key: "renewal", label: "Renovação" },
                { key: "score_upgrade", label: "Score VIP" },
                { key: "abandoned_approval", label: "Pré-Análises" },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={`nu-chip ${filterType === f.key ? "active" : ""}`}
                  onClick={() => setFilterType(f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="empty-state">Analisando carteira e calculando ofertas...</div>
          ) : filteredOpps.length === 0 ? (
            <div className="empty-state">
              Nenhuma oportunidade encontrada neste filtro no momento.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Cliente / Lead</th>
                    <th>Gatilho Detectado</th>
                    <th>Score</th>
                    <th>Oferta Sugerida</th>
                    <th>Canais</th>
                    <th>Status</th>
                    <th>Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOpps.map((opp) => (
                    <tr key={opp.id}>
                      <td>
                        <div className="fw-700">{opp.name}</div>
                        <div className="text-xs text-muted mono">
                          {opp.cpf} • {opp.phone}
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-info">{opp.reasonBadge}</span>
                        <div className="text-xs text-secondary" style={{ marginTop: 4, maxWidth: 260 }}>
                          {opp.reasonDetail}
                        </div>
                      </td>
                      <td className="mono nowrap">
                        <strong>{opp.score}</strong>
                        <div className="text-xs text-muted">{opp.classification}</div>
                      </td>
                      <td className="mono nowrap">
                        <span
                          className="fw-700"
                          style={{ fontSize: 15, color: "var(--brand-mint)" }}
                        >
                          {formatBRL(opp.offerAmount)}
                        </span>
                      </td>
                      <td>
                        <div className="flex-row" style={{ gap: 6 }}>
                          <span className="badge badge-success" title={opp.phone}>
                            <MessageCircle size={11} /> WA
                          </span>
                          <span
                            className={`badge ${opp.email ? "badge-info" : "badge-neutral"}`}
                            title={opp.email || "Sem e-mail cadastrado — informe no envio"}
                          >
                            <Mail size={11} /> {opp.email ? "E-mail" : "Sem e-mail"}
                          </span>
                        </div>
                      </td>
                      <td className="nowrap">
                        {opp.inCooldown ? (
                          <span className="badge badge-warning">Em cooldown</span>
                        ) : (
                          <span className="badge badge-success">Pronto p/ envio</span>
                        )}
                      </td>
                      <td className="nowrap">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => openOpportunityModal(opp)}
                        >
                          <Eye size={13} /> Preview &amp; Enviar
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

      {/* TAB 2: CREATIVE TEMPLATES + LIVE FACIO EMAIL PREVIEW */}
      {tab === "templates" && (
        <div className="grid-2" style={{ alignItems: "start" }}>
          <div className="stack-md">
            <div className="card stack-sm">
              <div className="fw-700 text-sm">Escolha uma das 5 Campanhas Psicológicas</div>
              {campaigns.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`theme-preset-card ${campForm?.id === c.id ? "selected" : ""}`}
                  onClick={() => {
                    setSelectedCampId(c.id);
                    setCampForm(c);
                  }}
                >
                  <div className="flex-between">
                    <span className="fw-700 text-sm">{c.name}</span>
                    <span className={`badge ${c.active ? "badge-success" : "badge-neutral"}`}>
                      {c.active ? "Ativa" : "Pausada"}
                    </span>
                  </div>
                  <div className="text-xs text-muted" style={{ marginTop: 4 }}>
                    Gatilho: <strong>{c.psychological_trigger}</strong>
                  </div>
                </button>
              ))}
            </div>

            {campForm && (
              <form className="card stack-md" onSubmit={handleSaveCampaign}>
                <div className="flex-between flex-wrap">
                  <div>
                    <h3 className="card-title">{campForm.name}</h3>
                    <div className="text-xs text-muted">
                      Gatilho psicológico: <strong>{campForm.psychological_trigger}</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={generatingCopy}
                    onClick={handleGenerateCreativeCopy}
                  >
                    <Wand2 size={13} />{" "}
                    {generatingCopy ? "Criando..." : "Gerar Nova Copy Criativa"}
                  </button>
                </div>

                <div>
                  <div className="text-xs text-muted" style={{ marginBottom: 6 }}>
                    Variáveis dinâmicas (clique para copiar):
                  </div>
                  <div className="flex-row flex-wrap" style={{ gap: 6 }}>
                    {VARS.map((v) => (
                      <button
                        key={v}
                        type="button"
                        className="var-chip"
                        onClick={() => copyText(v, `Variável ${v}`)}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-field">
                  <label className="form-label">Assunto do E-mail</label>
                  <input
                    className="form-input"
                    value={campForm.email_subject}
                    onChange={(e) => setCampForm({ ...campForm, email_subject: e.target.value })}
                  />
                </div>

                <div className="form-grid">
                  <div className="form-field">
                    <label className="form-label">Título no Card do E-mail</label>
                    <input
                      className="form-input"
                      value={campForm.email_headline}
                      onChange={(e) =>
                        setCampForm({ ...campForm, email_headline: e.target.value })
                      }
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Texto do Botão (CTA)</label>
                    <input
                      className="form-input"
                      value={campForm.email_cta_label}
                      onChange={(e) =>
                        setCampForm({ ...campForm, email_cta_label: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="form-field">
                  <label className="form-label">Corpo Persuasivo do E-mail</label>
                  <textarea
                    className="form-textarea"
                    value={campForm.email_body}
                    onChange={(e) => setCampForm({ ...campForm, email_body: e.target.value })}
                  />
                </div>

                <div className="form-field">
                  <label className="form-label">Mensagem Criativa para WhatsApp</label>
                  <textarea
                    className="form-textarea"
                    style={{ minHeight: 130 }}
                    value={campForm.whatsapp_template}
                    onChange={(e) =>
                      setCampForm({ ...campForm, whatsapp_template: e.target.value })
                    }
                  />
                </div>

                <div className="flex-between">
                  <label className="flex-row text-sm fw-600" style={{ cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={campForm.active}
                      onChange={(e) => setCampForm({ ...campForm, active: e.target.checked })}
                    />
                    Campanha ativa nos envios em lote
                  </label>
                  <button type="submit" className="btn btn-primary" disabled={savingCamp}>
                    <Save size={14} /> {savingCamp ? "Salvando..." : "Salvar Template"}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Live Facio-Style Email & WhatsApp Preview */}
          <div className="stack-md">
            <div className="card stack-sm">
              <div className="flex-between flex-wrap">
                <div>
                  <div className="fw-700 text-sm flex-row">
                    <Mail size={15} style={{ color: "var(--brand-primary)" }} />
                    Prévia ao Vivo do E-mail HTML (White-Label estilo Facio)
                  </div>
                  <div className="text-xs text-muted" style={{ marginTop: 2 }}>
                    Assunto: <strong>{livePreviewSubject || "..."}</strong>
                  </div>
                </div>
                {livePreviewHtml && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => copyText(livePreviewHtml, "HTML do E-mail")}
                  >
                    <Copy size={13} /> Copiar HTML
                  </button>
                )}
              </div>

              <iframe
                title="Prévia do E-mail White-Label"
                srcDoc={livePreviewHtml}
                style={{
                  width: "100%",
                  height: 590,
                  border: "1px solid var(--border-subtle)",
                  borderRadius: 14,
                  background: "#ffffff",
                }}
              />
            </div>

            <div className="card stack-sm">
              <div className="fw-700 text-sm flex-row">
                <MessageCircle size={15} style={{ color: "#25d366" }} />
                Prévia da Mensagem no WhatsApp
              </div>
              <div
                style={{
                  background: "var(--success-bg)",
                  border: "1px solid rgba(37, 211, 102, 0.3)",
                  borderRadius: 14,
                  padding: 16,
                  whiteSpace: "pre-line",
                  fontSize: 13.5,
                  lineHeight: 1.55,
                }}
              >
                {livePreviewWa || "Selecione uma campanha para visualizar."}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DISPATCH HISTORY */}
      {tab === "historico" && (
        <div className="card stack-md">
          <h2 className="card-title">Histórico de Campanhas Enviadas</h2>
          {dispatches.length === 0 ? (
            <div className="empty-state">
              Nenhum disparo de reativação registrado ainda. Use o Radar para enviar a primeira
              oferta!
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Destinatário</th>
                    <th>Campanha / Gatilho</th>
                    <th>Oferta</th>
                    <th>Canal</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {dispatches.map((d) => (
                    <tr key={d.id}>
                      <td className="mono nowrap text-xs">{formatDateTimeBR(d.sent_at)}</td>
                      <td>
                        <div className="fw-600">{d.recipient_name}</div>
                        <div className="text-xs text-muted">
                          {d.recipient_phone} {d.recipient_email ? `• ${d.recipient_email}` : ""}
                        </div>
                      </td>
                      <td>
                        <div className="fw-600 text-sm">{d.campaign_name || d.trigger_key}</div>
                        <div className="text-xs text-muted">{d.psychological_trigger}</div>
                      </td>
                      <td className="mono fw-700 nowrap">{formatBRL(d.offer_amount)}</td>
                      <td className="nowrap">
                        <span className="badge badge-info">
                          {d.channel === "both"
                            ? "WhatsApp + E-mail"
                            : d.channel === "email"
                            ? "E-mail"
                            : "WhatsApp"}
                        </span>
                      </td>
                      <td className="text-xs mono">{d.delivery_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: EMAIL PROVIDER & ANTI-SPAM CONFIG */}
      {tab === "email" && (
        <form className="card stack-md" onSubmit={handleSaveEmailConfig}>
          <div>
            <h2 className="card-title">Integração de E-mail Marketing &amp; Proteção Anti-Spam</h2>
            <p className="text-xs text-muted" style={{ margin: "4px 0 0" }}>
              O WhatsApp já reutiliza a integração configurada em <em>Cobranças WhatsApp</em>. Aqui
              você conecta o disparador de E-mail HTML (Resend gratuito até 3.000/mês, Brevo
              gratuito até 300/dia ou Webhook SMTP).
            </p>
          </div>

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">Provedor de E-mail</label>
              <select
                className="form-select"
                value={emailConfig.provider}
                onChange={(e) =>
                  setEmailConfig({
                    ...emailConfig,
                    provider: e.target.value as EmailConfig["provider"],
                  })
                }
              >
                <option value="preview_only">Modo Preview / Copiar HTML (sem custo, sem chave)</option>
                <option value="resend">Resend API (recomendado — até 3.000 e-mails/mês grátis)</option>
                <option value="brevo">Brevo API (antigo Sendinblue — 300/dia grátis)</option>
                <option value="webhook">Webhook HTTP / n8n / Make / SMTP próprio</option>
              </select>
            </div>

            <div className="form-field">
              <label className="form-label">Intervalo Anti-Spam (Cooldown em dias)</label>
              <input
                type="number"
                min={1}
                max={90}
                className="form-input mono"
                value={emailConfig.cooldownDays}
                onChange={(e) =>
                  setEmailConfig({ ...emailConfig, cooldownDays: Number(e.target.value) || 15 })
                }
              />
            </div>

            <div className="form-field">
              <label className="form-label">Nome do Remetente (From Name)</label>
              <input
                className="form-input"
                value={emailConfig.fromName}
                onChange={(e) => setEmailConfig({ ...emailConfig, fromName: e.target.value })}
                placeholder="Vazio = usa o Nome da Empresa do /master"
              />
            </div>

            <div className="form-field">
              <label className="form-label">E-mail Remetente Verificado (From Email)</label>
              <input
                type="email"
                className="form-input"
                value={emailConfig.fromEmail}
                onChange={(e) => setEmailConfig({ ...emailConfig, fromEmail: e.target.value })}
                placeholder="ofertas@suaempresa.com.br"
              />
            </div>

            {emailConfig.provider === "resend" && (
              <div className="form-field full">
                <label className="form-label">Chave API Resend (re_...)</label>
                <input
                  type="password"
                  className="form-input mono"
                  value={emailConfig.resendApiKey}
                  onChange={(e) =>
                    setEmailConfig({ ...emailConfig, resendApiKey: e.target.value })
                  }
                  placeholder="re_xxxxxxxxxxxxxxxxxxxxx"
                />
              </div>
            )}

            {emailConfig.provider === "brevo" && (
              <div className="form-field full">
                <label className="form-label">Chave API Brevo (xkeysib-...)</label>
                <input
                  type="password"
                  className="form-input mono"
                  value={emailConfig.brevoApiKey}
                  onChange={(e) =>
                    setEmailConfig({ ...emailConfig, brevoApiKey: e.target.value })
                  }
                  placeholder="xkeysib-xxxxxxxxxxxxxxxxx"
                />
              </div>
            )}

            {emailConfig.provider === "webhook" && (
              <>
                <div className="form-field">
                  <label className="form-label">URL do Webhook de E-mail</label>
                  <input
                    className="form-input"
                    value={emailConfig.webhookUrl}
                    onChange={(e) =>
                      setEmailConfig({ ...emailConfig, webhookUrl: e.target.value })
                    }
                    placeholder="https://seu-n8n.com/webhook/enviar-email"
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Segredo do Cabeçalho (X-Webhook-Secret)</label>
                  <input
                    className="form-input mono"
                    value={emailConfig.webhookSecret}
                    onChange={(e) =>
                      setEmailConfig({ ...emailConfig, webhookSecret: e.target.value })
                    }
                  />
                </div>
              </>
            )}
          </div>

          <div className="flex-between">
            <div className="text-xs text-muted flex-row">
              <CheckCircle2 size={14} style={{ color: "var(--brand-mint)" }} />O mesmo cliente não
              recebe novas ofertas automáticas em lote antes de {emailConfig.cooldownDays} dias.
            </div>
            <button type="submit" className="btn btn-primary" disabled={savingEmailCfg}>
              <Save size={14} /> {savingEmailCfg ? "Salvando..." : "Salvar Configurações"}
            </button>
          </div>
        </form>
      )}

      {/* PREVIEW & DISPATCH MODAL */}
      {activeOpp && (
        <div className="modal-backdrop" onClick={() => setActiveOpp(null)}>
          <div
            className="modal-card stack-md"
            style={{ maxWidth: 960, width: "96vw" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h3 className="card-title">
                  Disparar Oferta — {activeOpp.name}
                </h3>
                <div className="text-xs text-muted">
                  {activeOpp.reasonBadge} • Score {activeOpp.score} ({activeOpp.classification})
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setActiveOpp(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="form-grid-3">
              <div className="form-field">
                <label className="form-label">Campanha / Gatilho Psicológico</label>
                <select
                  className="form-select"
                  value={modalCampaignKey}
                  onChange={(e) => {
                    const nextKey = e.target.value;
                    setModalCampaignKey(nextKey);
                    refreshModalPreview(
                      activeOpp,
                      nextKey,
                      Number(modalOffer) || activeOpp.offerAmount
                    );
                  }}
                >
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.trigger_key}>
                      {c.name} ({c.psychological_trigger})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label">Valor da Oferta (R$)</label>
                <input
                  type="number"
                  step="100"
                  min="100"
                  className="form-input mono"
                  value={modalOffer}
                  onChange={(e) => setModalOffer(e.target.value)}
                  onBlur={() =>
                    refreshModalPreview(
                      activeOpp,
                      modalCampaignKey,
                      Number(modalOffer) || activeOpp.offerAmount
                    )
                  }
                />
              </div>

              <div className="form-field">
                <label className="form-label">E-mail do Cliente (para disparo)</label>
                <input
                  type="email"
                  className="form-input"
                  value={modalEmail}
                  onChange={(e) => setModalEmail(e.target.value)}
                  placeholder="cliente@email.com.br"
                />
              </div>
            </div>

            {loadingModalPreview || !modalPreview ? (
              <div className="empty-state">Montando prévia White-Label personalizada...</div>
            ) : (
              <div className="grid-2" style={{ alignItems: "start" }}>
                <div className="stack-sm">
                  <div className="flex-between">
                    <span className="fw-700 text-xs">E-MAIL HTML WHITE-LABEL</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => copyText(modalPreview.emailHtml, "HTML do E-mail")}
                    >
                      <Copy size={12} /> Copiar HTML
                    </button>
                  </div>
                  <div className="text-xs text-muted">
                    <strong>Assunto:</strong> {modalPreview.subject}
                  </div>
                  <iframe
                    title="Prévia do E-mail do Cliente"
                    srcDoc={modalPreview.emailHtml}
                    style={{
                      width: "100%",
                      height: 440,
                      border: "1px solid var(--border-subtle)",
                      borderRadius: 12,
                      background: "#ffffff",
                    }}
                  />
                </div>

                <div className="stack-md">
                  <div className="stack-sm">
                    <div className="flex-between">
                      <span className="fw-700 text-xs">MENSAGEM WHATSAPP</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => copyText(modalPreview.whatsappMessage, "Texto do WhatsApp")}
                      >
                        <Copy size={12} /> Copiar Texto
                      </button>
                    </div>
                    <div
                      style={{
                        background: "var(--success-bg)",
                        border: "1px solid rgba(37, 211, 102, 0.32)",
                        borderRadius: 14,
                        padding: 16,
                        whiteSpace: "pre-line",
                        fontSize: 13.5,
                        lineHeight: 1.55,
                      }}
                    >
                      {modalPreview.whatsappMessage}
                    </div>
                  </div>

                  <div className="stack-sm">
                    <button
                      type="button"
                      className="btn btn-whatsapp"
                      disabled={dispatchingChannel !== null}
                      onClick={() => handleSendOpportunity("whatsapp")}
                    >
                      <MessageCircle size={15} />{" "}
                      {dispatchingChannel === "whatsapp"
                        ? "Enviando WhatsApp..."
                        : "Enviar Oferta no WhatsApp"}
                    </button>

                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={dispatchingChannel !== null}
                      onClick={() => handleSendOpportunity("email")}
                    >
                      <Mail size={15} />{" "}
                      {dispatchingChannel === "email"
                        ? "Enviando E-mail..."
                        : emailConfig.provider === "preview_only"
                        ? "Registrar E-mail (Modo Preview)"
                        : `Enviar E-mail via ${emailConfig.provider.toUpperCase()}`}
                    </button>

                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={dispatchingChannel !== null}
                      onClick={() => handleSendOpportunity("both")}
                    >
                      <Send size={15} />{" "}
                      {dispatchingChannel === "both"
                        ? "Disparando nos 2 canais..."
                        : "Disparar WhatsApp + E-mail Juntos"}
                    </button>

                    {modalEmail && (
                      <a
                        href={`mailto:${encodeURIComponent(
                          modalEmail
                        )}?subject=${encodeURIComponent(
                          modalPreview.subject
                        )}&body=${encodeURIComponent(modalPreview.whatsappMessage)}`}
                        className="btn btn-ghost btn-sm"
                        style={{ justifyContent: "center" }}
                      >
                        <ExternalLink size={13} /> Abrir no aplicativo de E-mail local
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
