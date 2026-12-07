import React from "react";
import { useBranding } from "../lib/theme";

interface DeveloperCreditsProps {
  variant?: "bar" | "subtle" | "inverse";
  className?: string;
}

export default function DeveloperCredits({
  variant = "subtle",
  className = "",
}: DeveloperCreditsProps) {
  const { branding } = useBranding();
  const year = new Date().getFullYear();

  return (
    <div className={`dev-credits dev-credits--${variant} ${className}`.trim()}>
      <span>
        &copy; {year} <strong>{branding.tradeName || "CredGestão"}</strong> — Todos os direitos
        reservados
      </span>
      <span className="dev-credits-sep" aria-hidden="true">
        •
      </span>
      <span>
        Desenvolvido por: <strong>Weder F. da Silva</strong>
      </span>
    </div>
  );
}
