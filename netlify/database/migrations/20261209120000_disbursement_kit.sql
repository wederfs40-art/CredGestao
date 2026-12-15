-- Migration 9: Disbursement PIX Proof (QI Tech style), Authorization Term & Forensic Signature Metadata
ALTER TABLE contracts
  ADD COLUMN IF NOT EXISTS disbursed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS disbursement_method TEXT NOT NULL DEFAULT 'PIX',
  ADD COLUMN IF NOT EXISTS disbursement_bank TEXT,
  ADD COLUMN IF NOT EXISTS disbursement_agency TEXT,
  ADD COLUMN IF NOT EXISTS disbursement_account TEXT,
  ADD COLUMN IF NOT EXISTS disbursement_account_type TEXT DEFAULT 'Conta Corrente',
  ADD COLUMN IF NOT EXISTS disbursement_pix_key TEXT,
  ADD COLUMN IF NOT EXISTS disbursement_auth_code TEXT,
  ADD COLUMN IF NOT EXISTS disbursement_origin_bank TEXT,
  ADD COLUMN IF NOT EXISTS disbursement_origin_account TEXT,
  ADD COLUMN IF NOT EXISTS disbursement_notified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS authorization_term_code TEXT,
  ADD COLUMN IF NOT EXISTS authorization_term_hash TEXT,
  ADD COLUMN IF NOT EXISTS payment_authorization_mode TEXT NOT NULL DEFAULT 'PIX',
  ADD COLUMN IF NOT EXISTS signature_platform TEXT,
  ADD COLUMN IF NOT EXISTS signature_device TEXT;

-- Populate sample disbursement metadata for existing active demo contract CTR-2026-001 if present
UPDATE contracts
SET
  disbursed_at = COALESCE(disbursed_at, created_at + INTERVAL '5 minutes'),
  disbursement_method = COALESCE(NULLIF(disbursement_method, ''), 'PIX'),
  disbursement_bank = COALESCE(disbursement_bank, 'ITAÚ UNIBANCO S.A. (341)'),
  disbursement_agency = COALESCE(disbursement_agency, '0342'),
  disbursement_account = COALESCE(disbursement_account, '44812-9'),
  disbursement_account_type = COALESCE(disbursement_account_type, 'Conta Corrente'),
  disbursement_auth_code = COALESCE(disbursement_auth_code, '5c07978e-15e3-4ab3-95af-73f17f95d613'),
  disbursement_origin_bank = COALESCE(disbursement_origin_bank, 'Conta de Pagamento CredGestão'),
  disbursement_origin_account = COALESCE(disbursement_origin_account, 'Ag 0001 • Cc 9900217-1'),
  authorization_term_code = COALESCE(authorization_term_code, 'TERM-' || contract_code),
  authorization_term_hash = COALESCE(authorization_term_hash, '7B868B438E25D08464E42CBA6D89651E7EEABB41B4F081FB2179FA2EA9F682B2'),
  payment_authorization_mode = COALESCE(NULLIF(payment_authorization_mode, ''), 'PIX'),
  signature_platform = COALESCE(signature_platform, 'android'),
  signature_device = COALESCE(signature_device, 'Mobile Browser')
WHERE contract_code IN ('CTR-2026-001', 'CTR-2026-1042');
