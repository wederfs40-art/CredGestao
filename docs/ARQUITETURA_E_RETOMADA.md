# CredGestão — Documento de Arquitetura, Especificação e Retomada

> Este documento consolida a arquitetura técnica atualizada, banco de dados (**8 migrações / 19 tabelas / 21 índices**), rotas de API, **Painel Master White-Label (`/master`) com 5 Layouts Estruturais e 6 Temas + Dark Mode**, motor de **Análise de Crédito Real (Fase 1)**, **CRM de Reativação & Ofertas (`/admin/campanhas`)**, **Suíte Enterprise** (Indique e Ganhe, Acordos Self-Service PIX, DRE/Lucro Real, Radar Antifraude e Equipe Blindada), **Manual Interativo + PDF White-Label (`/documentacao`)**, recursos de conformidade contratual/LGPD e roteiro de retomada da plataforma **CredGestão**.

---

## 1. Repositório e Ambiente

| Campo | Valor |
| --- | --- |
| **Repositório GitHub** | `https://github.com/wederfs40-art/CredGestao` (branch `main`) |
| **Site Netlify (staging/referência)** | `https://credgestao-credito.netlify.app` (`siteId`: `20057d77-1b58-498c-af2c-6887a9e2ab04`) |
| **Time Netlify** | `weder-silva-208zdoc` (plano Free — deploys remotos pausados quando créditos gratuitos atingem o limite; desenvolvimento local ilimitado via `npm run dev`) |
| **Desenvolvimento Local** | Funciona em qualquer máquina/pasta (`C:\Users\Silvio\CredGestao`, `C:\Users\Weder\CredGestao`, Linux ou Mac) sem dependência de caminho absoluto |
| **Painel Master (Exclusivo Sócios)** | `/master` (senha inicial dev: `master2026` ou variável `MASTER_PASSWORD`) |
| **Manual Interativo + PDF White-Label** | `/documentacao` (Capítulo 12 Master exclusivo em `/documentacao?modo=master`) |
| **Painel Admin (Gestor / Operador)** | `/admin` (Dono: `admin123` • Operador demo: `operador@credgestao.com.br` / `op1234`) |
| **CRM Reativação & Ofertas** | `/admin/campanhas` (mesma sessão do `/admin`) |
| **Indique, Acordos, Antifraude & Equipe** | `/admin/crescimento` (aba Equipe exclusiva do Dono) |
| **Lucro Real (DRE) + Fluxo 30/60/90d** | `/admin/financeiro` (exclusivo Gestor/Dono — blindado HTTP 403) |
| **Home + Simulador** | `/` |
| **Pré-Análise Pública** | `/pre-analise` e `/pre-analise/:token` (suporta `?ref=CODIGO`) |
| **Portal do Cliente (Demo)** | `/cliente/cli-carlos-mendes-8f2a` (CPF `111.222.333-44` / PIN `482910`) |

---

## 2. Arquitetura Geral

```mermaid
flowchart LR
  Master["Proprietários / Implantação"] --> MasterUI["/master (White-Label + 5 Layouts + Temas + Licença)"]
  Lead["Interessado (Celular/Web)"] --> Home["/ (Home Dinâmica + Simulador)"]
  Home --> PreForm["/pre-analise (6 Etapas + KYC + LGPD + ?ref)"]
  Home --> Docs["/documentacao (Manual Interativo + PDF White-Label)"]
  Cliente["Cliente Ativo (PWA/Web)"] --> Portal["/cliente/:token (CPF + PIN + Assinatura + PIX + Indique + Acordo)"]
  Admin["Gestor / Operador"] --> Panel["/admin (KPIs + Análise Real + Score + Cobranças + CRM + DRE + Antifraude)"]

  MasterUI --> API["Netlify Functions v2 (.mts)"]
  PreForm --> API
  Portal --> API
  Panel --> API

  API --> DB["PostgreSQL (@netlify/database — 8 migrações / 19 tabelas)"]
  API --> Blobs["Armazenamento Privado (@netlify/blobs)"]
  API --> WA["WhatsApp (wa.me / Evolution / Z-API / Meta)"]
  API --> Email["E-mail HTML White-Label (Resend / Brevo / Webhook)"]
  API --> PIX["PIX (EMV Bacen / Asaas / Woovi / Mercado Pago)"]
  API --> Bureau["Bureau Externo (Asaas Serasa / Assertiva / Infosimples)"]
  API --> AI["IA OCR & Copy Criativa (Gemini 2.5 Flash / OpenAI)"]
  API --> FIPE["Tabela FIPE Oficial (Parallelum API)"]

  Cron["Cron Diário (09h BRT / 12h UTC)"] --> API
  WA -->|"Respostas"| WebhookWA["/api/whatsapp-webhook"]
  PIX -->|"Baixa Automática"| WebhookPIX["/api/pix-webhook"]
```

