import React, { createContext, useContext, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  BellRing,
  ClipboardCheck,
  ExternalLink,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from "lucide-react";
import { apiFetch, clearAdminToken, getAdminToken, setAdminToken } from "../lib/api";

interface AdminContextValue {
  companyName: string;
  showToast: (msg: string) => void;
  refreshProfile: () => Promise<void>;
}

const AdminContext = createContext<AdminContextValue>({
  companyName: "CredGestão Crédito Pessoal",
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
      const res = await apiFetch<{ authenticated: boolean; companyName: string }>("/api/admin/me");
      setCompanyName(res.companyName || "CredGestão Crédito Pessoal");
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
      const res = await apiFetch<{ token: string; companyName: string }>("/api/admin/login", {
        method: "POST",
        authMode: "none",
        body: JSON.stringify({ password }),
      });
      setAdminToken(res.token);
      setCompanyName(res.companyName || "CredGestão Crédito Pessoal");
      setAuthenticated(true);
      setPassword("");
    } catch (err: any) {
      setLoginError(err.message || "Senha incorreta.");
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    clearAdminToken();
    setAuthenticated(false);
  }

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
      <div className="auth-shell">
        <div className="auth-card">
          <div className="flex-row" style={{ marginBottom: 22 }}>
            <div className="brand-mark">CG</div>
            <div>
              <div className="fw-700" style={{ fontSize: 16 }}>
                CredGestão
              </div>
              <div className="text-xs text-muted">Plataforma de Gestão de Crédito Pessoal</div>
            </div>
          </div>

          <h1 style={{ margin: "0 0 6px", fontSize: 22, fontWeight: 800 }}>
            Painel Administrativo
          </h1>
          <p className="text-sm text-secondary" style={{ margin: "0 0 20px" }}>
            Digite sua senha de gestor para acessar pré-análises, clientes, score, contratos e
            régua de cobrança.
          </p>

          {loginError && (
            <div className="alert alert-danger" style={{ marginBottom: 14 }}>
              {loginError}
            </div>
          )}

          <form className="stack-md" onSubmit={handleLogin}>
            <div className="form-field">
              <label className="form-label">Senha do Gestor</label>
              <input
                type="password"
                className="form-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite sua senha"
                autoFocus
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={loggingIn}>
              <Lock size={15} /> {loggingIn ? "Entrando..." : "Entrar no Painel"}
            </button>
          </form>

          <div className="alert alert-info" style={{ marginTop: 18 }}>
            <span className="text-xs">
              <strong>Primeiro acesso:</strong> a senha inicial é <code className="mono">admin123</code>.
              Você pode alterá-la em <em>Configurações</em> após entrar.
            </span>
          </div>

          <div style={{ marginTop: 16, textAlign: "center" }}>
            <Link to="/pre-analise" className="text-xs text-muted" style={{ textDecoration: "underline" }}>
              Abrir Formulário Público de Pré-Análise →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AdminContext.Provider value={{ companyName, showToast, refreshProfile }}>
      <div className="admin-shell">
        {mobileMenuOpen && (
          <div className="sidebar-backdrop" onClick={() => setMobileMenuOpen(false)} />
        )}

        <aside className={`sidebar ${mobileMenuOpen ? "open" : ""}`}>
          <div className="sidebar-brand">
            <div className="brand-mark">CG</div>
            <div style={{ minWidth: 0 }}>
              <div className="brand-title">{companyName}</div>
              <div className="brand-sub">Gestão de Crédito Pessoal</div>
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
              <ClipboardCheck size={18} /> Pré-Análises & Relatórios
            </NavLink>
            <NavLink
              to="/admin/clientes"
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              <Users size={18} /> Clientes, Contratos & Score
            </NavLink>
            <NavLink
              to="/admin/cobrancas"
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              <BellRing size={18} /> Cobranças WhatsApp
            </NavLink>
            <NavLink
              to="/admin/configuracoes"
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              <Settings size={18} /> Configurações
            </NavLink>
          </nav>

          <div className="sidebar-footer">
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
              <span className="text-sm text-secondary fw-600">{companyName}</span>
            </div>
            <div className="flex-row">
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
        </div>

        {toast && <div className="toast">{toast}</div>}
      </div>
    </AdminContext.Provider>
  );
}
