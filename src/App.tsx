import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AdminLayout from "./pages/AdminLayout";
import AdminDashboardPage from "./pages/AdminDashboardPage";
import AdminPreAnalysesPage from "./pages/AdminPreAnalysesPage";
import AdminClientsPage from "./pages/AdminClientsPage";
import AdminClientDetailPage from "./pages/AdminClientDetailPage";
import AdminCollectionsPage from "./pages/AdminCollectionsPage";
import AdminSettingsPage from "./pages/AdminSettingsPage";
import PreAnalysisPublicPage from "./pages/PreAnalysisPublicPage";
import ClientPortalPage from "./pages/ClientPortalPage";
import HomePage from "./pages/HomePage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Modern Fintech Home & Simulator */}
        <Route path="/" element={<HomePage />} />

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
          <Route path="configuracoes" element={<AdminSettingsPage />} />
        </Route>

        {/* Fallback route */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
