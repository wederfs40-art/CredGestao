-- Default settings, 6-stage WhatsApp collection rules, and initial demonstration dataset

INSERT INTO app_settings (key, value) VALUES
  ('general', '{"companyName":"CredGestão Crédito Pessoal","ownerName":"Gestor de Crédito","ownerPhone":"5511999990000","defaultInterestRate":5.5,"adminPassword":"admin123"}'::jsonb),
  ('whatsapp', '{"provider":"wa_link","autoEnabled":true,"evolutionUrl":"","evolutionInstance":"","evolutionApiKey":"","zapiInstance":"","zapiToken":"","zapiClientToken":"","metaPhoneNumberId":"","metaAccessToken":""}'::jsonb)
ON CONFLICT (key) DO NOTHING;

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

-- Sample Pre-Analyses (so admin immediately sees realistic underwriting reports)
INSERT INTO pre_analyses (
  protocol_code, full_name, cpf, birth_date, phone, address,
  work_location, company_name, profession, employment_time, employment_months, employment_type,
  monthly_income, other_income,
  existing_loans, existing_loans_monthly, existing_financing, existing_financing_monthly,
  monthly_expenses, stated_payment_capacity,
  has_vehicle, has_property, has_gold_or_other, collateral_description, collateral_estimated_value, collateral_paid_off_and_owned,
  requested_amount, loan_purpose, desired_holding_period, desired_payoff_months, desired_monthly_payment, preferred_modality,
  preliminary_score, suggested_limit, verdict, income_commitment_pct, estimated_payment_capacity, report_json, status
) VALUES
(
  'PRE-2026-101',
  'Mariana Costa Oliveira',
  '321.654.987-00',
  '1990-05-14',
  '5511988442211',
  'Rua das Palmeiras, 412 - Moema, São Paulo - SP',
  'Hospital Santa Clara',
  'Rede Santa Clara Saúde',
  'Enfermeira Coordenadora',
  '4 anos e 2 meses',
  50,
  'CLT',
  8200.00,
  1200.00,
  'Nenhum empréstimo pessoal ativo',
  0.00,
  'Financiamento de veículo leve',
  850.00,
  3600.00,
  2200.00,
  TRUE,
  FALSE,
  FALSE,
  'Honda Civic 2019 quitado em nome da solicitante',
  78000.00,
  TRUE,
  12000.00,
  'Reforma do consultório particular e capital inicial',
  '10 meses',
  10,
  1650.00,
  'amortizacao',
  842,
  15000.00,
  'favoravel',
  47.34,
  4950.00,
  '{
    "resumoFinanceiro": "Renda total de R$ 9.400,00 com comprometimento atual de 47,3% e sobra estimada de R$ 4.950,00/mês.",
    "estabilidadeProfissional": "Alta estabilidade — vínculo CLT com 50 meses na mesma empresa.",
    "pontosPositivos": [
      "Vínculo CLT com mais de 4 anos de estabilidade na empresa",
      "Sobra mensal estimada (R$ 4.950,00) cobre com folga a parcela pretendida",
      "Garantia real oferecida (Honda Civic 2019) quitada e em nome próprio com excelente cobertura",
      "Baixo endividamento prévio (sem empréstimos pessoais em aberto)"
    ],
    "pontosNegativos": [
      "Possui um financiamento ativo de R$ 850,00/mês"
    ],
    "riscosIdentificados": [
      "Risco baixo — confirmar documentação do veículo e holerites antes da liberação"
    ],
    "parecer": "Perfil favorável para concessão. Excelente combinação de estabilidade profissional, folga orçamentária e garantia quitada superior ao valor solicitado."
  }'::jsonb,
  'nova'
),
(
  'PRE-2026-102',
  'Rafael Henrique Duarte',
  '456.789.123-55',
  '1987-11-22',
  '5511977334455',
  'Av. Brasil, 1290, Ap 34 - Campinas - SP',
  'Autônomo / Oficina Própria',
  'Duarte Reparos Automotivos',
  'Mecânico Autônomo',
  '1 ano e 3 meses',
  15,
  'Autônomo / MEI',
  4800.00,
  600.00,
  'Cartão parcelado e crédito pessoal em financeira',
  1150.00,
  'Parcela de moto',
  520.00,
  2400.00,
  900.00,
  TRUE,
  FALSE,
  FALSE,
  'Moto Honda CB 300 ainda financiada (restam 12 parcelas)',
  18000.00,
  FALSE,
  9500.00,
  'Compra de equipamentos para oficina e quitação de fornecedor',
  '12 meses',
  12,
  1050.00,
  'juros_mensais',
  518,
  4500.00,
  'atencao',
  75.37,
  1330.00,
  '{
    "resumoFinanceiro": "Renda total de R$ 5.400,00 com comprometimento atual elevado (75,4%) e sobra estimada de R$ 1.330,00/mês.",
    "estabilidadeProfissional": "Estabilidade moderada — Autônomo / MEI com 15 meses de atuação.",
    "pontosPositivos": [
      "Possui fonte de renda principal ativa e renda complementar",
      "Finalidade produtiva voltada ao próprio negócio"
    ],
    "pontosNegativos": [
      "Comprometimento de renda atual já supera 75% do orçamento mensal",
      "Garantia informada não está quitada",
      "Valor solicitado (R$ 9.500,00) excede o limite inicial sugerido (R$ 4.500,00)"
    ],
    "riscosIdentificados": [
      "Risco moderado a alto de aperto no fluxo de caixa mensal",
      "Modalidade somente juros + capital no final exige disciplina para quitação do principal"
    ],
    "parecer": "Perfil exige atenção. Recomenda-se aprovar valor menor (até R$ 4.500,00) com amortização mensal ou exigir garantia quitada."
  }'::jsonb,
  'nova'
)
ON CONFLICT (protocol_code) DO NOTHING;