---

## 3. Motor White-Label, 5 Layouts Estruturais e Temas (`/master`)

Implementado em `netlify/functions/api-master.mts`, `src/lib/theme.tsx`, `src/pages/MasterPanelPage.tsx`, `src/components/ThemeToggleButton.tsx`, `src/components/BrandMark.tsx`, `src/components/DeveloperCredits.tsx` e `src/index.css`:

### Isolamento Comercial
- A rota **`/master`** não possui links visíveis em nenhuma tela pública ou do cliente (`/`, `/pre-analise`, `/cliente/*`, `/admin/*`).
- Usa token HMAC-SHA256 separado (`role: "master"`, verificado por `requireMaster()` em `netlify/functions/lib/db.ts`), independente da senha do painel `/admin`.
- Os campos de marca, nome do sistema/fantasia, CNPJ, razão social, logotipos, layout e tema ficam **bloqueados** em `/admin/configuracoes`, impedindo que o cliente final desconfigure a implantação.
- Permite mudar o **Nome do Sistema** exibido em todas as telas (ex.: de *CredGestão* para *CredJá*, *FácilCred*, *Paulo Crédito*) mantendo o código-fonte e repositório sob o projeto **CredGestão**.

### 5 Layouts Estruturais (`data-layout` no `<html>`)
Persistidos dentro do JSONB `app_settings.branding.layoutVariant` (sem necessidade de nova migração SQL, com fallback seguro para `nufacil_split`):

| ID (`layoutVariant`) | Nome | Home (`/`) | Painel Admin (`/admin`) |
| --- | --- | --- | --- |
| `nufacil_split` | **1. NuFácil Clássico** | Hero split 2 colunas (copy à esquerda, simulador à direita) | Sidebar fixa à esquerda (`272px`) + topbar frosted |
| `banco_editorial` | **2. Editorial Full-Banner** | Banner colorido em degradê da marca + textos centralizados + simulador abaixo | **Menu superior horizontal** (desktop) + drawer mobile |
| `fintech_compact` | **3. Conversão Direta** | Hero compacto centralizado com simulador full-width em destaque imediato | Sidebar estreita (`218px`) + conteúdo expandido (`1480px`) |
| `private_executive` | **4. Private Executivo** | Simulador à esquerda + vitrine editorial à direita (ordem invertida) | **Sidebar executiva à direita** + login split invertido |
| `app_modern` | **5. Super-App Flutuante** | Navbar pill flutuante + hero em container arredondado sobre canvas | **Sidebar flutuante em card** (`border-radius: 24px`) + topbar flutuante |

### 6 Temas Prontos + Modo Dark + Cores Livres
- **6 presets:** `nufacil_light`, `nufacil_dark`, `ocean_blue`, `emerald_private`, `obsidian_gold_dark`, `coral_fintech`.
- **Variáveis CSS dinâmicas:** `applyThemeToDocument()` injeta `--brand-primary`, `--brand-primary-hover`, `--brand-deep`, `--brand-mint`, `--brand-soft`, `data-theme="light|dark"`, `data-layout="..."`, `data-radius="pill|modern|corporate"` e `data-sidebar="clean|branded"` em tempo real (com preview ao vivo dentro do `/master`).
- **Controle de Licença (Cláusula 8.4):** alternando `licenseStatus` para `"suspensa"` no `/master`, `src/App.tsx` bloqueia automaticamente rotas públicas e do cliente exibindo tela de regularização com botão de WhatsApp do suporte técnico, mantendo `/master` sempre acessível para reativação imediata.
- **Créditos Oficiais:** componente `src/components/DeveloperCredits.tsx` exibido nos rodapés do sistema com: *Todos os direitos reservados • Desenvolvido por: Weder F. da Silva*.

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

