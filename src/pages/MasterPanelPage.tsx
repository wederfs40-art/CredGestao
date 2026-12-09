import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  Building2,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  LayoutTemplate,
  Lock,
  LogOut,
  Moon,
  Palette,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Upload,
} from "lucide-react";
import {
  apiFetch,
  clearMasterToken,
  getMasterToken,
  maskCnpj,
  maskPhone,
  setMasterToken,
} from "../lib/api";
import {
  applyThemeToDocument,
  DEFAULT_TENANT_BRANDING,
  LAYOUT_VARIANTS,
  LayoutVariant,
  TenantBranding,
  THEME_PRESETS,
  ThemePreset,
  useBranding,
} from "../lib/theme";
import BrandMark from "../components/BrandMark";
import DeveloperCredits from "../components/DeveloperCredits";

function LayoutWireframe({ id }: { id: LayoutVariant }) {
  if (id === "banco_editorial") {
    return (
      <div className="layout-wireframe col" aria-hidden="true">
        <div className="wf-bar" />
        <div className="wf-main">
          <div className="wf-line brand" style={{ margin: "0 auto", width: "56%" }} />
          <div className="wf-blocks">
            <div className="wf-box" />
            <div className="wf-box accent" />
          </div>
        </div>
      </div>
    );
  }
  if (id === "fintech_compact") {
    return (
      <div className="layout-wireframe" aria-hidden="true">
        <div className="wf-side narrow">
          <div className="wf-line brand" />
          <div className="wf-line" />
          <div className="wf-line" />
        </div>
        <div className="wf-main">
          <div className="wf-line brand" style={{ width: "45%", margin: "0 auto" }} />
          <div className="wf-box accent" style={{ flex: 1 }} />
        </div>
      </div>
    );
  }
  if (id === "private_executive") {
    return (
      <div className="layout-wireframe" aria-hidden="true">
        <div className="wf-main">
          <div className="wf-line brand" />
          <div className="wf-blocks">
            <div className="wf-box accent" />
            <div className="wf-box" />
          </div>
        </div>
        <div className="wf-side">
          <div className="wf-line brand" />
          <div className="wf-line" />
          <div className="wf-line" />
        </div>
      </div>
    );
  }
  if (id === "app_modern") {
    return (
      <div className="layout-wireframe" aria-hidden="true">
        <div className="wf-side floating">
          <div className="wf-line brand" />
          <div className="wf-line" />
          <div className="wf-line" />
        </div>
        <div className="wf-main">
          <div className="wf-box" style={{ height: 12, borderRadius: 99 }} />
          <div className="wf-blocks">
            <div className="wf-box" />
            <div className="wf-box accent" />
          </div>
        </div>
      </div>
    );
  }
  // Default: nufacil_split
  return (
    <div className="layout-wireframe" aria-hidden="true">
      <div className="wf-side">
        <div className="wf-line brand" />
        <div className="wf-line" />
        <div className="wf-line" />
      </div>
      <div className="wf-main">
        <div className="wf-line brand" />
        <div className="wf-blocks">
          <div className="wf-box" />
          <div className="wf-box accent" />
        </div>
      </div>
    </div>
  );
}