-- Sample Active Clients (3 profiles: Excelente, Bom, Alto risco)
INSERT INTO clients (
  access_token, full_name, cpf, birth_date, phone, address, access_pin,
  company_name, profession, employment_type, employment_months,
  monthly_income, other_income, monthly_expenses, existing_debt_payments, collateral_summary,
  score_auto, classification_auto, suggested_limit_auto, score_breakdown_json, auto_opinion
) VALUES
(
  'cli-carlos-mendes-8f2a',
  'Carlos Eduardo Mendes',
  '111.222.333-44',
  '1985-03-19',
  '5511991112233',
  'Rua Vergueiro, 2100 - Vila Mariana, São Paulo - SP',
  '482910',
  'TechLog Sistemas Ltda',
  'Analista de Infraestrutura',
  'CLT',
  64,
  9500.00,
  1000.00,
  3800.00,
  600.00,
  'Toyota Corolla 2020 quitado (R$ 92.000)',
  885,
  'Excelente',
  18000.00,
  '{"pontualidade":100,"historicoAtrasos":100,"contratosQuitados":92,"inadimplencia":100,"volumePago":84,"capacidadeFinanceira":86,"comprometimentoRenda":78}'::jsonb,
  'Cliente com histórico exemplar: 100% das parcelas pagas em dia, contrato anterior quitado integralmente e ótima folga financeira.'
),
(
  'cli-fernanda-alves-5c9b',
  'Fernanda Lima Alves',
  '222.333.444-55',
  '1992-08-07',
  '5511992223344',
  'Av. Paulista, 890, Ap 72 - Bela Vista, São Paulo - SP',
  '739204',
  'Studio Alves Arquitetura',
  'Arquiteta',
  'PJ / Empresária',
  36,
  7400.00,
  800.00,
  3700.00,
  900.00,
  'Veículo HB20 2021 quitado (R$ 64.000)',
  725,
  'Bom',
  10500.00,
  '{"pontualidade":83,"historicoAtrasos":78,"contratosQuitados":65,"inadimplencia":100,"volumePago":68,"capacidadeFinanceira":74,"comprometimentoRenda":66}'::jsonb,
  'Bom pagador com renda consistente. Houve apenas um atraso breve regularizado rapidamente; possui margem saudável para crédito.'
),
(
  'cli-bruno-ferreira-9d1e',
  'Bruno César Ferreira',
  '333.444.555-66',
  '1989-12-03',
  '5511993334455',
  'Rua São Bento, 145 - Centro, Guarulhos - SP',
  '159357',
  'Ferreira Transportes',
  'Motorista de Aplicativo / Entregas',
  'Autônomo / MEI',
  18,
  4500.00,
  400.00,
  2600.00,
  950.00,
  'Sem garantia quitada',
  310,
  'Alto risco',
  2000.00,
  '{"pontualidade":33,"historicoAtrasos":25,"contratosQuitados":20,"inadimplencia":30,"volumePago":35,"capacidadeFinanceira":38,"comprometimentoRenda":36}'::jsonb,
  'Perfil de alto risco devido a atrasos recorrentes e parcela atualmente vencida há mais de 10 dias. Recomenda-se bloqueio de novos créditos até regularização.'
)
ON CONFLICT (cpf) DO NOTHING;

