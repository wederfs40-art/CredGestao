# CredGestão — Documento de Arquitetura, Especificação e Retomada

> Este documento consolida a arquitetura técnica atualizada, banco de dados, rotas de API, motor de Análise de Crédito Real (Fase 1), recursos de conformidade contratual/LGPD, integrações e roteiro de retomada da plataforma **CredGestão**.

---

## 1. Repositório e Ambiente

| Campo | Valor |
| --- | --- |
| **Repositório GitHub** | `https://github.com/wederfs40-art/CredGestao` (branch `main`) |
| **Site Netlify (staging/referência)** | `https://credgestao-credito.netlify.app` (`siteId`: `20057d77-1b58-498c-af2c-6887a9e2ab04`) |
| **Time Netlify** | `weder-silva-208zdoc` (plano Free — deploys remotos pausados quando créditos gratuitos atingem o limite; desenvolvimento local ilimitado via `npm run dev`) |
| **Desenvolvimento Local** | Funciona em qualquer máquina/pasta (`C:\Users\Silvio\CredGestao`, `C:\Users\Weder\CredGestao`, Linux ou Mac) sem dependência de caminho absoluto |
| **Painel Admin** | `/admin` (senha inicial: `admin123`) |
| **Home + Simulador** | `/` |
| **Pré-Análise Pública** | `/pre-analise` e `/pre-analise/:token` |
| **Portal do Cliente (Demo)** | `/cliente/cli-carlos-mendes-8f2a` (CPF `111.222.333-44` / PIN `482910`) |

---

## 2. Arquitetura Geral

```mermaid
flowchart LR
  Lead["Interessado (Celular/Web)"] --> Home["/ (Home NuFácil + Simulador)"]
  Home --> PreForm["/pre-analise (6 Etapas + KYC + LGPD)"]
  Cliente["Cliente Ativo (PWA/Web)"] --> Portal["/cliente/:token (CPF + PIN + Olhinho + Assinatura + PIX)"]
  Admin["Gestor de Crédito"] --> Panel["/admin (KPIs + Análise Real + Score + Contratos + Cobranças)"]

  PreForm --> API["Netlify Functions v2 (.mts)"]
  Portal --> API
  Panel --> API

  API --> DB["PostgreSQL (@netlify/database)"]
  API --> Blobs["Armazenamento Privado (@netlify/blobs)"]
  API --> WA["WhatsApp (wa.me / Evolution / Z-API / Meta)"]
  API --> PIX["PIX (EMV Bacen / Asaas / Woovi / Mercado Pago)"]
  API --> Bureau["Bureau Externo (Asaas Serasa / Assertiva / Infosimples)"]
  API --> AI["IA OCR Documental (Gemini 2.5 Flash / OpenAI Vision)"]
  API --> FIPE["Tabela FIPE Oficial (Parallelum API)"]

  Cron["Cron Diário (09h BRT / 12h UTC)"] --> API
  WA -->|"Respostas"| WebhookWA["/api/whatsapp-webhook"]
  PIX -->|"Baixa Automática"| WebhookPIX["/api/pix-webhook"]
```

---

## 3. Identidade Visual — Design System NuFácil

Implementado em `src/index.css` (Vanilla CSS):
- **Paleta Light-First:** fundo `#F5F5F7`, superfícies brancas puras `#FFFFFF`, texto de alto contraste `#141418`.
- **Cor Principal (Nubank DNA):** `#820AD1` (botões pill, sliders táteis, cabeçalho do portal do cliente, telas de login split, QR Code `#4C0677`).
- **Cor de Acento Positivo (Fácil.com.br DNA):** `#00B67A` (sinais de aprovação, PIX, badges positivos, barras de progresso).
- **White-Label:** componente `src/components/BrandMark.tsx` renderiza automaticamente o logotipo enviado pelo gestor em `/admin/configuracoes` em todas as telas públicas e privadas (com fallback para o monograma `CG`).

---

## 4. Motor de Análise de Crédito Real (Fase 1)

Implementado em `netlify/functions/lib/credit-analysis.ts`, `netlify/functions/api-credit-analysis.mts` e `src/components/RealCreditAnalysisPanel.tsx`:

1. **Consulta de Bureau de Crédito (`POST /api/admin/pre-analyses/:id/check-bureau`)**
   - **Asaas Credit Bureau (Serasa):** chama `POST /v3/creditBureauReport` (sandbox ou produção), reutilizando a chave Asaas do PIX ou chave dedicada.
   - **Assertiva Crédito Mix:** autentica via OAuth2 e consulta `GET /credito/v3/pf/mix`.
   - **Infosimples:** valida situação cadastral oficial do CPF na Receita Federal.
   - **Modo Simulação (`simulacao_sandbox`):** gera resultado determinístico por CPF explicitamente marcado com selo **Simulação** para testes sem custo.
2. **Auditoria Documental & Antifraude por IA (`POST /api/admin/pre-analyses/:id/analyze-docs`)**
   - Baixa até 4 anexos priorizados do Netlify Blobs (comprovante de renda, RG/CNH, selfie KYC, residência).
   - **Google Gemini 2.5 Flash:** analisa nativamente PDFs e imagens em `inlineData` retornando JSON estruturado (`verifiedMonthlyIncome`, `documentOwnerName`, `documentCpfFound`, `kycConsistency`, `fraudRisk`, `verifiedFacts`, `divergences`, `executiveSummary`).
   - **OpenAI GPT-4o-mini Vision:** analisa imagens retornando o mesmo esquema.
   - **Auditoria Estrutural:** fallback automático quando não há chave de IA configurada.