- **LGPD na Pré-Análise (Cláusula 11.5):** checkbox obrigatório na Etapa 6 + modal com texto-modelo da Política de Privacidade (customizável em `/master`). O backend valida `lgpdAccepted: true` e registra `lgpd_accepted`, `lgpd_accepted_at` e `lgpd_ip`.
- **Trava de Horário Comercial CDC (Parte 3C / Cláusula 12.2):** `checkBusinessHoursBrt()` em `netlify/functions/lib/collections.ts` bloqueia disparos em lote fora do intervalo configurado em Brasília (padrão `08h` às `18h` BRT, sem fins de semana).
- **Notificação de Nova Ficha ao Gestor (Parte 3E):** `notifyAdminNewPreAnalysis()` envia aviso automático no WhatsApp do gestor (quando configurado provedor API) a cada ficha enviada.
- **Suspensão por Inadimplência (Cláusula 8.4):** controle de licença no `/master` preserva 100% do banco de dados enquanto bloqueia o acesso até regularização.
- **Portabilidade / Backup Completo (Cláusula 8.6):** `GET /api/admin/backup` exporta todas as tabelas operacionais em `.json` (mascarando a senha administrativa).
- **Reset de Dados Demo:** `POST /api/admin/clear-demo-data` limpa apenas os registros operacionais/demo mediante confirmação `LIMPAR`, mantendo configurações, branding White-Label, régua de 6 etapas e campanhas CRM.

---

## 6. Roteiro de Testes Ponta a Ponta (Local)

1. Suba o servidor na **Janela 1** (`npm run dev`) dentro da pasta `CredGestao` e garanta que as **8 migrações** estejam aplicadas na **Janela 2** (`npx netlify database migrations apply`).
2. Acesse **`/master`** (`master2026`):
   - Aba 1: altere o Nome do Sistema (ex.: `CredJá`), CNPJ e envie logotipo;
   - Aba 2: teste cada um dos **5 Layouts Estruturais**, alterne entre **Modo Claro e Dark Mode** e teste os **6 temas prontos**;
   - Clique em **Salvar e Publicar Identidade** e abra **Ver Site** (`/`), **Ver Painel Cliente** (`/admin`) e **Manual de Implantação** (`/documentacao?modo=master`) para validar a mudança estrutural e visual completa.
3. Abra `/` → simule um valor/prazo → clique em **Continuar com esta simulação** → verifique o preenchimento automático em `/pre-analise`.
4. Preencha as 6 etapas (incluindo e-mail opcional na Etapa 1), teste busca de CEP, marque **Possui veículo** (placa opcional), marque o **Termo LGPD** e envie → confirme a tela de protocolo `PRE-...`.
5. Entre em `/admin` (`admin123`) → **Pré-Análises & Relatórios** → clique em **Relatório** na ficha enviada:
   - Execute **Consultar Bureau (CPF)**, **Auditar Docs IA** e **Consultar FIPE**;
   - Baixe o **PDF** do relatório;
   - Clique em **Aprovar** com criação de contrato.
6. Na ficha do cliente recém-criado, copie o **Link Exclusivo** e o **PIN**, abra em aba anônima e teste:
   - Login CPF + PIN, botão **olhinho**, **Assinar Contrato na Tela (SHA-256)**, download do PDF assinado e botão **Pagar com PIX**.
7. Volte ao `/admin` → registre o pagamento de uma parcela → valide atualização imediata no Portal do Cliente e saída automática da fila em `/admin/cobrancas`.
8. Acesse **`/admin/campanhas`** (CRM de Reativação & Ofertas):
   - No **Radar de Oportunidades**, clique em **Preview & Enviar** para ver o **E-mail HTML White-Label estilo Facio** lado a lado com o texto do WhatsApp;
   - Na aba **2. Templates Criativos**, clique em **Gerar Nova Copy Criativa** e acompanhe a prévia ao vivo.