-- Score Evolution History for sample clients
INSERT INTO score_history (client_id, score, classification, reason, recorded_at)
SELECT id, 720, 'Bom', 'Avaliação inicial de cadastro', NOW() - INTERVAL '150 days' FROM clients WHERE cpf = '111.222.333-44'
AND NOT EXISTS (SELECT 1 FROM score_history WHERE client_id = clients.id);

INSERT INTO score_history (client_id, score, classification, reason, recorded_at)
SELECT id, 795, 'Bom', 'Pagamentos pontuais no contrato CTR-2026-001', NOW() - INTERVAL '90 days' FROM clients WHERE cpf = '111.222.333-44'
AND (SELECT COUNT(*) FROM score_history WHERE client_id = clients.id) = 1;

INSERT INTO score_history (client_id, score, classification, reason, recorded_at)
SELECT id, 850, 'Excelente', 'Quitação integral do contrato CTR-2026-001 sem atrasos', NOW() - INTERVAL '40 days' FROM clients WHERE cpf = '111.222.333-44'
AND (SELECT COUNT(*) FROM score_history WHERE client_id = clients.id) = 2;

INSERT INTO score_history (client_id, score, classification, reason, recorded_at)
SELECT id, 885, 'Excelente', 'Parcela em dia no contrato CTR-2026-002', NOW() - INTERVAL '10 days' FROM clients WHERE cpf = '111.222.333-44'
AND (SELECT COUNT(*) FROM score_history WHERE client_id = clients.id) = 3;

INSERT INTO score_history (client_id, score, classification, reason, recorded_at)
SELECT id, 690, 'Bom', 'Avaliação inicial de cadastro', NOW() - INTERVAL '95 days' FROM clients WHERE cpf = '222.333.444-55'
AND NOT EXISTS (SELECT 1 FROM score_history WHERE client_id = clients.id);

INSERT INTO score_history (client_id, score, classification, reason, recorded_at)
SELECT id, 725, 'Bom', 'Pagamentos recentes regularizados', NOW() - INTERVAL '15 days' FROM clients WHERE cpf = '222.333.444-55'
AND (SELECT COUNT(*) FROM score_history WHERE client_id = clients.id) = 1;

INSERT INTO score_history (client_id, score, classification, reason, recorded_at)
SELECT id, 540, 'Regular', 'Avaliação inicial de cadastro', NOW() - INTERVAL '90 days' FROM clients WHERE cpf = '333.444.555-66'
AND NOT EXISTS (SELECT 1 FROM score_history WHERE client_id = clients.id);

INSERT INTO score_history (client_id, score, classification, reason, recorded_at)
SELECT id, 420, 'Ruim', 'Atraso registrado na parcela 2', NOW() - INTERVAL '35 days' FROM clients WHERE cpf = '333.444.555-66'
AND (SELECT COUNT(*) FROM score_history WHERE client_id = clients.id) = 1;

INSERT INTO score_history (client_id, score, classification, reason, recorded_at)
SELECT id, 310, 'Alto risco', 'Parcela em atraso acima de 10 dias no contrato CTR-2026-004', NOW() - INTERVAL '2 days' FROM clients WHERE cpf = '333.444.555-66'
AND (SELECT COUNT(*) FROM score_history WHERE client_id = clients.id) = 2;

-- Sample Contracts
INSERT INTO contracts (client_id, contract_code, principal_amount, interest_rate_monthly, modality, term_months, start_date, first_due_date, purpose, collateral_summary, status)
SELECT id, 'CTR-2026-001', 5000.00, 5.00, 'amortizacao', 3, CURRENT_DATE - 130, CURRENT_DATE - 100, 'Capital de giro pessoal', 'Toyota Corolla 2020', 'quitado'
FROM clients WHERE cpf = '111.222.333-44'
ON CONFLICT (contract_code) DO NOTHING;

