-- Forward migration: Digital Contract Signature, Late Fee/Daily Interest, KYC/CEP, and Automatic PIX Charges

ALTER TABLE pre_analyses
  ADD COLUMN IF NOT EXISTS cep TEXT,
  ADD COLUMN IF NOT EXISTS kyc_verified BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE contracts
  ADD COLUMN IF NOT EXISTS late_fee_pct NUMERIC(6,2) NOT NULL DEFAULT 2.00,
  ADD COLUMN IF NOT EXISTS daily_interest_pct NUMERIC(6,4) NOT NULL DEFAULT 0.0333,
  ADD COLUMN IF NOT EXISTS signed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS signature_data_url TEXT,
  ADD COLUMN IF NOT EXISTS signature_ip TEXT,
  ADD COLUMN IF NOT EXISTS signature_user_agent TEXT,
  ADD COLUMN IF NOT EXISTS signature_hash TEXT;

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

CREATE INDEX IF NOT EXISTS idx_pix_charges_installment ON pix_charges(installment_id);
CREATE INDEX IF NOT EXISTS idx_pix_charges_external ON pix_charges(external_id);

INSERT INTO app_settings (key, value) VALUES
  ('pix', '{"provider":"chave_pix","pixKey":"credgestao@pix.com.br","merchantName":"CREDGESTAO CREDITO","merchantCity":"SAO PAULO","defaultLateFeePct":2.0,"defaultDailyInterestPct":0.0333,"asaasApiKey":"","asaasSandbox":true,"wooviAppId":"","mercadoPagoToken":"","webhookSecret":"credgestao-pix-hook"}'::jsonb)
ON CONFLICT (key) DO NOTHING;
