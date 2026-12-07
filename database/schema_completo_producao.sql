-- =============================================================================
-- CredGestão — Estrutura Consolidada do Banco de Dados (PostgreSQL 14+)
-- Versão: Produção Limpa (13 Tabelas + 12 Índices + Configurações + Régua 6 Etapas)
-- Consolidado a partir das 6 migrações oficiais em netlify/database/migrations/
--
-- Todos os direitos reservados — Desenvolvido por: Weder F. da Silva
-- =============================================================================
-- Como usar em PostgreSQL puro / VPS / Docker / pgAdmin / DBeaver:
--   psql "$DATABASE_URL" -f database/schema_completo_producao.sql
--
-- Para popular dados fictícios de demonstração (opcional):
--   psql "$DATABASE_URL" -f database/seed_demonstracao.sql
-- =============================================================================

BEGIN;

-- 1. Configurações globais, White-Label (/master), PIX, WhatsApp, Bureau/IA e Master Auth
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Links individuais de convite para pré-análise
CREATE TABLE IF NOT EXISTS pre_analysis_invites (
  id SERIAL PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  lead_name TEXT,
  lead_phone TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pendente',
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Fichas de pré-análise (6 etapas + KYC + LGPD + Bureau + IA OCR + FIPE + Score Composto)
CREATE TABLE IF NOT EXISTS pre_analyses (
  id SERIAL PRIMARY KEY,
  protocol_code TEXT NOT NULL UNIQUE,
  invite_token TEXT,
  -- Dados pessoais
  full_name TEXT NOT NULL,
  cpf TEXT NOT NULL,
  birth_date DATE,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  cep TEXT,
  kyc_verified BOOLEAN NOT NULL DEFAULT FALSE,
  -- Informações profissionais
  work_location TEXT,
  company_name TEXT,
  profession TEXT,
  employment_time TEXT,
  employment_months INTEGER NOT NULL DEFAULT 0,
  employment_type TEXT,
  monthly_income NUMERIC(12,2) NOT NULL DEFAULT 0,
  other_income NUMERIC(12,2) NOT NULL DEFAULT 0,
  -- Situação financeira
  existing_loans TEXT,
  existing_loans_monthly NUMERIC(12,2) NOT NULL DEFAULT 0,
  existing_financing TEXT,
  existing_financing_monthly NUMERIC(12,2) NOT NULL DEFAULT 0,
  monthly_expenses NUMERIC(12,2) NOT NULL DEFAULT 0,
  stated_payment_capacity NUMERIC(12,2) NOT NULL DEFAULT 0,
  -- Garantias & Tabela FIPE
  has_vehicle BOOLEAN NOT NULL DEFAULT FALSE,
  has_property BOOLEAN NOT NULL DEFAULT FALSE,
  has_gold_or_other BOOLEAN NOT NULL DEFAULT FALSE,
  collateral_description TEXT,
  collateral_estimated_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  collateral_paid_off_and_owned BOOLEAN NOT NULL DEFAULT FALSE,
  vehicle_plate TEXT,
  vehicle_fipe_code TEXT,
  vehicle_fipe_model TEXT,
  vehicle_fipe_value NUMERIC(12,2),
  -- Finalidade e condições
  requested_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  loan_purpose TEXT,
  desired_holding_period TEXT,
  desired_payoff_months INTEGER NOT NULL DEFAULT 6,
  desired_monthly_payment NUMERIC(12,2) NOT NULL DEFAULT 0,
  preferred_modality TEXT NOT NULL DEFAULT 'amortizacao',
  -- Análise automática + Análise Real (Bureau / IA / Composto)
  preliminary_score INTEGER NOT NULL DEFAULT 0,
  suggested_limit NUMERIC(12,2) NOT NULL DEFAULT 0,
  verdict TEXT NOT NULL DEFAULT 'atencao',
  income_commitment_pct NUMERIC(6,2) NOT NULL DEFAULT 0,
  estimated_payment_capacity NUMERIC(12,2) NOT NULL DEFAULT 0,
  report_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  bureau_status TEXT NOT NULL DEFAULT 'nao_consultado',
  bureau_provider TEXT,
  bureau_score INTEGER,
  bureau_restrictions_count INTEGER NOT NULL DEFAULT 0,
  bureau_restrictions_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  bureau_checked_at TIMESTAMPTZ,
  bureau_payload JSONB,
  ai_doc_status TEXT NOT NULL DEFAULT 'nao_analisado',
  ai_verified_income NUMERIC(12,2),
  ai_doc_analysis JSONB,
  ai_analyzed_at TIMESTAMPTZ,
  composite_score INTEGER,
  -- Auditoria LGPD (Cláusula 11.5)
  lgpd_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  lgpd_accepted_at TIMESTAMPTZ,
  lgpd_ip TEXT,
  -- Workflow administrativo
  status TEXT NOT NULL DEFAULT 'nova',
  admin_notes TEXT,
  converted_client_id INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Clientes aprovados (Portal CPF + PIN, Score 0-1000 e limite manual)
CREATE TABLE IF NOT EXISTS clients (
  id SERIAL PRIMARY KEY,
  access_token TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  cpf TEXT NOT NULL UNIQUE,
  birth_date DATE,
  phone TEXT NOT NULL,
  address TEXT,
  access_pin TEXT NOT NULL,
  -- Perfil profissional e financeiro
  company_name TEXT,
  profession TEXT,
  employment_type TEXT,
  employment_months INTEGER NOT NULL DEFAULT 0,
  monthly_income NUMERIC(12,2) NOT NULL DEFAULT 0,
  other_income NUMERIC(12,2) NOT NULL DEFAULT 0,
  monthly_expenses NUMERIC(12,2) NOT NULL DEFAULT 0,
  existing_debt_payments NUMERIC(12,2) NOT NULL DEFAULT 0,
  collateral_summary TEXT,
  -- Score e Limite (0 a 1000)
  score_auto INTEGER NOT NULL DEFAULT 500,
  classification_auto TEXT NOT NULL DEFAULT 'Regular',
  suggested_limit_auto NUMERIC(12,2) NOT NULL DEFAULT 0,
  score_breakdown_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  auto_opinion TEXT,
  -- Override manual do gestor
  manual_classification TEXT,
  manual_credit_limit NUMERIC(12,2),
  manual_override_reason TEXT,
  pre_analysis_id INTEGER REFERENCES pre_analyses(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Histórico de evolução de score interno
CREATE TABLE IF NOT EXISTS score_history (
  id SERIAL PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  score INTEGER NOT NULL,
  classification TEXT NOT NULL,
  reason TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Contratos de empréstimo (Price/Amortização ou Juros Mensais + Assinatura SHA-256 + Multa/Mora)
CREATE TABLE IF NOT EXISTS contracts (
  id SERIAL PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  contract_code TEXT NOT NULL UNIQUE,
  principal_amount NUMERIC(12,2) NOT NULL,
  interest_rate_monthly NUMERIC(6,2) NOT NULL,
  modality TEXT NOT NULL DEFAULT 'amortizacao',
  term_months INTEGER NOT NULL,
  start_date DATE NOT NULL,
  first_due_date DATE NOT NULL,
  purpose TEXT,
  collateral_summary TEXT,
  status TEXT NOT NULL DEFAULT 'ativo',
  notes TEXT,
  late_fee_pct NUMERIC(6,2) NOT NULL DEFAULT 2.00,
  daily_interest_pct NUMERIC(6,4) NOT NULL DEFAULT 0.0333,
  signed_at TIMESTAMPTZ,
  signature_data_url TEXT,
  signature_ip TEXT,
  signature_user_agent TEXT,
  signature_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Parcelas dos contratos
CREATE TABLE IF NOT EXISTS installments (
  id SERIAL PRIMARY KEY,
  contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  installment_number INTEGER NOT NULL,
  due_date DATE NOT NULL,
  principal_part NUMERIC(12,2) NOT NULL DEFAULT 0,
  interest_part NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12,2) NOT NULL,
  paid_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pendente',
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Pagamentos e recibos
CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  installment_id INTEGER NOT NULL REFERENCES installments(id) ON DELETE CASCADE,
  contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  amount NUMERIC(12,2) NOT NULL,
  payment_date DATE NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'PIX',
  notes TEXT,
  receipt_code TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Cobranças PIX (EMV Bacen / Asaas / Woovi / Mercado Pago)
CREATE TABLE IF NOT EXISTS pix_charges (
  id SERIAL PRIMARY KEY,
  installment_id INTEGER NOT NULL REFERENCES installments(id) ON DELETE CASCADE,
  contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  txid TEXT NOT NULL UNIQUE,
  provider TEXT NOT NULL DEFAULT 'chave_pix',
  external_id TEXT,
  principal_due NUMERIC(12,2) NOT NULL DEFAULT 0,
  late_fee_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  late_interest_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12,2) NOT NULL,
  pix_copy_paste TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ativa',
  paid_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Metadados de documentos anexados (KYC selfie, RG/CNH, holerites, garantias)
CREATE TABLE IF NOT EXISTS documents (
  id SERIAL PRIMARY KEY,
  owner_type TEXT NOT NULL,
  owner_id INTEGER NOT NULL,
  category TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL DEFAULT 0,
  blob_key TEXT NOT NULL UNIQUE,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Régua de cobrança WhatsApp (6 etapas editáveis)
CREATE TABLE IF NOT EXISTS collection_rules (
  id SERIAL PRIMARY KEY,
  stage_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tone TEXT NOT NULL,
  min_days_overdue INTEGER NOT NULL,
  max_days_overdue INTEGER,
  message_template TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Histórico de disparos, respostas e promessas de pagamento
CREATE TABLE IF NOT EXISTS collection_logs (
  id SERIAL PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  installment_id INTEGER NOT NULL REFERENCES installments(id) ON DELETE CASCADE,
  rule_id INTEGER REFERENCES collection_rules(id) ON DELETE SET NULL,
  stage_name TEXT NOT NULL,
  tone TEXT NOT NULL,
  message_sent TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'whatsapp_link',
  delivery_status TEXT NOT NULL DEFAULT 'enviado',
  client_response TEXT,
  payment_promise_date DATE,
  payment_promise_amount NUMERIC(12,2),
  payment_promise_notes TEXT,
  pending_status TEXT NOT NULL DEFAULT 'em_aberto',
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Trilha de auditoria de consultas externas (Bureau, IA OCR, FIPE)
CREATE TABLE IF NOT EXISTS credit_checks (
  id SERIAL PRIMARY KEY,
  pre_analysis_id INTEGER REFERENCES pre_analyses(id) ON DELETE CASCADE,
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  check_type TEXT NOT NULL, -- 'bureau', 'ai_documents', 'fipe'
  provider TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'concluido',
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  score_returned INTEGER,
  summary TEXT,
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- ÍNDICES DE PERFORMANCE
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_installments_contract ON installments(contract_id);
CREATE INDEX IF NOT EXISTS idx_installments_client ON installments(client_id);
CREATE INDEX IF NOT EXISTS idx_installments_due_date ON installments(due_date);
CREATE INDEX IF NOT EXISTS idx_payments_client ON payments(client_id);
CREATE INDEX IF NOT EXISTS idx_documents_owner ON documents(owner_type, owner_id);
CREATE INDEX IF NOT EXISTS idx_collection_logs_installment ON collection_logs(installment_id);
CREATE INDEX IF NOT EXISTS idx_collection_logs_client ON collection_logs(client_id);
CREATE INDEX IF NOT EXISTS idx_score_history_client ON score_history(client_id);
CREATE INDEX IF NOT EXISTS idx_pix_charges_installment ON pix_charges(installment_id);
CREATE INDEX IF NOT EXISTS idx_pix_charges_external ON pix_charges(external_id);
CREATE INDEX IF NOT EXISTS idx_credit_checks_pre_analysis ON credit_checks(pre_analysis_id);
CREATE INDEX IF NOT EXISTS idx_credit_checks_client ON credit_checks(client_id);

-- =============================================================================
-- CONFIGURAÇÕES INICIAIS PADRÃO (PRODUÇÃO LIMPA)
-- =============================================================================
INSERT INTO app_settings (key, value) VALUES
  (
    'general',
    '{"companyName":"CredGestão Crédito Pessoal","ownerName":"Gestor de Crédito","ownerPhone":"5511999990000","defaultInterestRate":5.5,"adminPassword":"admin123"}'::jsonb
  ),
  (
    'whatsapp',
    '{"provider":"wa_link","autoEnabled":true,"evolutionUrl":"","evolutionInstance":"","evolutionApiKey":"","zapiInstance":"","zapiToken":"","zapiClientToken":"","metaPhoneNumberId":"","metaAccessToken":"","businessHoursOnly":true,"businessHoursStart":8,"businessHoursEnd":18,"blockWeekends":true}'::jsonb
  ),
  (
    'pix',
    '{"provider":"chave_pix","pixKey":"credgestao@pix.com.br","merchantName":"CREDGESTAO CREDITO","merchantCity":"SAO PAULO","defaultLateFeePct":2.0,"defaultDailyInterestPct":0.0333,"asaasApiKey":"","asaasSandbox":true,"wooviAppId":"","mercadoPagoToken":"","webhookSecret":"credgestao-pix-hook"}'::jsonb
  ),
  (
    'credit_analysis',
    '{"bureauProvider":"simulacao","asaasApiKey":"","asaasSandbox":true,"assertivaClientId":"","assertivaClientSecret":"","infosimplesToken":"","aiProvider":"gemini","geminiApiKey":"","openaiApiKey":"","autoRunOnSubmit":false,"hardRuleMaxRestrictionsValue":1500,"hardRuleMinBureauScore":350,"hardRuleMaxIncomeDivergencePct":25}'::jsonb
  ),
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
      "layoutVariant": "nufacil_split",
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

-- =============================================================================
-- RÉGUA PADRÃO DE COBRANÇA WHATSAPP (6 ETAPAS)
-- =============================================================================
INSERT INTO collection_rules (stage_key, name, tone, min_days_overdue, max_days_overdue, message_template, active, sort_order) VALUES
  (
    'antes_vencimento',
    'Antes do vencimento',
    'Lembrete amigável',
    -3,
    -1,
    'Olá {nome}! Tudo bem? Passando apenas para lembrar com carinho que a parcela nº {parcela} do seu contrato {contrato}, no valor de {valor}, vence em {vencimento}. Você pode consultar detalhes na sua área exclusiva: {link_cliente}',
    TRUE,
    1
  ),
  (
    'no_vencimento',
    'No dia do vencimento',
    'Aviso de pagamento',
    0,
    0,
    'Olá {nome}, bom dia! Hoje ({vencimento}) é o dia do vencimento da parcela nº {parcela} do contrato {contrato}, no valor de {valor}. Caso já tenha efetuado o pagamento, pode desconsiderar esta mensagem e nos enviar o comprovante. Acompanhe seu contrato em: {link_cliente}',
    TRUE,
    2
  ),
  (
    'atraso_1_5',
    '1 a 5 dias de atraso',
    'Cobrança cordial',
    1,
    5,
    'Olá {nome}, tudo bem? Identificamos que a parcela nº {parcela} ({contrato}) no valor de {valor}, com vencimento em {vencimento}, encontra-se em aberto há {dias_atraso} dia(s). Houve algum imprevisto? Me avise por aqui para mantermos seu cadastro em dia.',
    TRUE,
    3
  ),
  (
    'atraso_6_15',
    '6 a 15 dias de atraso',
    'Cobrança mais firme',
    6,
    15,
    'Olá {nome}. A parcela nº {parcela} do contrato {contrato} ({valor}), vencida em {vencimento}, já completa {dias_atraso} dias em atraso. Precisamos regularizar essa pendência o quanto antes para evitar impacto na sua pontuação e no seu limite de crédito. Quando podemos confirmar o pagamento?',
    TRUE,
    4
  ),
  (
    'atraso_16_30',
    '16 a 30 dias de atraso',
    'Cobrança séria',
    16,
    30,
    'Prezado(a) {nome}, informamos que a parcela nº {parcela} do contrato {contrato} ({valor}), vencida em {vencimento}, está com {dias_atraso} dias de atraso. Solicitamos retorno urgente ainda hoje para definição de data de quitação e regularização do seu contrato.',
    TRUE,
    5
  ),
  (
    'atraso_acima_30',
    'Acima de 30 dias de atraso',
    'Cobrança formal',
    31,
    9999,
    'NOTIFICAÇÃO FORMAL — Prezado(a) {nome}, consta em aberto a parcela nº {parcela} do contrato {contrato}, no valor de {valor}, vencida há {dias_atraso} dias ({vencimento}). Solicitamos contato imediato para regularização ou proposta formal de negociação, evitando restrição definitiva de crédito e medidas cabíveis.',
    TRUE,
    6
  )
ON CONFLICT (stage_key) DO NOTHING;

COMMIT;
