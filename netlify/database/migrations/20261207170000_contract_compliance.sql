-- Forward migration: LGPD Consent audit columns on pre_analyses (Clause 11.5)

ALTER TABLE pre_analyses
  ADD COLUMN IF NOT EXISTS lgpd_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS lgpd_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lgpd_ip TEXT;
