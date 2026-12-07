import React, { useEffect, useState } from "react";
import { Download, Smartphone, X } from "lucide-react";

export default function PwaInstallBanner({ compact = false }: { compact?: boolean }) {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isIos, setIsIos] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true;
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIos(/iphone|ipad|ipod/.test(ua));

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  if (isStandalone || dismissed) return null;

  async function handleInstall() {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  }

  return (
    <div
      className="card"
      style={{
        padding: compact ? "12px 14px" : "14px 18px",
        background: "var(--brand-soft)",
        borderColor: "var(--brand-soft-border)",
      }}
    >
      <div className="flex-between flex-wrap">
        <div className="flex-row" style={{ gap: 12 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: "var(--brand-primary)",
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <Smartphone size={18} />
          </div>
          <div>
            <div className="fw-700 text-sm" style={{ color: "var(--brand-primary)" }}>
              Instale como Aplicativo no seu Celular (PWA)
            </div>
            <div className="text-xs text-secondary">
              {deferredPrompt
                ? "Acesso rápido direto da tela inicial com carregamento instantâneo."
                : isIos
                ? 'No iPhone/iPad: toque em Compartilhar e escolha "Adicionar à Tela de Início".'
                : 'No Chrome/Edge: abra o menu do navegador (⋮) e toque em "Instalar aplicativo" ou "Adicionar à tela inicial".'}
            </div>
          </div>
        </div>
        <div className="flex-row">
          {deferredPrompt && (
            <button type="button" className="btn btn-primary btn-sm" onClick={handleInstall}>
              <Download size={14} /> Instalar App
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setDismissed(true)}
            aria-label="Dispensar"
          >
            <X size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