9. Acesse **`/documentacao`** → teste a busca em tempo real, marque passos no checklist interativo e clique em **Salvar / Imprimir PDF** para confirmar o manual White-Label em formato A4.
10. Em `/admin/configuracoes`, valide que os campos White-Label exibem aviso de controle exclusivo e teste o download do **Backup `.json`**.

---

## 7. Banco de Dados (`.sql`), Backups e Roadmap

### Arquivos SQL no Repositório
- **Migrações oficiais incrementais (Netlify/Local):** `netlify/database/migrations/` (**9 arquivos `.sql`**, incluindo `20261209120000_disbursement_kit.sql`, aplicados via `npx netlify database migrations apply`).
- **Estrutura consolidada para VPS / Docker / pgAdmin:** [`database/schema_completo_producao.sql`](../database/schema_completo_producao.sql) (**19 tabelas** + **21 índices** + configurações + régua de 6 etapas + 5 campanhas CRM + regras Enterprise + colunas de Desembolso PIX/Termo, validado em PostgreSQL real sem dados fictícios).
- **Dados demo opcionais:** [`database/seed_demonstracao.sql`](../database/seed_demonstracao.sql).
- **Guia de Backup e Restauração:** [`database/README.md`](../database/README.md) (inclui `pg_dump` / `psql` e Backup `.json` via `/admin/configuracoes`).
- **CRM de Reativação & Ofertas (`/admin/campanhas`):** implementado em `netlify/functions/lib/crm.ts`, `netlify/functions/api-crm.mts` e `src/pages/AdminCrmPage.tsx`.
- **Suíte Enterprise (5 Diferenciais Comerciais):** implementado em `netlify/functions/api-enterprise.mts`, `netlify/functions/lib/antifraud.ts`, `src/pages/AdminFinancePage.tsx` (`/admin/financeiro` — DRE/Lucro Real + CSV), `src/pages/AdminGrowthSafetyPage.tsx` (`/admin/crescimento` — Indique e Ganhe, Acordos Self-Service, Radar Antifraude/Blacklist, Equipe Blindada & Comissões), `src/components/PortalEnterpriseCards.tsx` e `src/components/AntifraudRadarBanner.tsx`.
- **Kit Pós-Contratação & Desembolso PIX (Padrão Facio + QI Tech):** implementado em `src/lib/pdf.ts` (3 PDFs White-Label: Contrato Quadros I–V + CET + Certificado Forense, Termo de Autorização e Comprovante PIX estilo QI Tech), `src/components/ContractSuccessModal.tsx` (tela comemorativa *"Tudo certo! 🎉"* + Indique e Ganhe), `src/components/DisbursementModal.tsx`, `netlify/functions/api-contracts.mts` (`POST /api/admin/contracts/:id/disburse`) e `buildDisbursementEmailHtml()` em `netlify/functions/lib/crm.ts` (E-mail *"Eba! Seu depósito foi realizado 💰"*).

### Roadmap Próximas Fases

- [ ] **Empacotamento Docker para VPS Hostinger KVM 2:** adaptador Node/Express/Fastify + driver `pg` + storage volume/MinIO + `docker-compose.yml` com PostgreSQL (já usando `database/schema_completo_producao.sql`) e Evolution API.
- [ ] **Fase 2 Análise Real:** Open Finance via Pluggy ou Belvo para leitura direta de extrato bancário autorizado pelo cliente.
- [ ] **Fase 3 Análise Real:** Biometria / Face Match automático (selfie KYC vs. RG/CNH via AWS Rekognition / Caf / Datavalid).

---

> **Histórico Completo do Projeto:** consulte [`docs/HISTORICO_CONVERSA.md`](./HISTORICO_CONVERSA.md).  
> **Estrutura SQL & Backups:** consulte [`database/README.md`](../database/README.md).  
> **Todos os direitos reservados • Desenvolvido por: Weder F. da Silva**
