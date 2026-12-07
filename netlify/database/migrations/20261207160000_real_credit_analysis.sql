-- Forward migration: Real Credit Analysis (Credit Bureau, AI Document OCR, FIPE Vehicle Valuation & Audit Log)

ALTER TABLE pre_analyses
  ADD COLUMN IF NOT EXISTS vehicle_plate TEXT,
  ADD COLUMN IF NOT EXISTS vehicle_fipe_code TEXT,
  ADD COLUMN IF NOT EXISTS vehicle_fipe_model TEXT,
  ADD COLUMN IF NOT EXISTS vehicle_fipe_value NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS bureau_status TEXT NOT NULL DEFAULT 'nao_consultado',
  ADD COLUMN IF NOT EXISTS bureau_provider TEXT,
  ADD COLUMN IF NOT EXISTS bureau_score INTEGER,
  ADD COLUMN IF NOT EXISTS bureau_restrictions_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bureau_restrictions_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bureau_checked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS bureau_payload JSONB,
  ADD COLUMN IF NOT EXISTS ai_doc_status TEXT NOT NULL DEFAULT 'nao_analisado',
  ADD COLUMN IF NOT EXISTS ai_verified_income NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS ai_doc_analysis JSONB,
  ADD COLUMN IF NOT EXISTS ai_analyzed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS composite_score INTEGER;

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

CREATE INDEX IF NOT EXISTS idx_credit_checks_pre_analysis ON credit_checks(pre_analysis_id);
CREATE INDEX IF NOT EXISTS idx_credit_checks_client ON credit_checks(client_id);

INSERT INTO app_settings (key, value) VALUES
  ('credit_analysis', '{"bureauProvider":"simulacao","asaasApiKey":"","asaasSandbox":true,"assertivaClientId":"","assertivaClientSecret":"","infosimplesToken":"","aiProvider":"gemini","geminiApiKey":"","openaiApiKey":"","autoRunOnSubmit":false,"hardRuleMaxRestrictionsValue":1500,"hardRuleMinBureauScore":350,"hardRuleMaxIncomeDivergencePct":25}'::jsonb)
ON CONFLICT (key) DO NOTHING;