INSERT INTO contracts (client_id, contract_code, principal_amount, interest_rate_monthly, modality, term_months, start_date, first_due_date, purpose, collateral_summary, status)
SELECT id, 'CTR-2026-002', 8000.00, 4.80, 'amortizacao', 5, CURRENT_DATE - 35, CURRENT_DATE - 5, 'Troca de equipamentos de trabalho', 'Toyota Corolla 2020', 'ativo'
FROM clients WHERE cpf = '111.222.333-44'
ON CONFLICT (contract_code) DO NOTHING;

INSERT INTO contracts (client_id, contract_code, principal_amount, interest_rate_monthly, modality, term_months, start_date, first_due_date, purpose, collateral_summary, status)
SELECT id, 'CTR-2026-003', 6000.00, 5.50, 'juros_mensais', 4, CURRENT_DATE - 62, CURRENT_DATE - 32, 'Reforma de escritório', 'HB20 2021 quitado', 'ativo'
FROM clients WHERE cpf = '222.333.444-55'
ON CONFLICT (contract_code) DO NOTHING;

INSERT INTO contracts (client_id, contract_code, principal_amount, interest_rate_monthly, modality, term_months, start_date, first_due_date, purpose, collateral_summary, status)
SELECT id, 'CTR-2026-004', 3500.00, 6.50, 'amortizacao', 4, CURRENT_DATE - 72, CURRENT_DATE - 42, 'Manutenção veicular', 'Sem garantia real', 'inadimplente'
FROM clients WHERE cpf = '333.444.555-66'
ON CONFLICT (contract_code) DO NOTHING;

-- Installments for CTR-2026-001 (quitado)
INSERT INTO installments (contract_id, client_id, installment_number, due_date, principal_part, interest_part, total_amount, paid_amount, status, paid_at)
SELECT c.id, c.client_id, 1, CURRENT_DATE - 100, 1586.04, 250.00, 1836.04, 1836.04, 'pago', NOW() - INTERVAL '101 days'
FROM contracts c WHERE c.contract_code = 'CTR-2026-001' AND NOT EXISTS (SELECT 1 FROM installments WHERE contract_id = c.id AND installment_number = 1);

INSERT INTO installments (contract_id, client_id, installment_number, due_date, principal_part, interest_part, total_amount, paid_amount, status, paid_at)
SELECT c.id, c.client_id, 2, CURRENT_DATE - 70, 1665.34, 170.70, 1836.04, 1836.04, 'pago', NOW() - INTERVAL '70 days'
FROM contracts c WHERE c.contract_code = 'CTR-2026-001' AND NOT EXISTS (SELECT 1 FROM installments WHERE contract_id = c.id AND installment_number = 2);

INSERT INTO installments (contract_id, client_id, installment_number, due_date, principal_part, interest_part, total_amount, paid_amount, status, paid_at)
SELECT c.id, c.client_id, 3, CURRENT_DATE - 40, 1748.62, 87.42, 1836.04, 1836.04, 'pago', NOW() - INTERVAL '41 days'
FROM contracts c WHERE c.contract_code = 'CTR-2026-001' AND NOT EXISTS (SELECT 1 FROM installments WHERE contract_id = c.id AND installment_number = 3);

-- Installments for CTR-2026-002 (Carlos - active, 1 paid, next due in 25 days)
INSERT INTO installments (contract_id, client_id, installment_number, due_date, principal_part, interest_part, total_amount, paid_amount, status, paid_at)
SELECT c.id, c.client_id, 1, CURRENT_DATE - 5, 1456.00, 384.00, 1840.00, 1840.00, 'pago', NOW() - INTERVAL '6 days'
FROM contracts c WHERE c.contract_code = 'CTR-2026-002' AND NOT EXISTS (SELECT 1 FROM installments WHERE contract_id = c.id AND installment_number = 1);

INSERT INTO installments (contract_id, client_id, installment_number, due_date, principal_part, interest_part, total_amount, paid_amount, status)
SELECT c.id, c.client_id, 2, CURRENT_DATE + 2, 1525.89, 314.11, 1840.00, 0.00, 'pendente'
FROM contracts c WHERE c.contract_code = 'CTR-2026-002' AND NOT EXISTS (SELECT 1 FROM installments WHERE contract_id = c.id AND installment_number = 2);