export default function MasterPanelPage() {
  const { setBrandingLocal, refreshBranding } = useBranding();

  const [authenticated, setAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState<"empresa" | "tema" | "licenca">("empresa");
  const [form, setForm] = useState<TenantBranding>(DEFAULT_TENANT_BRANDING);
  const [stats, setStats] = useState<{
    clients_count?: number;
    contracts_count?: number;
    pre_analyses_count?: number;
  }>({});
  const [resetClientAdminPassword, setResetClientAdminPassword] = useState("");
  const [newMasterPassword, setNewMasterPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 3600);
  }

  async function loadMasterData() {
    if (!getMasterToken()) {
      setAuthenticated(false);
      setChecking(false);
      return;
    }
    try {
      const res = await apiFetch<{ branding: TenantBranding; stats?: any }>(
        "/api/master/branding",
        { authMode: "master" }
      );
      if (res.branding) {
        setForm({ ...DEFAULT_TENANT_BRANDING, ...res.branding });
      }
      if (res.stats) setStats(res.stats);
      setAuthenticated(true);
    } catch {
      clearMasterToken();
      setAuthenticated(false);
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    loadMasterData();
  }, []);

  // Live preview: immediately reflect layout & theme edits on the page while editing in Master Panel!
  useEffect(() => {
    if (!authenticated) return;
    applyThemeToDocument(form, form.colorMode);
  }, [
    authenticated,
    form.layoutVariant,
    form.colorMode,
    form.primaryColor,
    form.accentColor,
    form.borderStyle,
    form.sidebarStyle,
    form.tradeName,
    form.tagline,
  ]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError("");
    setLoggingIn(true);
    try {
      const res = await apiFetch<{ token: string }>("/api/master/login", {
        method: "POST",
        authMode: "none",
        body: JSON.stringify({ password }),
      });
      setMasterToken(res.token);
      setPassword("");
      await loadMasterData();
    } catch (err: any) {
      setLoginError(err.message || "Senha Master incorreta.");
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    clearMasterToken();
    setAuthenticated(false);
    refreshBranding();
  }

  function applyPreset(preset: ThemePreset) {
    setForm((prev) => ({
      ...prev,
      themePreset: preset.id,
      colorMode: preset.colorMode,
      primaryColor: preset.primaryColor,
      accentColor: preset.accentColor,
      borderStyle: preset.borderStyle,
      sidebarStyle: preset.sidebarStyle,
    }));
  }

  function handleLogoUpload(field: "logoDataUrl" | "logoDarkDataUrl", file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("Envie uma imagem válida (PNG, JPG, WebP ou SVG).");
      return;
    }
    if (file.size > 320 * 1024) {
      showToast("O logotipo deve ter no máximo 320 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({ ...prev, [field]: String(reader.result || "") }));
    };
    reader.readAsDataURL(file);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ branding: TenantBranding }>("/api/master/branding", {
        method: "PUT",
        authMode: "master",
        body: JSON.stringify({
          branding: form,
          resetClientAdminPassword: resetClientAdminPassword.trim() || undefined,
          newMasterPassword: newMasterPassword.trim() || undefined,
        }),
      });
      if (res.branding) {
        setForm(res.branding);
        setBrandingLocal(res.branding);
      }
      setResetClientAdminPassword("");
      setNewMasterPassword("");
      showToast("Identidade White-Label, tema e configurações Master salvas com sucesso!");
    } catch (err: any) {
      showToast(err.message || "Erro ao salvar configurações Master.");
    } finally {
      setSaving(false);
    }
  }

  if (checking) {
    return (
      <div className="auth-shell">
        <div className="auth-card" style={{ textAlign: "center" }}>
          <div className="text-secondary">Verificando sessão Master...</div>
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="auth-split">
        <div className="auth-brand-panel">
          <div className="flex-row">
            <div className="brand-mark inverse">M</div>
            <div>
              <div className="fw-700" style={{ fontSize: 18, letterSpacing: "-0.03em" }}>
                Painel Master White-Label
              </div>
              <div style={{ fontSize: 12, opacity: 0.78 }}>
                Exclusivo dos Proprietários / Implantação
              </div>
            </div>
          </div>

          <div style={{ maxWidth: 440 }}>
            <h2
              style={{
                margin: "0 0 14px",
                fontSize: 36,
                fontWeight: 800,
                letterSpacing: "-0.04em",
                lineHeight: 1.08,
              }}
            >
              Configure cada empresa cliente em minutos.
            </h2>
            <p style={{ margin: 0, fontSize: 15.5, color: "rgba(255,255,255,0.85)" }}>
              Ambiente restrito para definir CNPJ, Razão Social, Nome Fantasia, Logotipos, Temas
              (Claro/Escuro e cores) e controle de licença sem expor essas opções ao cliente final.
            </p>

            <div className="auth-highlight-list">
              <div className="auth-highlight-item">
                <span className="auth-highlight-dot">
                  <CheckCircle2 size={15} />
                </span>
                Identidade White-Label completa (CNPJ, Razão Social, Logos)
              </div>
              <div className="auth-highlight-item">
                <span className="auth-highlight-dot">
                  <CheckCircle2 size={15} />
                </span>
                5 layouts estruturais + 6 temas + Dark Mode e cores livres
              </div>
              <div className="auth-highlight-item">
                <span className="auth-highlight-dot">
                  <CheckCircle2 size={15} />
                </span>
                Controle de licença (Ativa / Suspensa — Cláusula 8.4)
              </div>
            </div>
          </div>

          <div style={{ fontSize: 12, opacity: 0.72 }}>
            Rota restrita /master • Não vinculada ao menu do cliente
          </div>
        </div>

        <div className="auth-form-panel">
          <div className="auth-card">
            <div className="flex-row" style={{ marginBottom: 22 }}>
              <div className="brand-mark">M</div>
              <div>
                <div className="fw-700" style={{ fontSize: 16 }}>
                  Acesso Super-Admin
                </div>
                <div className="text-xs text-muted">Somente desenvolvedores / sócios</div>
              </div>
            </div>

            <h1 style={{ margin: "0 0 6px", fontSize: 23, fontWeight: 800, letterSpacing: "-0.03em" }}>
              Entrar no Painel Master
            </h1>
            <p className="text-sm text-secondary" style={{ margin: "0 0 20px" }}>
              Digite a <strong>Senha Master</strong> exclusiva da implantação (independente da senha
              do cliente).
            </p>

            {loginError && (
              <div className="alert alert-danger" style={{ marginBottom: 14 }}>
                {loginError}
              </div>
            )}

            <form className="stack-md" onSubmit={handleLogin}>
              <div className="form-field">
                <label className="form-label">Senha Master</label>
                <input
                  type="password"
                  className="form-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite a Senha Master"
                  autoFocus
                  required
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary btn-lg"
                disabled={loggingIn}
                style={{ width: "100%" }}
              >
                <Lock size={15} /> {loggingIn ? "Autenticando..." : "Acessar Painel Master"}
              </button>
            </form>

            <div className="alert alert-info" style={{ marginTop: 18 }}>
              <span className="text-xs">
                <strong>Primeiro acesso local:</strong> senha inicial{" "}
                <code className="mono">master2026</code> (em produção recomendamos fixar via variável
                de ambiente <code className="mono">MASTER_PASSWORD</code>).
              </span>
            </div>

            <DeveloperCredits variant="subtle" />
          </div>
        </div>
      </div>
    );
  }

  const activeLogoPreview =
    form.colorMode === "dark" && form.logoDarkDataUrl ? form.logoDarkDataUrl : form.logoDataUrl;

  return (
    <div className="public-shell">
      <div className="portal-container stack-lg">
        {/* Master Top Header */}
        <div className="card">
          <div className="flex-between flex-wrap">
            <div className="flex-row">
              <BrandMark
                logoDataUrl={activeLogoPreview}
                label={form.brandInitials || "CG"}
                size={46}
              />
              <div>
                <div className="flex-row flex-wrap" style={{ gap: 8 }}>
                  <h1 style={{ margin: 0, fontSize: 21, fontWeight: 800, letterSpacing: "-0.03em" }}>
                    Painel Master — White-Label, Layouts &amp; Temas
                  </h1>
                  <span
                    className={`badge ${
                      form.licenseStatus === "suspensa" ? "badge-danger" : "badge-success"
                    }`}
                  >
                    Licença {form.licenseStatus === "suspensa" ? "Suspensa" : "Ativa"}
                  </span>
                </div>
                <div className="text-xs text-muted">
                  Instância configurada para: <strong>{form.tradeName}</strong>{" "}
                  {form.cnpj ? `• CNPJ ${form.cnpj}` : ""} • {stats.clients_count ?? 0} clientes •{" "}
                  {stats.contracts_count ?? 0} contratos
                </div>
              </div>
            </div>

            <div className="flex-row flex-wrap">
              <Link
                to="/documentacao?modo=master"
                target="_blank"
                className="btn btn-secondary btn-sm"
              >
                <BookOpen size={14} /> Manual de Implantação
              </Link>
              <Link to="/" target="_blank" className="btn btn-secondary btn-sm">
                <ExternalLink size={14} /> Ver Site
              </Link>
              <Link to="/admin" target="_blank" className="btn btn-secondary btn-sm">
                <ExternalLink size={14} /> Ver Painel Cliente
              </Link>
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>
                <LogOut size={14} /> Sair Master
              </button>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div>
          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${tab === "empresa" ? "active" : ""}`}
              onClick={() => setTab("empresa")}
            >
              <Building2 size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
              1. Empresa &amp; Logos (White-Label)
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === "tema" ? "active" : ""}`}
              onClick={() => setTab("tema")}
            >
              <Palette size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
              2. Layouts (5), Temas &amp; Dark Mode
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === "licenca" ? "active" : ""}`}
              onClick={() => setTab("licenca")}
            >
              <KeyRound size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
              3. Licença &amp; Acessos
            </button>
          </div>

          <form className="stack-lg" onSubmit={handleSave}>
            {/* TAB 1: COMPANY WHITE-LABEL */}
            {tab === "empresa" && (
              <div className="card stack-md">
                <div>
                  <h2 className="card-title">Identidade Empresarial da Contratante</h2>
                  <p className="text-xs text-muted" style={{ margin: "4px 0 0" }}>
                    Estes dados aparecem na Home, Pré-Análise, Área do Cliente, Termo LGPD e nos
                    contratos/recibos em PDF. O cliente final não consegue alterar estes campos.
                  </p>
                </div>

                <div className="grid-2">
                  {/* Light Logo */}
                  <div
                    className="flex-between flex-wrap"
                    style={{
                      background: "var(--bg-canvas)",
                      padding: 16,
                      borderRadius: 14,
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div className="flex-row">
                      <BrandMark
                        logoDataUrl={form.logoDataUrl}
                        label={form.brandInitials}
                        size={52}
                      />
                      <div>
                        <div className="fw-700 text-sm">Logotipo Principal (Modo Claro)</div>
                        <div className="text-xs text-muted">PNG/SVG transparente até 320 KB</div>
                      </div>
                    </div>
                    <div className="flex-row">
                      <label className="btn btn-secondary btn-sm">
                        <Upload size={13} /> Enviar
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: "none" }}
                          onChange={(e) =>
                            handleLogoUpload("logoDataUrl", e.target.files?.[0] || null)
                          }
                        />
                      </label>
                      {form.logoDataUrl && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setForm({ ...form, logoDataUrl: "" })}
                        >
                          Remover
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Dark Logo */}
                  <div
                    className="flex-between flex-wrap"
                    style={{
                      background: "#13131a",
                      color: "#f4f4f8",
                      padding: 16,
                      borderRadius: 14,
                      border: "1px solid #2b2b3a",
                    }}
                  >
                    <div className="flex-row">
                      <BrandMark
                        logoDataUrl={form.logoDarkDataUrl || form.logoDataUrl}
                        label={form.brandInitials}
                        size={52}
                      />
                      <div>
                        <div className="fw-700 text-sm">Logotipo Modo Escuro (Opcional)</div>
                        <div className="text-xs" style={{ opacity: 0.72 }}>
                          Versão clara da marca para temas Dark
                        </div>
                      </div>
                    </div>
                    <div className="flex-row">
                      <label className="portal-hero-btn">
                        <Upload size={13} /> Enviar
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: "none" }}
                          onChange={(e) =>
                            handleLogoUpload("logoDarkDataUrl", e.target.files?.[0] || null)
                          }
                        />
                      </label>
                      {form.logoDarkDataUrl && (
                        <button
                          type="button"
                          className="portal-hero-btn"
                          onClick={() => setForm({ ...form, logoDarkDataUrl: "" })}
                        >
                          Remover
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="form-grid">
                  <div className="form-field">
                    <label className="form-label">Nome do Sistema / Marca (Nome Fantasia) *</label>
                    <input
                      className="form-input"
                      value={form.tradeName}
                      onChange={(e) => setForm({ ...form, tradeName: e.target.value })}
                      placeholder="Ex: CredJá, Paulo Crédito, FácilCred..."
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Razão Social</label>
                    <input
                      className="form-input"
                      value={form.legalName}
                      onChange={(e) => setForm({ ...form, legalName: e.target.value })}
                      placeholder="Ex: P. Silva Serviços Financeiros LTDA"
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">CNPJ</label>
                    <input
                      className="form-input mono"
                      value={form.cnpj}
                      onChange={(e) => setForm({ ...form, cnpj: maskCnpj(e.target.value) })}
                      placeholder="00.000.000/0001-00"
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Slogan / Subtítulo da Marca</label>
                    <input
                      className="form-input"
                      value={form.tagline}
                      onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                      placeholder="Ex: Crédito Pessoal Digital"
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Iniciais do Monograma (se sem logo)</label>
                    <input
                      className="form-input mono"
                      maxLength={3}
                      value={form.brandInitials}
                      onChange={(e) =>
                        setForm({ ...form, brandInitials: e.target.value.toUpperCase().slice(0, 3) })
                      }
                      placeholder="CG"
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">WhatsApp Oficial da Empresa</label>
                    <input
                      className="form-input mono"
                      value={form.officialPhone}
                      onChange={(e) =>
                        setForm({ ...form, officialPhone: maskPhone(e.target.value) })
                      }
                      placeholder="(94) 99999-9999"
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">E-mail Oficial</label>
                    <input
                      type="email"
                      className="form-input"
                      value={form.officialEmail}
                      onChange={(e) => setForm({ ...form, officialEmail: e.target.value })}
                      placeholder="contato@empresa.com.br"
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Domínio / Site Oficial</label>
                    <input
                      className="form-input"
                      value={form.websiteUrl}
                      onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })}
                      placeholder="https://empresa.com.br"
                    />
                  </div>
                  <div className="form-field full">
                    <label className="form-label">Endereço Comercial Completo</label>
                    <input
                      className="form-input"
                      value={form.officialAddress}
                      onChange={(e) => setForm({ ...form, officialAddress: e.target.value })}
                      placeholder="Av. Brasil, 1000 — Centro, Redenção/PA"
                    />
                  </div>
                  <div className="form-field full">
                    <label className="form-label">
                      Política de Privacidade / Termo LGPD específico da empresa (opcional)
                    </label>
                    <textarea
                      className="form-textarea"
                      value={form.privacyPolicyText}
                      onChange={(e) => setForm({ ...form, privacyPolicyText: e.target.value })}
                      placeholder="Deixe vazio para usar o texto-modelo automático já preenchido com a Razão Social e CNPJ acima."
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: 5 STRUCTURAL LAYOUTS + THEME ENGINE (PRESETS + CUSTOM COLORS + DARK MODE) */}
            {tab === "tema" && (
              <div className="stack-lg">
                {/* 5 Distinct Structural Layouts */}
                <div className="card stack-md">
                  <div className="flex-between flex-wrap">
                    <div>
                      <h2 className="card-title flex-row">
                        <LayoutTemplate size={18} style={{ color: "var(--brand-primary)" }} />
                        Layout Estrutural da Plataforma (5 modelos diferenciados)
                      </h2>
                      <p className="text-xs text-muted" style={{ margin: "4px 0 0" }}>
                        Permite entregar arquiteturas visuais completamente distintas entre o Cliente
                        A e o Cliente B (altera a estrutura da Home pública e a navegação do Painel
                        Administrativo).
                      </p>
                    </div>
                    <span className="badge badge-info">
                      Ativo:{" "}
                      {LAYOUT_VARIANTS.find((l) => l.id === form.layoutVariant)?.name ||
                        "1. NuFácil Clássico"}
                    </span>
                  </div>

                  <div className="layout-picker-grid">
                    {LAYOUT_VARIANTS.map((layout) => (
                      <button
                        key={layout.id}
                        type="button"
                        className={`theme-preset-card ${form.layoutVariant === layout.id ? "selected" : ""}`}
                        onClick={() => setForm({ ...form, layoutVariant: layout.id })}
                      >
                        <LayoutWireframe id={layout.id} />
                        <div className="fw-700 text-sm" style={{ marginBottom: 4 }}>
                          {layout.name}
                        </div>
                        <span
                          className="badge badge-neutral"
                          style={{ fontSize: 10.5, marginBottom: 6 }}
                        >
                          {layout.tag}
                        </span>
                        <div className="text-xs text-muted" style={{ lineHeight: 1.4 }}>
                          <div>
                            <strong>Home:</strong> {layout.homeSummary}
                          </div>
                          <div style={{ marginTop: 2 }}>
                            <strong>Admin:</strong> {layout.adminSummary}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="card stack-md">
                  <div className="flex-between flex-wrap">
                    <div>
                      <h2 className="card-title">Temas Prontos (Preview ao Vivo)</h2>
                      <p className="text-xs text-muted" style={{ margin: "4px 0 0" }}>
                        Clique em qualquer tema para testar instantaneamente — depois personalize
                        cores, cantos e modo claro/escuro abaixo.
                      </p>
                    </div>
                    <div className="nu-sim-toggle">
                      <button
                        type="button"
                        className={`nu-sim-toggle-btn ${form.colorMode === "light" ? "active" : ""}`}
                        onClick={() => setForm({ ...form, colorMode: "light" })}
                      >
                        <Sun size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />
                        Modo Claro
                      </button>
                      <button
                        type="button"
                        className={`nu-sim-toggle-btn ${form.colorMode === "dark" ? "active" : ""}`}
                        onClick={() => setForm({ ...form, colorMode: "dark" })}
                      >
                        <Moon size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />
                        Modo Escuro (Dark)
                      </button>
                    </div>
                  </div>

                  <div className="theme-preset-grid">
                    {THEME_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className={`theme-preset-card ${form.themePreset === preset.id ? "selected" : ""}`}
                        onClick={() => applyPreset(preset)}
                      >
                        <div className="theme-swatch-bar">
                          <div
                            style={{
                              flex: 2,
                              background: preset.colorMode === "dark" ? "#0e0e13" : "#f5f5f7",
                            }}
                          />
                          <div style={{ flex: 2, background: preset.primaryColor }} />
                          <div style={{ flex: 1, background: preset.accentColor }} />
                        </div>
                        <div className="flex-between">
                          <span className="fw-700 text-sm">{preset.name}</span>
                          <span className="badge badge-neutral" style={{ fontSize: 10.5 }}>
                            {preset.colorMode === "dark" ? "Dark" : "Claro"}
                          </span>
                        </div>
                        <div className="text-xs text-muted" style={{ marginTop: 4 }}>
                          {preset.description}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid-2">
                  <div className="card stack-md">
                    <h3 className="card-title">Personalização Avançada de Cores e Estilo</h3>
                    <div className="form-grid">
                      <div className="form-field">
                        <label className="form-label">Cor Primária da Marca</label>
                        <div className="flex-row">
                          <input
                            type="color"
                            value={form.primaryColor}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                themePreset: "custom",
                                primaryColor: e.target.value.toUpperCase(),
                              })
                            }
                            style={{
                              width: 44,
                              height: 40,
                              border: "none",
                              background: "transparent",
                              cursor: "pointer",
                            }}
                          />
                          <input
                            className="form-input mono"
                            value={form.primaryColor}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                themePreset: "custom",
                                primaryColor: e.target.value.toUpperCase(),
                              })
                            }
                          />
                        </div>
                      </div>

                      <div className="form-field">
                        <label className="form-label">Cor de Destaque (PIX / Aprovação)</label>
                        <div className="flex-row">
                          <input
                            type="color"
                            value={form.accentColor}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                themePreset: "custom",
                                accentColor: e.target.value.toUpperCase(),
                              })
                            }
                            style={{
                              width: 44,
                              height: 40,
                              border: "none",
                              background: "transparent",
                              cursor: "pointer",
                            }}
                          />
                          <input
                            className="form-input mono"
                            value={form.accentColor}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                themePreset: "custom",
                                accentColor: e.target.value.toUpperCase(),
                              })
                            }
                          />
                        </div>
                      </div>

                      <div className="form-field">
                        <label className="form-label">Estilo dos Botões e Bordas</label>
                        <select
                          className="form-select"
                          value={form.borderStyle}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              borderStyle: e.target.value as TenantBranding["borderStyle"],
                            })
                          }
                        >
                          <option value="pill">Pill Arredondado (Nubank × Fácil)</option>
                          <option value="modern">Moderno (Cantos médios)</option>
                          <option value="corporate">Corporativo (Linhas sóbrias/retas)</option>
                        </select>
                      </div>

                      <div className="form-field">
                        <label className="form-label">Estilo da Sidebar no Painel Admin</label>
                        <select
                          className="form-select"
                          value={form.sidebarStyle}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              sidebarStyle: e.target.value as TenantBranding["sidebarStyle"],
                            })
                          }
                        >
                          <option value="clean">Clean (acompanha modo Claro/Dark)</option>
                          <option value="branded">Colorida (degradê com a Cor Primária)</option>
                        </select>
                      </div>
                    </div>

                    <label
                      className={`checkbox-card ${form.allowUserDarkToggle ? "checked" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={form.allowUserDarkToggle}
                        onChange={(e) =>
                          setForm({ ...form, allowUserDarkToggle: e.target.checked })
                        }
                      />
                      <span className="text-sm fw-600">
                        Permitir que usuários alternem Claro/Escuro (botão Sol/Lua no topo)
                      </span>
                    </label>
                  </div>

                  {/* Live Brand Card Preview */}
                  <div className="nu-card-stage">
                    <div className="nu-credit-card">
                      <div className="flex-between">
                        <div className="flex-row">
                          <BrandMark
                            logoDataUrl={activeLogoPreview}
                            label={form.brandInitials}
                            inverse
                            size={34}
                          />
                          <span style={{ fontWeight: 800, fontSize: 16 }}>{form.tradeName}</span>
                        </div>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            padding: "4px 10px",
                            borderRadius: 999,
                            background: "rgba(255,255,255,0.18)",
                          }}
                        >
                          PREVIEW AO VIVO
                        </span>
                      </div>
                      <div className="nu-card-chip" />
                      <div className="flex-between">
                        <div>
                          <div style={{ fontSize: 10.5, opacity: 0.78 }}>
                            {form.legalName || form.tradeName}
                          </div>
                          <div className="mono" style={{ fontSize: 13, fontWeight: 700 }}>
                            {form.cnpj || "00.000.000/0001-00"}
                          </div>
                        </div>
                        <span className="btn btn-mint btn-sm" style={{ pointerEvents: "none" }}>
                          PIX Ativo
                        </span>
                      </div>
                    </div>

                    <div className="flex-row flex-wrap" style={{ justifyContent: "center" }}>
                      <span className="btn btn-primary btn-sm" style={{ pointerEvents: "none" }}>
                        Botão Primário
                      </span>
                      <span className="btn btn-mint btn-sm" style={{ pointerEvents: "none" }}>
                        Botão Destaque
                      </span>
                      <span className="btn btn-secondary btn-sm" style={{ pointerEvents: "none" }}>
                        Secundário
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: LICENSE & MASTER SECURITY */}
            {tab === "licenca" && (
              <div className="grid-2">
                <div className="card stack-md">
                  <div className="flex-row">
                    <ShieldAlert size={18} style={{ color: "var(--brand-primary)" }} />
                    <div>
                      <h2 className="card-title">Controle de Licença (Cláusula 8.4)</h2>
                      <div className="text-xs text-muted">
                        Se a mensalidade atrasar, suspenda temporariamente o sistema preservando
                        100% dos dados do cliente.
                      </div>
                    </div>
                  </div>

                  <div className="form-field">
                    <label className="form-label">Status da Instância</label>
                    <select
                      className="form-select"
                      value={form.licenseStatus}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          licenseStatus: e.target.value as "ativa" | "suspensa",
                        })
                      }
                    >
                      <option value="ativa">Ativa — Sistema operando normalmente</option>
                      <option value="suspensa">
                        Suspensa — Bloqueia acesso público e do cliente (mantém /master liberado)
                      </option>
                    </select>
                  </div>

                  <div className="form-field">
                    <label className="form-label">Mensagem exibida se suspensa</label>
                    <textarea
                      className="form-textarea"
                      value={form.suspensionMessage}
                      onChange={(e) => setForm({ ...form, suspensionMessage: e.target.value })}
                    />
                  </div>

                  <div className="form-grid">
                    <div className="form-field">
                      <label className="form-label">Nome do Seu Suporte</label>
                      <input
                        className="form-input"
                        value={form.supportLabel}
                        onChange={(e) => setForm({ ...form, supportLabel: e.target.value })}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">WhatsApp do Seu Suporte</label>
                      <input
                        className="form-input mono"
                        value={form.supportPhone}
                        onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
                        placeholder="5594991024289"
                      />
                    </div>
                  </div>
                </div>

                <div className="card stack-md">
                  <div className="flex-row">
                    <ShieldCheck size={18} style={{ color: "var(--brand-mint)" }} />
                    <div>
                      <h2 className="card-title">Credenciais e Segurança</h2>
                      <div className="text-xs text-muted">
                        Redefina a senha do cliente caso ele esqueça ou altere a Senha Master.
                      </div>
                    </div>
                  </div>

                  <div className="form-field">
                    <label className="form-label">
                      Redefinir senha do Painel do Cliente (/admin) — opcional
                    </label>
                    <input
                      type="password"
                      className="form-input"
                      value={resetClientAdminPassword}
                      onChange={(e) => setResetClientAdminPassword(e.target.value)}
                      placeholder="Deixe vazio para não alterar"
                    />
                  </div>

                  <div className="form-field">
                    <label className="form-label">
                      Alterar Senha Master (/master) — mínimo 6 caracteres
                    </label>
                    <input
                      type="password"
                      className="form-input"
                      value={newMasterPassword}
                      onChange={(e) => setNewMasterPassword(e.target.value)}
                      placeholder="Deixe vazio para manter atual"
                    />
                  </div>

                  <div className="alert alert-info text-xs">
                    <span>
                      <strong>Dica de produção:</strong> se você definir a variável de ambiente{" "}
                      <code className="mono">MASTER_PASSWORD</code> no servidor/VPS ou Netlify, ela
                      sempre terá prioridade sobre a senha salva no banco.
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Save Bar */}
            <div className="card flex-between flex-wrap" style={{ padding: "16px 24px" }}>
              <div className="text-sm text-secondary">
                Todas as alterações de marca, CNPJ, logo, layout estrutural e tema entram em vigor
                imediatamente para toda a plataforma.
              </div>
              <button type="submit" className="btn btn-primary btn-lg" disabled={saving}>
                <Save size={16} />{" "}
                {saving ? "Aplicando White-Label..." : "Salvar e Publicar Identidade"}
              </button>
            </div>
          </form>
        </div>

        <DeveloperCredits variant="subtle" />

        {toast && <div className="toast">{toast}</div>}
      </div>
    </div>
  );
}
