-- Initial schema for CredGestão Personal Loan & Credit Management Platform

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
  -- Garantias
  has_vehicle BOOLEAN NOT NULL DEFAULT FALSE,
  has_property BOOLEAN NOT NULL DEFAULT FALSE,
  has_gold_or_other BOOLEAN NOT NULL DEFAULT FALSE,
  collateral_description TEXT,
  collateral_estimated_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  collateral_paid_off_and_owned BOOLEAN NOT NULL DEFAULT FALSE,
  -- Finalidade e condições
  requested_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  loan_purpose TEXT,
  desired_holding_period TEXT,
  desired_payoff_months INTEGER NOT NULL DEFAULT 6,
  desired_monthly_payment NUMERIC(12,2) NOT NULL DEFAULT 0,
  preferred_modality TEXT NOT NULL DEFAULT 'amortizacao',
  -- Análise automática
  preliminary_score INTEGER NOT NULL DEFAULT 0,
  suggested_limit NUMERIC(12,2) NOT NULL DEFAULT 0,
  verdict TEXT NOT NULL DEFAULT 'atencao',
  income_commitment_pct NUMERIC(6,2) NOT NULL DEFAULT 0,
  estimated_payment_capacity NUMERIC(12,2) NOT NULL DEFAULT 0,
  report_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Workflow administrativo
  status TEXT NOT NULL DEFAULT 'nova',
  admin_notes TEXT,
  converted_client_id INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS score_history (
  id SERIAL PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  score INTEGER NOT NULL,
  classification TEXT NOT NULL,
  reason TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE INDEX IF NOT EXISTS idx_installments_contract ON installments(contract_id);
CREATE INDEX IF NOT EXISTS idx_installments_client ON installments(client_id);
CREATE INDEX IF NOT EXISTS idx_installments_due_date ON installments(due_date);
CREATE INDEX IF NOT EXISTS idx_payments_client ON payments(client_id);
CREATE INDEX IF NOT EXISTS idx_documents_owner ON documents(owner_type, owner_id);
CREATE INDEX IF NOT EXISTS idx_collection_logs_installment ON collection_logs(installment_id);
CREATE INDEX IF NOT EXISTS idx_collection_logs_client ON collection_logs(client_id);
CREATE INDEX IF NOT EXISTS idx_score_history_client ON score_history(client_id);