INSERT INTO installments (contract_id, client_id, installment_number, due_date, principal_part, interest_part, total_amount, paid_amount, status)
SELECT c.id, c.client_id, 3, CURRENT_DATE + 32, 1599.13, 240.87, 1840.00, 0.00, 'pendente'
FROM contracts c WHERE c.contract_code = 'CTR-2026-002' AND NOT EXISTS (SELECT 1 FROM installments WHERE contract_id = c.id AND installment_number = 3);

INSERT INTO installments (contract_id, client_id, installment_number, due_date, principal_part, interest_part, total_amount, paid_amount, status)
SELECT c.id, c.client_id, 4, CURRENT_DATE + 62, 1675.89, 164.11, 1840.00, 0.00, 'pendente'
FROM contracts c WHERE c.contract_code = 'CTR-2026-002' AND NOT EXISTS (SELECT 1 FROM installments WHERE contract_id = c.id AND installment_number = 4);

INSERT INTO installments (contract_id, client_id, installment_number, due_date, principal_part, interest_part, total_amount, paid_amount, status)
SELECT c.id, c.client_id, 5, CURRENT_DATE + 92, 1743.09, 96.91, 1840.00, 0.00, 'pendente'
FROM contracts c WHERE c.contract_code = 'CTR-2026-002' AND NOT EXISTS (SELECT 1 FROM installments WHERE contract_id = c.id AND installment_number = 5);

-- Installments for CTR-2026-003 (Fernanda - juros_mensais, 1 paid, 1 due today!)
INSERT INTO installments (contract_id, client_id, installment_number, due_date, principal_part, interest_part, total_amount, paid_amount, status, paid_at)
SELECT c.id, c.client_id, 1, CURRENT_DATE - 30, 0.00, 330.00, 330.00, 330.00, 'pago', NOW() - INTERVAL '30 days'
FROM contracts c WHERE c.contract_code = 'CTR-2026-003' AND NOT EXISTS (SELECT 1 FROM installments WHERE contract_id = c.id AND installment_number = 1);

INSERT INTO installments (contract_id, client_id, installment_number, due_date, principal_part, interest_part, total_amount, paid_amount, status)
SELECT c.id, c.client_id, 2, CURRENT_DATE, 0.00, 330.00, 330.00, 0.00, 'pendente'
FROM contracts c WHERE c.contract_code = 'CTR-2026-003' AND NOT EXISTS (SELECT 1 FROM installments WHERE contract_id = c.id AND installment_number = 2);

INSERT INTO installments (contract_id, client_id, installment_number, due_date, principal_part, interest_part, total_amount, paid_amount, status)
SELECT c.id, c.client_id, 3, CURRENT_DATE + 30, 0.00, 330.00, 330.00, 0.00, 'pendente'
FROM contracts c WHERE c.contract_code = 'CTR-2026-003' AND NOT EXISTS (SELECT 1 FROM installments WHERE contract_id = c.id AND installment_number = 3);

INSERT INTO installments (contract_id, client_id, installment_number, due_date, principal_part, interest_part, total_amount, paid_amount, status)
SELECT c.id, c.client_id, 4, CURRENT_DATE + 60, 6000.00, 330.00, 6330.00, 0.00, 'pendente'
FROM contracts c WHERE c.contract_code = 'CTR-2026-003' AND NOT EXISTS (SELECT 1 FROM installments WHERE contract_id = c.id AND installment_number = 4);

-- Installments for CTR-2026-004 (Bruno - inadimplente, 1 paid late, 1 overdue 12 days!)
INSERT INTO installments (contract_id, client_id, installment_number, due_date, principal_part, interest_part, total_amount, paid_amount, status, paid_at)
SELECT c.id, c.client_id, 1, CURRENT_DATE - 42, 794.00, 227.50, 1021.50, 1021.50, 'pago', NOW() - INTERVAL '37 days'
FROM contracts c WHERE c.contract_code = 'CTR-2026-004' AND NOT EXISTS (SELECT 1 FROM installments WHERE contract_id = c.id AND installment_number = 1);

INSERT INTO installments (contract_id, client_id, installment_number, due_date, principal_part, interest_part, total_amount, paid_amount, status)
SELECT c.id, c.client_id, 2, CURRENT_DATE - 12, 845.61, 175.89, 1021.50, 0.00, 'atrasado'
FROM contracts c WHERE c.contract_code = 'CTR-2026-004' AND NOT EXISTS (SELECT 1 FROM installments WHERE contract_id = c.id AND installment_number = 2);

