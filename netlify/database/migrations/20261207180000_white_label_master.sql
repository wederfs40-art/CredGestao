-- Forward migration: White-Label Tenant Branding, Dynamic Theme Engine (Light/Dark), and Exclusive Master Super-Admin Panel

INSERT INTO app_settings (key, value) VALUES
  (
    'branding',
    '{
      "tradeName": "CredGestão Crédito Pessoal",
      "legalName": "CredGestão Serviços Financeiros LTDA",
      "cnpj": "",
      "tagline": "Crédito Pessoal Digital",
      "brandInitials": "CG",
      "officialEmail": "",
      "officialPhone": "",
      "officialAddress": "",
      "websiteUrl": "",
      "logoDataUrl": "",
      "logoDarkDataUrl": "",
      "themePreset": "nufacil_light",
      "colorMode": "light",
      "primaryColor": "#820AD1",
      "accentColor": "#00B67A",
      "borderStyle": "pill",
      "sidebarStyle": "clean",
      "allowUserDarkToggle": true,
      "licenseStatus": "ativa",
      "suspensionMessage": "Sistema temporariamente suspenso por pendência administrativa. Entre em contato com o suporte técnico para regularização imediata.",
      "supportPhone": "5594991024289",
      "supportLabel": "Suporte Técnico CredGestão"
    }'::jsonb
  ),
  (
    'master_auth',
    '{"masterPassword":"master2026","ownersLabel":"Painel Master — Exclusivo dos Desenvolvedores"}'::jsonb
  )
ON CONFLICT (key) DO NOTHING;
