import React from "react";
import { Moon, Sun } from "lucide-react";
import { useBranding } from "../lib/theme";

export default function ThemeToggleButton({ inverse = false }: { inverse?: boolean }) {
  const { branding, effectiveMode, toggleUserMode } = useBranding();
  if (!branding.allowUserDarkToggle) return null;

  return (
    <button
      type="button"
      onClick={toggleUserMode}
      className={inverse ? "portal-eye-btn" : "btn btn-ghost btn-sm"}
      aria-label={effectiveMode === "dark" ? "Ativar modo claro" : "Ativar modo escuro"}
      title={effectiveMode === "dark" ? "Ativar modo claro" : "Ativar modo escuro"}
      style={inverse ? undefined : { padding: "7px 10px" }}
    >
      {effectiveMode === "dark" ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}
