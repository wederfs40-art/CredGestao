-- Forward migration: Enterprise Suite (Referral Viral Program, Self-Service Renegotiation, Internal Antifraud Radar & Blacklist, Team RBAC & Commissions)

-- 1. Referral columns on clients and pre_analyses
ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS referral_code TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS referred_by_client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS referral_bonus_balance NUMERIC(12,2) NOT NULL DEFAULT 0;

ALTER TABLE pre_analyses
  ADD COLUMN IF NOT EXISTS referred_by_code TEXT,
  ADD COLUMN IF NOT EXISTS referred_by_client_id INTEGER,
  ADD COLUMN IF NOT EXISTS fraud_alerts_json JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 2. Referrals tracking table (Member-Get-Member)
CREATE TABLE IF NOT EXISTS referrals (
  id SERIAL PRIMARY KEY,
  referrer_client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  pre_analysis_id INTEGER REFERENCES pre_analyses(id) ON DELETE SET NULL,
  referred_client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  referral_code TEXT NOT NULL,
  referred_name TEXT NOT NULL,
  referred_cpf TEXT,
  status TEXT NOT NULL DEFAULT 'pendente', -- 'pendente' | 'convertido' | 'bonus_pago'
  bonus_amount NUMERIC(12,2) NOT NULL DEFAULT 100.00,
  limit_boost_amount NUMERIC(12,2) NOT NULL DEFAULT 500.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  converted_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_client_id);
CREATE INDEX IF NOT EXISTS idx_referrals_status ON referrals(status);

-- 3. Self-Service Renegotiations & Debt Agreements
CREATE TABLE IF NOT EXISTS renegotiations (
  id SERIAL PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  option_type TEXT NOT NULL DEFAULT 'avista_pix', -- 'avista_pix' | 'parcelado'
  original_principal NUMERIC(12,2) NOT NULL DEFAULT 0,
  original_late_charges NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount_pct NUMERIC(6,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  agreed_total NUMERIC(12,2) NOT NULL,
  down_payment_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  installments_count INTEGER NOT NULL DEFAULT 1,
  pix_copy_paste TEXT,
  status TEXT NOT NULL DEFAULT 'pendente', -- 'pendente' | 'confirmado' | 'cancelado'
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_renegotiations_client ON renegotiations(client_id);
CREATE INDEX IF NOT EXISTS idx_renegotiations_status ON renegotiations(status);

-- 4. Internal Antifraud Blacklist & Watchlist
CREATE TABLE IF NOT EXISTS fraud_blacklist (
  id SERIAL PRIMARY KEY,
  cpf TEXT,
  phone TEXT,
  full_name TEXT,
  reason TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'bloqueio', -- 'bloqueio' | 'alerta'
  created_by TEXT DEFAULT 'Gestor',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fraud_blacklist_cpf ON fraud_blacklist(cpf);
CREATE INDEX IF NOT EXISTS idx_fraud_blacklist_phone ON fraud_blacklist(phone);

-- 5. Multi-User Team Profiles (Owner vs Operator/Collector with Wallet Shielding & Commissions)
CREATE TABLE IF NOT EXISTS admin_users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'operator', -- 'owner' | 'operator'
  commission_pct NUMERIC(5,2) NOT NULL DEFAULT 3.00,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS recorded_by_user_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS recorded_by_name TEXT,
  ADD COLUMN IF NOT EXISTS commission_amount NUMERIC(12,2) NOT NULL DEFAULT 0;

-- 6. Default Enterprise Rules in app_settings
INSERT INTO app_settings (key, value) VALUES
  (
    'enterprise_rules',
    '{
      "referralEnabled": true,
      "referralMinScore": 650,
      "referralBonusAmount": 100,
      "referralLimitBoost": 500,
      "renegotiationEnabled": true,
      "renegotiationMinDaysOverdue": 5,
      "renegotiationMaxLateDiscountPct": 50,
      "renegotiationMaxInstallments": 6,
      "renegotiationMinDownPaymentPct": 25,
      "antifraudAutoBlockBlacklist": true
    }'::jsonb
  )
ON CONFLICT (key) DO NOTHING;

-- Backfill referral codes for existing demo clients
UPDATE clients SET referral_code = 'CARLOS885' WHERE cpf = '111.222.333-44' AND referral_code IS NULL;
UPDATE clients SET referral_code = 'FERNANDA725' WHERE cpf = '222.333.444-55' AND referral_code IS NULL;
UPDATE clients SET referral_code = 'BRUNO310' WHERE cpf = '333.444.555-66' AND referral_code IS NULL;

-- Sample demo operator account (disabled or ready for demo testing)
INSERT INTO admin_users (name, email, password, role, commission_pct, active) VALUES
  ('Ana Paula (Cobradora Demo)', 'operador@credgestao.com.br', 'op1234', 'operator', 3.50, TRUE)
ON CONFLICT (email) DO NOTHING;
