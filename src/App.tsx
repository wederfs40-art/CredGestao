import React from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Lock, MessageCircle } from "lucide-react";
import AdminLayout from "./pages/AdminLayout";
import AdminDashboardPage from "./pages/AdminDashboardPage";
import AdminPreAnalysesPage from "./pages/AdminPreAnalysesPage";
import AdminClientsPage from "./pages/AdminClientsPage";
import AdminClientDetailPage from "./pages/AdminClientDetailPage";
import AdminCollectionsPage from "./pages/AdminCollectionsPage";
import AdminCrmPage from "./pages/AdminCrmPage";
import AdminFinancePage from "./pages/AdminFinancePage";
import AdminGrowthSafetyPage from "./pages/AdminGrowthSafetyPage";
import AdminSettingsPage from "./pages/AdminSettingsPage";
import PreAnalysisPublicPage from "./pages/PreAnalysisPublicPage";
import ClientPortalPage from "./pages/ClientPortalPage";
import HomePage from "./pages/HomePage";
import MasterPanelPage from "./pages/MasterPanelPage";
import DocumentationPage from "./pages/DocumentationPage";
import { BrandingProvider, useBranding } from "./lib/theme";
import { buildWhatsAppUrl } from "./lib/api";
import DeveloperCredits from "./components/DeveloperCredits";

function AppRoutes() {
  const { branding } = useBranding();
  const location = useLocation();
  const isMasterRoute = location.pathname.startsWith("/master");

  // Contract Clause 8.4: suspended license blocks public/client routes while keeping /master open
  if (branding.licenseStatus === "suspensa" && !isMasterRoute) {
    return (
      <div className="auth-shell">
        <div className="auth-card stack-md" style={{ maxWidth: 500, textAlign: "center" }}>
          <div
            style={{
              width: 58,
              height: 58,
              borderRadius: "50%",
              background: "var(--danger-bg)",
              color: "var(--danger-text)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto",
            }}
          >
            <Lock size={26} />
          </div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>
            Acesso Temporariamente Suspenso
          </h1>
          <p className="text-secondary" style={{ margin: 0 }}>
            {branding.suspensionMessage ||
              "Sistema temporariamente suspenso por pendência administrativa."}
          </p>
          {branding.supportPhone && (
            <div>
              <a
                href={buildWhatsAppUrl(
                  branding.supportPhone,
                  `Olá! Preciso regularizar o acesso do sistema ${branding.tradeName}.`
                )}
                target="_blank"
                rel="noreferrer"
                className="btn btn-whatsapp"
              >
                <MessageCircle size={16} /> Falar com {branding.supportLabel || "Suporte Técnico"}
              </a>
            </div>
          )}
          <DeveloperCredits variant="subtle" />
        </div>
      </div>
    );
  }

  return (
    <Routes>
      {/* Exclusive Super-Admin White-Label & Theme Panel (Owners only) */}
      <Route path="/master" element={<MasterPanelPage />} />

      {/* Modern Fintech Home & Simulator */}
      <Route path="/" element={<HomePage />} />

      {/* Interactive Platform Manual & Printable White-Label PDF */}
      <Route path="/documentacao" element={<DocumentationPage />} />

      {/* Public & Individual Pre-Analysis Form */}
      <Route path="/pre-analise" element={<PreAnalysisPublicPage />} />
      <Route path="/pre-analise/:token" element={<PreAnalysisPublicPage />} />

      {/* Individual Secure Client Portal */}
      <Route path="/cliente/:token" element={<ClientPortalPage />} />

      {/* Admin Platform */}
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<AdminDashboardPage />} />
        <Route path="pre-analises" element={<AdminPreAnalysesPage />} />
        <Route path="clientes" element={<AdminClientsPage />} />
        <Route path="clientes/:id" element={<AdminClientDetailPage />} />
        <Route path="cobrancas" element={<AdminCollectionsPage />} />
        <Route path="campanhas" element={<AdminCrmPage />} />
        <Route path="financeiro" element={<AdminFinancePage />} />
        <Route path="crescimento" element={<AdminGrowthSafetyPage />} />
        <Route path="configuracoes" element={<AdminSettingsPage />} />
      </Route>

      {/* Fallback route */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrandingProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </BrandingProvider>
  );
}
