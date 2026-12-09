import React, { createContext, useContext, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  BellRing,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Home,
  Landmark,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Settings,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { apiFetch, clearAdminToken, getAdminToken, setAdminToken } from "../lib/api";
import BrandMark from "../components/BrandMark";
import ThemeToggleButton from "../components/ThemeToggleButton";
import DeveloperCredits from "../components/DeveloperCredits";
import { useBranding } from "../lib/theme";

interface AdminContextValue {
  companyName: string;
  logoDataUrl: string;
  adminRole: "owner" | "operator";
  userName: string;
  showToast: (msg: string) => void;
  refreshProfile: () => Promise<void>;
}

const AdminContext = createContext<AdminContextValue>({
  companyName: "CredGestão Crédito Pessoal",
  logoDataUrl: "",
  adminRole: "owner",
  userName: "Gestor (Dono)",
  showToast: () => {},
  refreshProfile: async () => {},
});

export function useAdmin() {
  return useContext(AdminContext);
}

export default function AdminLayout() {
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [checking, setChecking] = useState<boolean>(true);
  const [companyName, setCompanyName] = useState("CredGestão Crédito Pessoal");
  const [logoDataUrl, setLogoDataUrl] = useState("");
  const [adminRole, setAdminRole] = useState<"owner" | "operator">("owner");
  const [userName, setUserName] = useState("Gestor (Dono)");
  const [loginMode, setLoginMode] = useState<"owner" | "operator">("owner");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const location = useLocation();

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3400);
  }

  async function refreshProfile() {
    if (!getAdminToken()) {
      setAuthenticated(false);
      setChecking(false);
      return;
    }
    try {
      const res = await apiFetch<{
        authenticated: boolean;
        companyName: string;
        logoDataUrl?: string;
        adminRole?: "owner" | "operator";
        userName?: string;
      }>("/api/admin/me");
      setCompanyName(res.companyName || "CredGestão Crédito Pessoal");
      setLogoDataUrl(res.logoDataUrl || "");
      setAdminRole(res.adminRole === "operator" ? "operator" : "owner");
      setUserName(res.userName || "Gestor (Dono)");
      setAuthenticated(true);
    } catch {
      clearAdminToken();
      setAuthenticated(false);
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    refreshProfile();
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError("");
    setLoggingIn(true);
    try {
      const res = await apiFetch<{
        token: string;
        companyName: string;
        logoDataUrl?: string;
        adminRole?: "owner" | "operator";
        userName?: string;
      }>("/api/admin/login", {
        method: "POST",
        authMode: "none",
        body: JSON.stringify({
          email: loginMode === "operator" ? email.trim() : undefined,
          password,
        }),
      });
      setAdminToken(res.token);
      setCompanyName(res.companyName || "CredGestão Crédito Pessoal");
      setLogoDataUrl(res.logoDataUrl || "");
      setAdminRole(res.adminRole === "operator" ? "operator" : "owner");
      setUserName(res.userName || "Gestor (Dono)");
      setAuthenticated(true);
      setPassword("");
    } catch (err: any) {
      setLoginError(err.message || "Credenciais incorretas.");
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    clearAdminToken();
    setAuthenticated(false);
  }

  const { branding, activeLogo } = useBranding();
  const displayCompanyName = branding.tradeName || companyName;
  const displayLogo = activeLogo || logoDataUrl;

  if (checking) {
    return (
      <div className="auth-shell">
        <div className="auth-card" style={{ textAlign: "center" }}>
          <div className="text-secondary">Carregando painel administrativo...</div>
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="auth-split">
        <div className="auth-brand-panel">
          <Link to="/" className="flex-row">
            <BrandMark logoDataUrl={displayLogo} label={branding.brandInitials} inverse />
            <div>
              <div className="fw-700" style={{ fontSize: 18, letterSpacing: "-0.03em" }}>
                {displayCompanyName}
              </div>
              <div style={{ fontSize: 12, opacity: 0.78 }}>{branding.tagline}</div>
            </div>
          </Link>

          <div style={{ maxWidth: 440 }}>
            <h2
              style={{
                margin: "0 0 14px",
                fontSize: 38,
                fontWeight: 800,
                letterSpacing: "-0.04em",
                lineHeight: 1.08,
              }}
            >
              Controle total da sua carteira de crédito.
            </h2>
            <p style={{ margin: 0, fontSize: 15.5, color: "rgba(255,255,255,0.84)" }}>
              Analise propostas com score automático, emita contratos com assinatura SHA-256 e
              automatize cobranças via WhatsApp e PIX.
            </p>

            <div className="auth-highlight-list">
              <div className="auth-highlight-item">
                <span className="auth-highlight-dot">
                  <CheckCircle2 size={15} />
                </span>
                Score 0 a 1.000, DRE de Lucro Real e Radar Antifraude
              </div>
              <div className="auth-highlight-item">
                <span className="auth-highlight-dot">
                  <CheckCircle2 size={15} />
                </span>
                Régua WhatsApp + CRM Reativação estilo Facio
              </div>
              <div className="auth-highlight-item">
                <span className="auth-highlight-dot">
                  <CheckCircle2 size={15} />
                </span>
                Perfis Dono × Operador Blindado com comissão automática
              </div>
            </div>
          </div>

          <div style={{ fontSize: 12.5, opacity: 0.72 }}>
            {branding.legalName || displayCompanyName}
            {branding.cnpj ? ` • CNPJ ${branding.cnpj}` : ""}
          </div>
        </div>

        <div className="auth-form-panel">
          <div className="auth-card">
            <div className="flex-between" style={{ marginBottom: 20 }}>
              <div className="flex-row">
                <BrandMark logoDataUrl={displayLogo} label={branding.brandInitials} />
                <div>
                  <div className="fw-700" style={{ fontSize: 16 }}>
                    {displayCompanyName}
                  </div>
                  <div className="text-xs text-muted">Acesso administrativo</div>
                </div>
              </div>
              <ThemeToggleButton />
            </div>

            <div className="nu-sim-toggle" style={{ width: "100%", marginBottom: 18 }}>
              <button
                type="button"
                className={`nu-sim-toggle-btn ${loginMode === "owner" ? "active" : ""}`}
                style={{ flex: 1 }}
                onClick={() => {
                  setLoginMode("owner");
                  setLoginError("");
                }}
              >
                Gestor (Dono)
              </button>
              <button
                type="button"
                className={`nu-sim-toggle-btn ${loginMode === "operator" ? "active" : ""}`}
                style={{ flex: 1 }}
                onClick={() => {
                  setLoginMode("operator");
                  setLoginError("");
                }}
              >
                Operador / Cobrador
              </button>
            </div>

            <h1 style={{ margin: "0 0 6px", fontSize: 23, fontWeight: 800, letterSpacing: "-0.03em" }}>
              {loginMode === "owner" ? "Painel do Gestor (Dono)" : "Acesso da Equipe (Blindado)"}
            </h1>
            <p className="text-sm text-secondary" style={{ margin: "0 0 20px" }}>
              {loginMode === "owner"
                ? "Acesso total: Lucro Real (DRE), contratos, score, cobranças, equipe e backup."
                : "Entre com seu e-mail e senha de operador para atender pré-análises e cobranças."}
            </p>

            {loginError && (
              <div className="alert alert-danger" style={{ marginBottom: 14 }}>
                {loginError}
              </div>
            )}

            <form className="stack-md" onSubmit={handleLogin}>
              {loginMode === "operator" && (
                <div className="form-field">
                  <label className="form-label">E-mail do Operador</label>
                  <input
                    type="email"
                    className="form-input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="operador@credgestao.com.br"
                    required
                  />
                </div>
              )}
              <div className="form-field">
                <label className="form-label">
                  {loginMode === "owner" ? "Senha do Gestor" : "Senha do Operador"}
                </label>
                <input
                  type="password"
                  className="form-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  autoFocus={loginMode === "owner"}
                  required
                />
              </div>
              <button type="submit" className="btn btn-primary btn-lg" disabled={loggingIn} style={{ width: "100%" }}>
                <Lock size={15} /> {loggingIn ? "Entrando..." : "Entrar no Painel"}
              </button>
            </form>

            <div className="alert alert-info" style={{ marginTop: 18 }}>
              <span className="text-xs">
                {loginMode === "owner" ? (
                  <>
                    <strong>Primeiro acesso:</strong> senha inicial{" "}
                    <code className="mono">admin123</code>.
                  </>
                ) : (
                  <>
                    <strong>Operador Demo:</strong>{" "}
                    <code className="mono">operador@credgestao.com.br</code> / senha{" "}
                    <code className="mono">op1234</code>.
                  </>
                )}
              </span>
            </div>

            <div className="flex-between" style={{ marginTop: 18 }}>
              <Link to="/" className="text-xs text-muted" style={{ fontWeight: 600 }}>
                ← Voltar ao início
              </Link>
              <Link to="/pre-analise" className="text-xs fw-600" style={{ color: "var(--brand-primary)" }}>
                Formulário de Pré-Análise →
              </Link>
            </div>
            <DeveloperCredits variant="subtle" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <AdminContext.Provider
      value={{
        companyName: displayCompanyName,
        logoDataUrl: displayLogo,
        adminRole,
        userName,
        showToast,
        refreshProfile,
      }}
    >
      <div className="admin-shell">
        {mobileMenuOpen && (
          <div className="sidebar-backdrop" onClick={() => setMobileMenuOpen(false)} />
        )}

        <aside className={`sidebar ${mobileMenuOpen ? "open" : ""}`}>
          <div className="sidebar-brand">
            <BrandMark logoDataUrl={displayLogo} label={branding.brandInitials} />
            <div style={{ minWidth: 0 }}>
              <div className="brand-title">{displayCompanyName}</div>
              <div className="brand-sub">
                {adminRole === "operator" ? `Operador: ${userName}` : branding.tagline}
              </div>
            </div>
          </div>

          <nav className="sidebar-nav">
            <NavLink to="/admin" end className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
              <LayoutDashboard size={18} /> Visão Geral
            </NavLink>
            <NavLink
              to="/admin/pre-analises"
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              <ClipboardCheck size={18} /> Pré-Análises &amp; Relatórios
            </NavLink>
            <NavLink
              to="/admin/clientes"
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              <Users size={18} /> Clientes, Contratos &amp; Score
            </NavLink>
            <NavLink
              to="/admin/cobrancas"
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              <BellRing size={18} /> Cobranças WhatsApp
            </NavLink>
            <NavLink
              to="/admin/campanhas"
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              <Sparkles size={18} /> Reativação &amp; Ofertas
            </NavLink>
            <NavLink
              to="/admin/crescimento"
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              <ShieldAlert size={18} /> Indique, Acordos &amp; Antifraude
            </NavLink>
            {adminRole === "owner" && (
              <>
                <NavLink
                  to="/admin/financeiro"
                  className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
                >
                  <Landmark size={18} /> Lucro Real (DRE)
                </NavLink>
                <NavLink
                  to="/admin/configuracoes"
                  className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
                >
                  <Settings size={18} /> Configurações
                </NavLink>
              </>
            )}
          </nav>

          <div className="sidebar-footer">
            <Link to="/documentacao" target="_blank" className="nav-link" style={{ fontSize: 13 }}>
              <BookOpen size={16} /> Manual Interativo
            </Link>
            <Link to="/" className="nav-link" style={{ fontSize: 13 }}>
              <Home size={16} /> Ver Site Inicial
            </Link>
            <a
              href="/pre-analise"
              target="_blank"
              rel="noreferrer"
              className="nav-link"
              style={{ fontSize: 13 }}
            >
              <ExternalLink size={16} /> Ver Formulário Público
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="nav-link"
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                width: "100%",
                textAlign: "left",
                fontSize: 13,
              }}
            >
              <LogOut size={16} /> Sair do Painel
            </button>
          </div>
        </aside>

        <div className="main-area">
          <header className="topbar">
            <div className="topbar-left">
              <button
                type="button"
                className="mobile-menu-btn"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Abrir menu"
              >
                {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
              <span className="text-sm text-secondary fw-600">{displayCompanyName}</span>
              {adminRole === "operator" && (
                <span className="badge badge-info">Operador Blindado • {userName}</span>
              )}
            </div>
            <div className="flex-row">
              <ThemeToggleButton />
              <Link to="/admin/pre-analises" className="btn btn-secondary btn-sm">
                Enviar Link de Pré-Análise
              </Link>
              <Link to="/admin/cobrancas" className="btn btn-primary btn-sm">
                Régua de Cobrança
              </Link>
            </div>
          </header>

          <main className="page-content">
            <Outlet />
          </main>

          <DeveloperCredits variant="bar" />
        </div>

        {toast && <div className="toast">{toast}</div>}
      </div>
    </AdminContext.Provider>
  );
}
