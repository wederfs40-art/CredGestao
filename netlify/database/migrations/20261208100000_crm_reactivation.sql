-- Forward migration: CRM Reactivation & Pre-Approved Offers Engine (Email HTML White-Label + WhatsApp Psychological Triggers)

ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS email TEXT;

ALTER TABLE pre_analyses
  ADD COLUMN IF NOT EXISTS email TEXT;

CREATE TABLE IF NOT EXISTS crm_campaigns (
  id SERIAL PRIMARY KEY,
  trigger_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  trigger_type TEXT NOT NULL, -- 'inactivity', 'renewal', 'abandoned_approval', 'score_upgrade', 'vip_recall'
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

CREATE TABLE IF NOT EXISTS crm_dispatches (
  id SERIAL PRIMARY KEY,
  campaign_id INTEGER REFERENCES crm_campaigns(id) ON DELETE SET NULL,
  trigger_key TEXT NOT NULL,
  target_type TEXT NOT NULL, -- 'client' | 'pre_analysis'
  client_id INTEGER REFERENCES clients(id) ON DELETE CASCADE,
  pre_analysis_id INTEGER REFERENCES pre_analyses(id) ON DELETE CASCADE,
  recipient_name TEXT NOT NULL,
  recipient_phone TEXT,
  recipient_email TEXT,
  offer_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  channel TEXT NOT NULL DEFAULT 'whatsapp', -- 'whatsapp' | 'email' | 'both'
  delivery_status TEXT NOT NULL DEFAULT 'enviado',
  subject_sent TEXT,
  message_sent TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_dispatches_client ON crm_dispatches(client_id);
CREATE INDEX IF NOT EXISTS idx_crm_dispatches_pre ON crm_dispatches(pre_analysis_id);
CREATE INDEX IF NOT EXISTS idx_crm_dispatches_sent ON crm_dispatches(sent_at DESC);

-- Email provider configuration
INSERT INTO app_settings (key, value) VALUES
  (
    'email_provider',
    '{"provider":"preview_only","fromName":"","fromEmail":"","replyTo":"","resendApiKey":"","brevoApiKey":"","webhookUrl":"","webhookSecret":"","cooldownDays":15,"autoEnabled":false}'::jsonb
  )
ON CONFLICT (key) DO NOTHING;

-- 5 Creative Psychological Trigger Campaigns (Facio-inspired + High-Conversion Fintech Playbook)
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
    'Precisando reforçar o caixa, aproveitar uma oportunidade ou organizar os planos do mês? Como cliente já verificado na {empresa}, você não precisa preencher tudo de novo: até {oferta} podem cair no seu PIX hoje.',
    'Ver condição no PIX',
    '⚡ *Oi {primeiro_nome}! Passando com uma vantagem exclusiva da {empresa}:*\n\nComo seu cadastro já está verificado com a gente, você tem fila zero e *{oferta}* pré-disponíveis para liberar no PIX ainda hoje, sem preencher ficha do zero.\n\nToque para conferir:\n{link}',
    TRUE,
    5
  )
ON CONFLICT (trigger_key) DO NOTHING;

-- Populate demo emails on seeded demo clients (only if email is currently NULL)
UPDATE clients SET email = 'carlos.mendes@exemplo.com.br' WHERE cpf = '111.222.333-44' AND email IS NULL;
UPDATE clients SET email = 'fernanda.alves@exemplo.com.br' WHERE cpf = '222.333.444-55' AND email IS NULL;
UPDATE clients SET email = 'bruno.ferreira@exemplo.com.br' WHERE cpf = '333.444.555-66' AND email IS NULL;