INSERT INTO installments (contract_id, client_id, installment_number, due_date, principal_part, interest_part, total_amount, paid_amount, status)
SELECT c.id, c.client_id, 3, CURRENT_DATE + 18, 900.57, 120.93, 1021.50, 0.00, 'pendente'
FROM contracts c WHERE c.contract_code = 'CTR-2026-004' AND NOT EXISTS (SELECT 1 FROM installments WHERE contract_id = c.id AND installment_number = 3);

INSERT INTO installments (contract_id, client_id, installment_number, due_date, principal_part, interest_part, total_amount, paid_amount, status)
SELECT c.id, c.client_id, 4, CURRENT_DATE + 48, 959.82, 61.68, 1021.50, 0.00, 'pendente'
FROM contracts c WHERE c.contract_code = 'CTR-2026-004' AND NOT EXISTS (SELECT 1 FROM installments WHERE contract_id = c.id AND installment_number = 4);

-- Sample Payment records for paid installments
INSERT INTO payments (installment_id, contract_id, client_id, amount, payment_date, payment_method, notes, receipt_code)
SELECT i.id, i.contract_id, i.client_id, i.paid_amount, (i.paid_at)::date, 'PIX', 'Pagamento confirmado via PIX', 'REC-' || c.contract_code || '-P' || i.installment_number
FROM installments i
JOIN contracts c ON c.id = i.contract_id
WHERE i.status = 'pago'
ON CONFLICT (receipt_code) DO NOTHING;

-- Sample Collection History logs for Bruno's overdue installment
INSERT INTO collection_logs (
  client_id, contract_id, installment_id, rule_id, stage_name, tone,
  message_sent, channel, delivery_status, client_response,
  payment_promise_date, payment_promise_amount, payment_promise_notes, pending_status, sent_at
)
SELECT
  i.client_id, i.contract_id, i.id,
  (SELECT id FROM collection_rules WHERE stage_key = 'atraso_1_5' LIMIT 1),
  '1 a 5 dias de atraso',
  'Cobrança cordial',
  'Olá Bruno César Ferreira, tudo bem? Identificamos que a parcela nº 2 (CTR-2026-004) no valor de R$ 1.021,50 encontra-se em aberto há 3 dia(s). Houve algum imprevisto?',
  'whatsapp_link',
  'enviado',
  'Oi, tive um atraso no repasse dos fretes, consigo pagar sexta-feira.',
  CURRENT_DATE - 6,
  1021.50,
  'Prometeu quitar na sexta-feira anterior, mas ainda não compensou.',
  'em_aberto',
  NOW() - INTERVAL '9 days'
FROM installments i
JOIN contracts c ON c.id = i.contract_id
WHERE c.contract_code = 'CTR-2026-004' AND i.installment_number = 2
AND NOT EXISTS (SELECT 1 FROM collection_logs WHERE installment_id = i.id);

INSERT INTO collection_logs (
  client_id, contract_id, installment_id, rule_id, stage_name, tone,
  message_sent, channel, delivery_status, client_response,
  payment_promise_date, payment_promise_amount, payment_promise_notes, pending_status, sent_at
)
SELECT
  i.client_id, i.contract_id, i.id,
  (SELECT id FROM collection_rules WHERE stage_key = 'atraso_6_15' LIMIT 1),
  '6 a 15 dias de atraso',
  'Cobrança mais firme',
  'Olá Bruno César Ferreira. A parcela nº 2 do contrato CTR-2026-004 (R$ 1.021,50) já completa 10 dias em atraso. Precisamos regularizar essa pendência o quanto antes para evitar impacto na sua pontuação e no seu limite de crédito.',
  'whatsapp_link',
  'enviado',
  'Vou fazer um PIX de metade amanhã e o resto no início da semana.',
  CURRENT_DATE + 2,
  1021.50,
  'Aguardando confirmação do PIX prometido.',
  'promessa',
  NOW() - INTERVAL '2 days'
FROM installments i
JOIN contracts c ON c.id = i.contract_id
WHERE c.contract_code = 'CTR-2026-004' AND i.installment_number = 2
AND (SELECT COUNT(*) FROM collection_logs WHERE installment_id = i.id) = 1;
