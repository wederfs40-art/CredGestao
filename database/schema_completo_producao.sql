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
  email TEXT,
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
  -- Indicação Viral & Radar Antifraude Interno
  referred_by_code TEXT,
  referred_by_client_id INTEGER,
  fraud_alerts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Workflow administrativo
  status TEXT NOT NULL DEFAULT 'nova',
  admin_notes TEXT,
  converted_client_id INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Clientes aprovados (Portal CPF + PIN, Score 0-1000, limite manual e Indique e Ganhe)
CREATE TABLE IF NOT EXISTS clients (
  id SERIAL PRIMARY KEY,
  access_token TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  cpf TEXT NOT NULL UNIQUE,
  birth_date DATE,
  phone TEXT NOT NULL,
  email TEXT,
  address TEXT,
  access_pin TEXT NOT NULL,
  referral_code TEXT UNIQUE,
  referred_by_client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  referral_bonus_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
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
  signature_platform TEXT,
  signature_device TEXT,
  disbursed_at TIMESTAMPTZ,
  disbursement_method TEXT NOT NULL DEFAULT 'PIX',
  disbursement_bank TEXT,
  disbursement_agency TEXT,
  disbursement_account TEXT,
  disbursement_account_type TEXT DEFAULT 'Conta Corrente',
  disbursement_pix_key TEXT,
  disbursement_auth_code TEXT,
  disbursement_origin_bank TEXT,
  disbursement_origin_account TEXT,
  disbursement_notified_at TIMESTAMPTZ,
  authorization_term_code TEXT,
  authorization_term_hash TEXT,
  payment_authorization_mode TEXT NOT NULL DEFAULT 'PIX',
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

-- 14. Campanhas CRM de Reativação & Ofertas Pré-Aprovadas (Gatilhos Psicológicos)
CREATE TABLE IF NOT EXISTS crm_campaigns (
  id SERIAL PRIMARY KEY,
  trigger_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  trigger_type TEXT NOT NULL,
  psychological_trigger TEXT NOT NULL,
  min_days_inactive INTEGER NOT NULL DEFAULT 15,
  min_score INTEGER NOT NULL DEFAULT 600,
  email_subject TEXT NOT NULL,
  email_headline TEXT NOT NULL,
  email_body TEXT NOT NULL,
  email_cta_label TEXT NOT NULL DEFAULT 'Acessar minha oferta',
  whatsapp_template TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Histórico de disparos CRM (E-mail HTML + WhatsApp) e controle anti-spam
CREATE TABLE IF NOT EXISTS crm_dispatches (
  id SERIAL PRIMARY KEY,
  campaign_id INTEGER REFERENCES crm_campaigns(id) ON DELETE SET NULL,
  trigger_key TEXT NOT NULL,
  target_type TEXT NOT NULL,
  client_id INTEGER REFERENCES clients(id) ON DELETE CASCADE,
  pre_analysis_id INTEGER REFERENCES pre_analyses(id) ON DELETE CASCADE,
  recipient_name TEXT NOT NULL,
  recipient_phone TEXT,
  recipient_email TEXT,
  offer_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  channel TEXT NOT NULL DEFAULT 'whatsapp',
  delivery_status TEXT NOT NULL DEFAULT 'enviado',
  subject_sent TEXT,
  message_sent TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Programa Viral "Indique e Ganhe" (Member-Get-Member)
CREATE TABLE IF NOT EXISTS referrals (
  id SERIAL PRIMARY KEY,
  referrer_client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  pre_analysis_id INTEGER REFERENCES pre_analyses(id) ON DELETE SET NULL,
  referred_client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  referral_code TEXT NOT NULL,
  referred_name TEXT NOT NULL,
  referred_cpf TEXT,
  status TEXT NOT NULL DEFAULT 'pendente',
  bonus_amount NUMERIC(12,2) NOT NULL DEFAULT 100.00,
  limit_boost_amount NUMERIC(12,2) NOT NULL DEFAULT 500.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  converted_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ
);

-- 17. Acordos & Renegociações Self-Service no Portal (PIX)
CREATE TABLE IF NOT EXISTS renegotiations (
  id SERIAL PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  option_type TEXT NOT NULL DEFAULT 'avista_pix',
  original_principal NUMERIC(12,2) NOT NULL DEFAULT 0,
  original_late_charges NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount_pct NUMERIC(6,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  agreed_total NUMERIC(12,2) NOT NULL,
  down_payment_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  installments_count INTEGER NOT NULL DEFAULT 1,
  pix_copy_paste TEXT,
  status TEXT NOT NULL DEFAULT 'pendente',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmed_at TIMESTAMPTZ
);

-- 18. Lista Restritiva Interna & Radar Antifraude
CREATE TABLE IF NOT EXISTS fraud_blacklist (
  id SERIAL PRIMARY KEY,
  cpf TEXT,
  phone TEXT,
  full_name TEXT,
  reason TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'bloqueio',
  created_by TEXT DEFAULT 'Gestor',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. Perfis de Equipe (Dono vs Operador/Cobrador Blindado) & Comissões
CREATE TABLE IF NOT EXISTS admin_users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'operator',
  commission_pct NUMERIC(5,2) NOT NULL DEFAULT 3.00,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS recorded_by_user_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS recorded_by_name TEXT,
  ADD COLUMN IF NOT EXISTS commission_amount NUMERIC(12,2) NOT NULL DEFAULT 0;

-- =============================================================================
-- ÍNDICES DE PERFORMANCE (21)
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
CREATE INDEX IF NOT EXISTS idx_crm_dispatches_client ON crm_dispatches(client_id);
CREATE INDEX IF NOT EXISTS idx_crm_dispatches_pre ON crm_dispatches(pre_analysis_id);
CREATE INDEX IF NOT EXISTS idx_crm_dispatches_sent ON crm_dispatches(sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_client_id);
CREATE INDEX IF NOT EXISTS idx_referrals_status ON referrals(status);
CREATE INDEX IF NOT EXISTS idx_renegotiations_client ON renegotiations(client_id);
CREATE INDEX IF NOT EXISTS idx_renegotiations_status ON renegotiations(status);
CREATE INDEX IF NOT EXISTS idx_fraud_blacklist_cpf ON fraud_blacklist(cpf);
CREATE INDEX IF NOT EXISTS idx_fraud_blacklist_phone ON fraud_blacklist(phone);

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
  ),
  (
    'email_provider',
    '{"provider":"preview_only","fromName":"","fromEmail":"","replyTo":"","resendApiKey":"","brevoApiKey":"","webhookUrl":"","webhookSecret":"","cooldownDays":15,"autoEnabled":false}'::jsonb
  ),
  (
    'enterprise_rules',
    '{"referralEnabled":true,"referralMinScore":650,"referralBonusAmount":100,"referralLimitBoost":500,"renegotiationEnabled":true,"renegotiationMinDaysOverdue":5,"renegotiationMaxLateDiscountPct":50,"renegotiationMaxInstallments":6,"renegotiationMinDownPaymentPct":25,"antifraudAutoBlockBlacklist":true}'::jsonb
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

-- =============================================================================
-- 5 CAMPANHAS CRM CRIATIVAS COM GATILHOS PSICOLÓGICOS (E-MAIL FACIO + WHATSAPP)
-- =============================================================================
INSERT INTO crm_campaigns (
  trigger_key, name, trigger_type, psychological_trigger,
  min_days_inactive, min_score,
  email_subject, email_headline, email_body, email_cta_label, whatsapp_template, active, sort_order
) VALUES
  (
    'inatividade_bom_pagador',
    'Alerta de Inatividade (Estilo Facio)',
    'inactivity',
    'Aversão à Perda + Urgência',
    15,
    600,
    '🚨 Alerta de inatividade: {primeiro_nome}, sua oferta de {oferta} pode expirar',
    'Alerta de inatividade 🚨',
    'Vimos que você ainda não usou suas ofertas na {empresa}. Não fique sujeito a ficar sem elas por falta de uso. Você tem {oferta} disponíveis no seu perfil — clique no botão abaixo e confira agora!',
    'Garantir minha oferta',
    '🚨 *Alerta de inatividade — {empresa}*\n\nOi {primeiro_nome}, tudo bem? Passando rápido para avisar: vimos que você ainda não utilizou a oferta pré-aprovada de *{oferta}* liberada no seu cadastro.\n\nNão fique sujeito a perder essa condição por falta de uso! Se precisar de reforço no PIX hoje mesmo, é só tocar no seu link exclusivo:\n{link}',
    TRUE,
    1
  ),
  (
    'renovacao_70',
    'Mérito de Bom Pagador (Renovação)',
    'renewal',
    'Reconhecimento + Recompensa Imediata',
    0,
    620,
    '🏆 {primeiro_nome}, sua pontualidade liberou {oferta} extras na hora!',
    'Você desbloqueou uma condição VIP 🏆',
    'Clientes pontuais como você são prioridade na {empresa}. Como você já quitou a maior parte do seu contrato em dia, liberamos {oferta} de margem pré-aprovada para renovação imediata via PIX, sem nova burocracia.',
    'Simular minha renovação',
    '🏆 *Parabéns pela pontualidade, {primeiro_nome}!*\n\nAqui na *{empresa}*, quem paga em dia sempre sai na frente. Como você já quitou a maior parte do seu contrato sem atrasos, seu cadastro desbloqueou *{oferta}* de margem VIP para renovação rápida no PIX.\n\nQuer simular em 30 segundos? Acesse:\n{link}',
    TRUE,
    2
  ),
  (
    'oferta_pre_aprovada',
    'Reserva de Limite Expirando (Pré-Análise)',
    'abandoned_approval',
    'Escassez de Prazo + Compromisso',
    2,
    550,
    '⏳ {primeiro_nome}, sua reserva de {oferta} vence em breve',
    'Seu limite reservado está esperando ⏳',
    'Sua análise na {empresa} foi aprovada e deixamos {oferta} reservados no seu CPF, mas ainda não recebemos sua confirmação final. Clique abaixo antes que a reserva volte para a fila geral de análise.',
    'Confirmar minha reserva',
    '⏳ *{primeiro_nome}, sua reserva está quase expirando!*\n\nSua análise na *{empresa}* foi aprovada e deixamos *{oferta}* reservados para você, mas a reserva sai da fila em breve se não houver confirmação.\n\nQuer finalizar hoje e receber via PIX? Me responda por aqui ou toque no link:\n{link}',
    TRUE,
    3
  ),
  (
    'aumento_limite_score',
    'Novo Patamar de Crédito (Score VIP)',
    'score_upgrade',
    'Status + Ancoragem Positiva',
    7,
    750,
    '🚀 {primeiro_nome}, seu Score {score} liberou um novo patamar de {oferta}',
    'Seu perfil subiu de nível 🚀',
    'Excelente notícia! Com Score interno de {score}/1.000 ({classificacao}), você entrou para a faixa preferencial da {empresa}. Seu limite de {oferta} já está pré-liberado com atendimento prioritário.',
    'Ver meu novo limite',
    '🚀 *Notícia boa, {primeiro_nome}!*\n\nSeu Score interno na *{empresa}* chegou a *{score}/1.000 ({classificacao})*! Por isso você subiu para a nossa faixa preferencial com até *{oferta}* pré-liberados.\n\nConfira seu limite atualizado no portal:\n{link}',
    TRUE,
    4
  ),
  (
    'vip_recall',
    'Condição Relâmpago PIX na Hora',
    'vip_recall',
    'Curiosidade + Conveniência Instantânea',
    30,
    600,
    '⚡ {primeiro_nome}, deixamos uma condição especial separada no seu CPF',
    'Oferta especial separada para você ⚡',
    'Precisando reforçar o caixa ou realizar um plano este mês? Como cliente cadastrado na {empresa}, você não precisa preencher tudo de novo: até {oferta} podem cair no seu PIX hoje.',
    'Ver condição no PIX',
    '⚡ *Oi {primeiro_nome}! Passando com uma vantagem exclusiva da {empresa}:*\n\nComo seu cadastro já está verificado com a gente, você tem fila zero e *{oferta}* pré-disponíveis para liberar no PIX ainda hoje, sem preencher ficha do zero.\n\nToque para conferir:\n{link}',
    TRUE,
    5
  )
ON CONFLICT (trigger_key) DO NOTHING;

COMMIT;
