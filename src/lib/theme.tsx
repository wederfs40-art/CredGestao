import React, { createContext, useContext, useEffect, useState } from "react";
import { apiFetch } from "./api";

export type LayoutVariant =
  | "nufacil_split"
  | "banco_editorial"
  | "fintech_compact"
  | "private_executive"
  | "app_modern";

export interface LayoutOption {
  id: LayoutVariant;
  name: string;
  tag: string;
  description: string;
  homeSummary: string;
  adminSummary: string;
}

export const LAYOUT_VARIANTS: LayoutOption[] = [
  {
    id: "nufacil_split",
    name: "1. NuFácil Clássico",
    tag: "Split + Sidebar",
    description: "Hero em 2 colunas com simulador à direita e painel administrativo clássico.",
    homeSummary: "Texto à esquerda + Simulador flutuante à direita",
    adminSummary: "Sidebar fixa à esquerda + topbar limpa",
  },
  {
    id: "banco_editorial",
    name: "2. Editorial Full-Banner",
    tag: "Banner + Top Nav",
    description: "Hero impactante na cor da marca em tela cheia e painel SaaS com menu superior horizontal.",
    homeSummary: "Banner colorido centralizado + simulador sobreposto",
    adminSummary: "Menu superior horizontal (sem sidebar lateral)",
  },
  {
    id: "fintech_compact",
    name: "3. Conversão Direta",
    tag: "Simulador Full + Compacto",
    description: "Foco imediato em simulação centralizada estilo Fácil.com.br com barra lateral estreita.",
    homeSummary: "Simulador em destaque central + passos compactos",
    adminSummary: "Sidebar compacta com foco total no conteúdo",
  },
  {
    id: "private_executive",
    name: "4. Private Executivo",
    tag: "Invertido + Sidebar Direita",
    description: "Arquitetura diferenciada com simulador à esquerda na Home e sidebar à direita no painel.",
    homeSummary: "Simulador à esquerda + vitrine editorial à direita",
    adminSummary: "Sidebar executiva à direita + área principal à esquerda",
  },
  {
    id: "app_modern",
    name: "5. Super-App Flutuante",
    tag: "Cards Flutuantes",
    description: "Visual moderno estilo aplicativo nativo com navbar pill e sidebar flutuante em card.",
    homeSummary: "Navbar flutuante + hero em container arredondado",
    adminSummary: "Sidebar flutuante em card destacado + topbar leve",
  },
];

export interface TenantBranding {
  tradeName: string;
  legalName: string;
  cnpj: string;
  tagline: string;
  brandInitials: string;
  officialEmail: string;
  officialPhone: string;
  officialAddress: string;
  websiteUrl: string;
  logoDataUrl: string;
  logoDarkDataUrl: string;
  themePreset: string;
  layoutVariant: LayoutVariant;
  colorMode: "light" | "dark";
  primaryColor: string;
  accentColor: string;
  borderStyle: "pill" | "modern" | "corporate";
  sidebarStyle: "clean" | "branded";
  allowUserDarkToggle: boolean;
  licenseStatus: "ativa" | "suspensa";
  suspensionMessage: string;
  supportPhone: string;
  supportLabel: string;
  privacyPolicyText: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  colorMode: "light" | "dark";
  primaryColor: string;
  accentColor: string;
  borderStyle: "pill" | "modern" | "corporate";
  sidebarStyle: "clean" | "branded";
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "nufacil_light",
    name: "NuFácil Claro",
    description: "Roxo vibrante + menta positivo sobre fundo claro (Nubank × Fácil)",
    colorMode: "light",
    primaryColor: "#820AD1",
    accentColor: "#00B67A",
    borderStyle: "pill",
    sidebarStyle: "clean",
  },
  {
    id: "nufacil_dark",
    name: "NuFácil Dark",
    description: "Modo escuro OLED sofisticado com roxo luminoso e verde menta",
    colorMode: "dark",
    primaryColor: "#9D4EDD",
    accentColor: "#10B981",
    borderStyle: "pill",
    sidebarStyle: "clean",
  },
  {
    id: "ocean_blue",
    name: "Banco Digital Azul",
    description: "Azul royal confiável com ciano moderno e layout limpo",
    colorMode: "light",
    primaryColor: "#0052FF",
    accentColor: "#00A878",
    borderStyle: "modern",
    sidebarStyle: "clean",
  },
  {
    id: "emerald_private",
    name: "Esmeralda Private",
    description: "Verde bancário tradicional com sidebar institucional colorida",
    colorMode: "light",
    primaryColor: "#0E6245",
    accentColor: "#16A34A",
    borderStyle: "modern",
    sidebarStyle: "branded",
  },
  {
    id: "obsidian_gold_dark",
    name: "Black Private Dark",
    description: "Tema escuro premium com destaque dourado e alto contraste",
    colorMode: "dark",
    primaryColor: "#D4A13E",
    accentColor: "#10B981",
    borderStyle: "corporate",
    sidebarStyle: "clean",
  },
  {
    id: "coral_fintech",
    name: "Coral Dinâmico",
    description: "Coral energético estilo neobank jovem com botões arredondados",
    colorMode: "light",
    primaryColor: "#E11D48",
    accentColor: "#0D9488",
    borderStyle: "pill",
    sidebarStyle: "clean",
  },
];