3. **Validação de Garantia Veicular na Tabela FIPE (`/api/admin/fipe/*` e `POST /api/admin/pre-analyses/:id/fipe`)**
   - Consulta 100% real e gratuita (Carros, Motos e Caminhões → Marca → Modelo → Ano → Valor FIPE vigente).
   - Substitui o valor autodeclarado pelo valor real de mercado FIPE no cálculo da cobertura da garantia.
4. **Score Composto (0–1.000) & Hard Rules (`recalculateCompositePreAnalysis`)**
   - Combina pré-análise base (usando renda comprovada pela IA quando mais conservadora + valor FIPE real) com peso de **35% do Bureau externo**.
   - **Regras de Corte Automáticas (configuráveis em `/admin/configuracoes`):**
     - CPF irregular na Receita Federal → teto de score e `alto_risco`;
     - Score Bureau < `hardRuleMinBureauScore` (padrão `350`) → `alto_risco`;
     - Restrições Bureau ≥ `hardRuleMaxRestrictionsValue` (padrão `R$ 1.500`) → `alto_risco`;
     - Divergência de renda > `hardRuleMaxIncomeDivergencePct` (padrão `25%`) → penalização + `alto_risco`;
     - Risco antifraude IA = `alto` → penalização + `alto_risco`.
   - Grava trilha completa em `credit_checks`.

---

## 5. Conformidade Contratual, LGPD e CDC

- **LGPD na Pré-Análise (Cláusula 11.5):** checkbox obrigatório na Etapa 6 + modal com texto-modelo da Política de Privacidade (customizável em Configurações). O backend valida `lgpdAccepted: true` e registra `lgpd_accepted`, `lgpd_accepted_at` e `lgpd_ip`.
- **Trava de Horário Comercial CDC (Parte 3C / Cláusula 12.2):** `checkBusinessHoursBrt()` em `netlify/functions/lib/collections.ts` bloqueia disparos em lote fora do intervalo configurado em Brasília (padrão `08h` às `18h` BRT, sem fins de semana).
- **Notificação de Nova Ficha ao Gestor (Parte 3E):** `notifyAdminNewPreAnalysis()` envia aviso automático no WhatsApp do gestor (quando configurado provedor API) a cada ficha enviada.
- **Portabilidade / Backup Completo (Cláusula 8.6):** `GET /api/admin/backup` exporta todas as tabelas operacionais em `.json` (mascarando a senha administrativa).
- **Reset de Dados Demo:** `POST /api/admin/clear-demo-data` limpa apenas os registros operacionais/demo mediante confirmação `LIMPAR`, mantendo configurações, logo e régua de 6 etapas.

---

## 6. Roteiro de Testes Ponta a Ponta (Local)

1. Suba o servidor na **Janela 1** (`npm run dev`) e garanta que as 5 migrações estejam aplicadas na **Janela 2** (`npx netlify database migrations apply`).
2. Abra `/` → simule um valor/prazo → clique em **Continuar com esta simulação** → verifique o preenchimento automático em `/pre-analise`.
3. Preencha as 6 etapas, teste busca de CEP, marque **Possui veículo** (placa opcional), marque o **Termo LGPD** e envie → confirme a tela de protocolo `PRE-...`.
4. Entre em `/admin` (`admin123`) → **Pré-Análises & Relatórios** → clique em **Relatório** na ficha enviada:
   - Execute **Consultar Bureau (CPF)**, **Auditar Docs IA** e **Consultar FIPE**;
   - Baixe o **PDF** do relatório;
   - Clique em **Aprovar** com criação de contrato.
5. Na ficha do cliente recém-criado, copie o **Link Exclusivo** e o **PIN**, abra em aba anônima e teste:
   - Login CPF + PIN, botão **olhinho 👁**, **Assinar Contrato na Tela (SHA-256)**, download do PDF assinado e botão **Pagar com PIX**.
6. Volte ao `/admin` → registre o pagamento de uma parcela → valide atualização imediata no Portal do Cliente e saída automática da fila em `/admin/cobrancas`.
7. Em `/admin/configuracoes`, teste envio de **Logotipo**, download do **Backup `.json`** e configuração de provedores.

---

## 7. Roadmap Próximas Fases

- [ ] **Empacotamento Docker para VPS Hostinger KVM 2:** adaptador Node/Express/Fastify + driver `pg` + storage volume/MinIO + `docker-compose.yml` com PostgreSQL e Evolution API.
- [ ] **Fase 2 Análise Real:** Open Finance via Pluggy ou Belvo para leitura direta de extrato bancário autorizado pelo cliente.
- [ ] **Fase 3 Análise Real:** Biometria / Face Match automático (selfie KYC vs. RG/CNH via AWS Rekognition / Caf / Datavalid).
- [ ] **Relatórios Financeiros:** fluxo de caixa mensal, DRE de juros recebidos vs. capital girado e exportação Excel/CSV.
- [ ] **Multi-operadores (se contratado):** perfis Admin vs. Operador/Cobrador com controle de permissões e comissão.