export const DEFAULT_TENANT_BRANDING: TenantBranding = {
  tradeName: "CredGestão Crédito Pessoal",
  legalName: "CredGestão Serviços Financeiros LTDA",
  cnpj: "",
  tagline: "Crédito Pessoal Digital",
  brandInitials: "CG",
  officialEmail: "",
  officialPhone: "",
  officialAddress: "",
  websiteUrl: "",
  logoDataUrl: "",
  logoDarkDataUrl: "",
  themePreset: "nufacil_light",
  layoutVariant: "nufacil_split",
  colorMode: "light",
  primaryColor: "#820AD1",
  accentColor: "#00B67A",
  borderStyle: "pill",
  sidebarStyle: "clean",
  allowUserDarkToggle: true,
  licenseStatus: "ativa",
  suspensionMessage:
    "Sistema temporariamente suspenso por pendência administrativa. Entre em contato com o suporte técnico para regularização imediata.",
  supportPhone: "5594991024289",
  supportLabel: "Suporte Técnico CredGestão",
  privacyPolicyText: "",
};

const CACHE_KEY = "credgestao_branding_cache_v1";
const USER_MODE_KEY = "credgestao_user_color_mode";

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "");
  const num = parseInt(clean.length === 6 ? clean : "820AD1", 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function shadeHex(hex: string, factor: number): string {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const nr = factor < 0 ? r * (1 + factor) : r + (255 - r) * factor;
  const ng = factor < 0 ? g * (1 + factor) : g + (255 - g) * factor;
  const nb = factor < 0 ? b * (1 + factor) : b + (255 - b) * factor;
  return `#${[clamp(nr), clamp(ng), clamp(nb)]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("")}`;
}

export function applyThemeToDocument(
  branding: TenantBranding,
  effectiveMode: "light" | "dark"
) {
  const root = document.documentElement;
  const primary = branding.primaryColor || "#820AD1";
  const accent = branding.accentColor || "#00B67A";
  const pRgb = hexToRgb(primary);
  const aRgb = hexToRgb(accent);

  root.setAttribute("data-theme", effectiveMode);
  root.setAttribute("data-layout", branding.layoutVariant || "nufacil_split");
  root.setAttribute("data-radius", branding.borderStyle || "pill");
  root.setAttribute("data-sidebar", branding.sidebarStyle || "clean");

  root.style.setProperty("--brand-primary", primary);
  root.style.setProperty("--brand-primary-hover", shadeHex(primary, -0.16));
  root.style.setProperty("--brand-deep", shadeHex(primary, -0.42));
  root.style.setProperty("--brand-accent", shadeHex(primary, 0.14));
  root.style.setProperty("--brand-primary-rgb", `${pRgb.r}, ${pRgb.g}, ${pRgb.b}`);
  root.style.setProperty("--brand-mint", accent);
  root.style.setProperty("--brand-mint-hover", shadeHex(accent, -0.15));
  root.style.setProperty("--brand-mint-rgb", `${aRgb.r}, ${aRgb.g}, ${aRgb.b}`);

  if (effectiveMode === "dark") {
    root.style.setProperty("--brand-soft", `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.18)`);
    root.style.setProperty("--brand-soft-border", `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.38)`);
    root.style.setProperty("--brand-mint-soft", `rgba(${aRgb.r}, ${aRgb.g}, ${aRgb.b}, 0.16)`);
    root.style.setProperty("--bg-sidebar-hover", `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.14)`);
    root.style.setProperty("--bg-sidebar-active", `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.22)`);
  } else {
    root.style.setProperty("--brand-soft", `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.09)`);
    root.style.setProperty("--brand-soft-border", `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.28)`);
    root.style.setProperty("--brand-mint-soft", `rgba(${aRgb.r}, ${aRgb.g}, ${aRgb.b}, 0.12)`);
    root.style.setProperty("--bg-sidebar-hover", `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.06)`);
    root.style.setProperty("--bg-sidebar-active", `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.12)`);
  }

  root.style.setProperty("--shadow-purple", `0 12px 28px rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.26)`);
  root.style.setProperty("--shadow-mint", `0 10px 24px rgba(${aRgb.r}, ${aRgb.g}, ${aRgb.b}, 0.24)`);

  // Update document title & theme-color meta tag
  if (branding.tradeName) {
    document.title = `${branding.tradeName} — ${branding.tagline || "Gestão de Crédito Pessoal"}`;
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", effectiveMode === "dark" ? "#0E0E13" : primary);
  }
}

interface BrandingContextValue {
  branding: TenantBranding;
  effectiveMode: "light" | "dark";
  activeLogo: string;
  toggleUserMode: () => void;
  setBrandingLocal: (next: TenantBranding) => void;
  refreshBranding: () => Promise<void>;
}

const BrandingContext = createContext<BrandingContextValue>({
  branding: DEFAULT_TENANT_BRANDING,
  effectiveMode: "light",
  activeLogo: "",
  toggleUserMode: () => {},
  setBrandingLocal: () => {},
  refreshBranding: async () => {},
});

export function useBranding() {
  return useContext(BrandingContext);
}

export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const [branding, setBranding] = useState<TenantBranding>(() => {
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) return { ...DEFAULT_TENANT_BRANDING, ...JSON.parse(cached) };
    } catch {
      // ignore cache errors
    }
    return DEFAULT_TENANT_BRANDING;
  });

  const [userOverrideMode, setUserOverrideMode] = useState<"light" | "dark" | null>(() => {
    const saved = localStorage.getItem(USER_MODE_KEY);
    return saved === "dark" || saved === "light" ? saved : null;
  });

  const effectiveMode: "light" | "dark" =
    branding.allowUserDarkToggle && userOverrideMode ? userOverrideMode : branding.colorMode;

  const activeLogo =
    effectiveMode === "dark" && branding.logoDarkDataUrl
      ? branding.logoDarkDataUrl
      : branding.logoDataUrl;

  useEffect(() => {
    applyThemeToDocument(branding, effectiveMode);
  }, [branding, effectiveMode]);

  async function refreshBranding() {
    try {
      const res = await apiFetch<{ branding: TenantBranding }>("/api/public/branding", {
        authMode: "none",
      });
      if (res.branding) {
        const merged = { ...DEFAULT_TENANT_BRANDING, ...res.branding };
        setBranding(merged);
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(merged));
        } catch {
          // ignore quota error
        }
      }
    } catch {
      // keep default/cached branding
    }
  }

  useEffect(() => {
    refreshBranding();
  }, []);

  function setBrandingLocal(next: TenantBranding) {
    setBranding(next);
    setUserOverrideMode(null);
    localStorage.removeItem(USER_MODE_KEY);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota error
    }
  }

  function toggleUserMode() {
    const next: "light" | "dark" = effectiveMode === "dark" ? "light" : "dark";
    setUserOverrideMode(next);
    localStorage.setItem(USER_MODE_KEY, next);
  }

  return (
    <BrandingContext.Provider
      value={{
        branding,
        effectiveMode,
        activeLogo,
        toggleUserMode,
        setBrandingLocal,
        refreshBranding,
      }}
    >
      {children}
    </BrandingContext.Provider>
  );
}
