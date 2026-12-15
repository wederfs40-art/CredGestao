# CredGestão — Plataforma Digital White-Label de Gestão de Crédito Pessoal

Plataforma fintech completa e **100% White-Label** para operações de crédito pessoal, preparada para implantação comercial em múltiplas empresas de crédito com identidade visual exclusiva (**Nome do Sistema/Fantasia, Razão Social, CNPJ, Logotipos Claro/Escuro, 5 Layouts Estruturais Diferenciados, 6 Temas Prontos + Modo Dark e Controle de Licença**) gerenciada exclusivamente pelo **Painel Master (`/master`)** restrito aos proprietários da plataforma.

Inclui simulador interativo, pré-análise com KYC e LGPD, motor de **Análise de Crédito Real** (Bureau, IA Documental OCR e Tabela FIPE), **CRM de Reativação & Ofertas Pré-Aprovadas** com gatilhos psicológicos (E-mail HTML White-Label estilo Facio + WhatsApp), área exclusiva do cliente com assinatura eletrônica SHA-256 e PIX automático, além de régua de cobrança pelo WhatsApp com trava de horário comercial (CDC).

---

## Sumário

- [1. Recursos Principais](#1-recursos-principais)
- [2. Painel Master White-Label, 5 Layouts e Temas (`/master`)](#2-painel-master-white-label-5-layouts-e-temas-master)
- [3. Stack Tecnológica](#3-stack-tecnológica)
- [4. Como Rodar Localmente (Windows / Mac / Linux)](#4-como-rodar-localmente-windows--mac--linux)
- [5. Rotas e Credenciais de Demonstração](#5-rotas-e-credenciais-de-demonstração)
- [6. Estrutura do Projeto](#6-estrutura-do-projeto)
- [7. Banco de Dados, Scripts `.sql` e Backups](#7-banco-de-dados-scripts-sql-e-backups)
- [8. Mapa Completo de APIs](#8-mapa-completo-de-apis)
- [9. Integrações Reais (WhatsApp, E-mail, PIX, Bureau, IA e FIPE)](#9-integrações-reais-whatsapp-e-mail-pix-bureau-ia-e-fipe)
- [10. Conformidade Contratual, LGPD e Entrega ao Cliente](#10-conformidade-contratual-lgpd-e-entrega-ao-cliente)
- [11. Variáveis de Ambiente](#11-variáveis-de-ambiente)
- [12. Migração Futura para VPS (Hostinger KVM 2)](#12-migração-futura-para-vps-hostinger-kvm-2)
- [13. Documentação Complementar e Créditos](#13-documentação-complementar-e-créditos)

---

## 1. Recursos Principais

- **Painel Master White-Label Exclusivo (`/master`)**: acesso restrito aos proprietários/desenvolvedores (não aparece nos menus do cliente) para personalizar Nome do Sistema (ex.: *CredJá*, *FácilCred*, *Paulo Crédito*), Razão Social, CNPJ, endereço, contatos, Logotipos (Modo Claro e Modo Escuro), **5 Layouts Estruturais**, **6 Temas Prontos + Dark Mode**, cores/bordas livres e **Controle de Licença Ativa/Suspensa (Cláusula 8.4)**.
- **Home Institucional + Simulador Interativo (`/`)**: sliders táteis de valor (`R$ 500` a `R$ 50.000`) e prazo (`1` a `24 meses`), chips rápidos, alternância entre *Parcelas Fixas* e *Só Juros + Capital no Final*, cartão virtual e envio direto dos valores simulados para `/pre-analise`.
- **Pré-Análise Digital em 6 Etapas + KYC + LGPD (`/pre-analise` e `/pre-analise/:token`)**: validação matemática de CPF, busca automática de endereço por CEP (ViaCEP), campo opcional de e-mail e placa veicular, captura de **Selfie KYC** pela câmera ou upload, anexos de documentos, **Termo de Consentimento LGPD obrigatório** com registro de data/hora/IP e modal com Política de Privacidade modelo (customizável).
- **Motor de Análise de Crédito Real (`/admin/pre-analises`)**:
  - **Bureau de Crédito (CPF / Score / Restrições):** suporte a **Asaas Credit Bureau (Serasa)**, **Assertiva Crédito Mix (OAuth2)**, **Infosimples (Receita Federal)** e **Modo Simulação** para testes.
  - **Auditoria Documental & Antifraude por IA:** leitura OCR de PDFs e imagens (holerites, extratos, RG/CNH, selfie) via **Google Gemini 2.5 Flash** ou **OpenAI GPT-4o-mini Vision**, cruzando renda comprovada vs. declarada (com fallback estrutural quando sem chave de IA).
  - **Tabela FIPE Oficial em Tempo Real (100% gratuita):** busca Carros/Motos/Caminhões → Marca → Modelo → Ano e aplica o valor real de mercado na cobertura da garantia.
  - **Score Composto (0–1.000) + Regras de Corte (Hard Rules)** configuráveis + trilha de auditoria (`credit_checks`) + exportação de relatório em PDF.
- **Área Exclusiva do Cliente (`/cliente/:token`)**: link individual protegido por **CPF + PIN de 6 dígitos**, cabeçalho temático com **botão de olho para ocultar/mostrar valores**, contratos ativos/encerrados, multa e juros moratórios atualizados, **Assinatura Eletrônica na Tela com Certificado Forense SHA-256** (IP, Plataforma, Dispositivo), **Tela Comemorativa "Tudo certo! 🎉"** pós-assinatura com banner **Indique e Ganhe**, **Kit Oficial de 3 PDFs White-Label** (*Contrato Completo com Quadros I–V + CET + Anexo I*, *Termo de Autorização de Pagamento* e *Comprovante de Transação PIX estilo QI Tech*), pagamento via **PIX Copia e Cola + QR Code** e aplicativo instalável (**PWA**).
- **Desembolso PIX & E-mail Transacional "Eba! Seu depósito foi realizado 💰" (`/admin/clientes/:id`)**: ao confirmar a liberação do empréstimo, o sistema gera automaticamente o **Comprovante de Transação PIX** (Origem, Destino e Código de Autenticação UUID) e dispara o **E-mail HTML White-Label estilo Facio** (com resumo, box *"Pagou antes? Pagou menos juros!"* e card *Indique e Ganhe*) + notificação pronta no WhatsApp.
- **Cobranças Automáticas pelo WhatsApp (`/admin/cobrancas`)**: régua progressiva em **6 etapas** editáveis, parada automática ao quitar, cron diário às **09h BRT** (`0 12 * * *` UTC), **trava de horário comercial (CDC — padrão 08h às 18h BRT)**, aviso automático ao gestor quando chega nova ficha, webhook de respostas, promessas de pagamento e compatibilidade com `wa.me`, **Evolution API**, **Z-API** e **Meta Cloud API**.
- **CRM de Reativação & Ofertas Pré-Aprovadas (`/admin/campanhas`)**: radar automático de oportunidades (bons pagadores inativos, renovações VIP, pré-análises favoráveis pendentes e margem livre), **5 campanhas criativas com gatilhos psicológicos** (*Aversão à Perda estilo Facio*, *Mérito VIP*, *Escassez de Reserva*, *Status Score* e *PIX Relâmpago*), gerador de novas copies criativas (IA Gemini/OpenAI ou biblioteca rotativa), **E-mail HTML White-Label ao vivo** (Resend, Brevo, Webhook ou Copiar HTML) + disparo conjunto no **WhatsApp** com controle anti-spam (cooldown).
- **Suíte Enterprise de Crescimento, Blindagem & Lucro Real (`/admin/crescimento` e `/admin/financeiro`)**:
  - **🤝 Programa "Indique e Ganhe" Viral:** bons pagadores (Score ≥ 650) recebem link exclusivo no Portal (`/pre-analise?ref=CODIGO`) com compartilhamento no WhatsApp; cada aprovação credita bônus + aumento automático de limite ao indicador.
  - **⚡ Acordo & Renegociação Self-Service no Portal:** clientes com parcelas atrasadas escolhem **quitação à vista com desconto nos encargos** ou **parcelamento com entrada via PIX** sem constrangimento, gerando o código PIX na hora.
  - **📊 Painel de Lucro Real (DRE) + Previsão 30/60/90 dias (`/admin/financeiro` — exclusivo Dono):** separa capital devolvido × lucro líquido em juros, calcula ROI real e NPL (> 30d), exibe gráfico mensal comparativo e exporta extrato em **Excel/CSV**.
  - **🛡️ Radar Antifraude Interno & Lista Restritiva:** cruza automaticamente telefone, endereço, placa e CPF contra toda a base histórica, exibe alertas no relatório da pré-análise e bloqueia automaticamente CPFs/telefones da Lista Restritiva Interna.
  - **👥 Perfis de Equipe (Dono × Operador Blindado) com Comissões:** operadores entram com e-mail/senha, operam pré-análises e cobranças e acumulam comissão automática sobre baixas — **sem acesso ao DRE/Lucro Real, Equipe, Configurações ou Backup da base**.
- **Score Interno e Limite (`/admin/clientes/:id`)**: cálculo de 0 a 1.000, classificação (*Excelente*, *Bom*, *Regular*, *Ruim*, *Alto risco*), gráfico SVG de evolução e ajuste manual com justificativa.
- **Manual Interativo Completo + Exportação PDF White-Label (`/documentacao`)**: guia passo a passo de todos os módulos com busca instantânea, índice lateral fixo, **checklist interativo salvo no navegador** com barra de progresso, matriz de permissões (Cliente × Operador × Dono), FAQ interativo e botão **Salvar / Imprimir PDF** em 1 clique herdando automaticamente a logomarca e cores da empresa configuradas no `/master` (com Capítulo 12 de implantação exclusivo acessível apenas por `/documentacao?modo=master` dentro do Painel Master).
- **Backup e Entrega Limpa (`/admin/configuracoes`)**: **Backup Completo em `.json`** (Cláusula 8.6) e ferramenta **Limpar Dados de Demonstração** (confirmação `LIMPAR`), mantendo os campos de marca/CNPJ/layout bloqueados para edição exclusiva via `/master`.

---

## 2. Painel Master White-Label, 5 Layouts e Temas (`/master`)

Mesmo utilizando a mesma base de código **CredGestão**, cada empresa compradora (Cliente A, Cliente B, etc.) pode receber uma entrega visual e estrutural completamente diferente sem editar uma única linha de código:

### 5 Layouts Estruturais Diferenciados

| # | Código (`layoutVariant`) | Nome no Painel Master | Estrutura da Home (`/`) | Estrutura do Painel Admin (`/admin`) |
| --- | --- | --- | --- | --- |
| 1 | `nufacil_split` | **1. NuFácil Clássico** | Split 2 colunas (texto à esquerda + simulador à direita) | Sidebar fixa à esquerda + topbar limpa |
| 2 | `banco_editorial` | **2. Editorial Full-Banner** | Banner colorido em tela cheia centralizado + simulador sobreposto | **Menu superior horizontal** (sem sidebar lateral no desktop) |
| 3 | `fintech_compact` | **3. Conversão Direta** | Simulador em destaque centralizado acima da dobra + passos com borda lateral | Sidebar compacta estreita (`218px`) com área útil expandida |
| 4 | `private_executive` | **4. Private Executivo** | Composição invertida (simulador à esquerda + vitrine à direita) | **Sidebar executiva à direita** + tela de login invertida |
| 5 | `app_modern` | **5. Super-App Flutuante** | Navbar flutuante pill + hero em container card arredondado | **Sidebar flutuante em card** + topbar arredondada flutuante |

### 6 Temas Prontos + Dark Mode + Personalização Livre
- **NuFácil Claro** (`#820AD1` + `#00B67A`, modo claro)
- **NuFácil Dark** (`#9D4EDD` + `#10B981`, modo escuro OLED)
- **Banco Digital Azul** (`#0052FF` + `#00A878`, modo claro)
- **Esmeralda Private** (`#0E6245` + `#16A34A`, sidebar institucional colorida)
- **Black Private Dark** (`#D4A13E` + `#10B981`, escuro premium dourado)
- **Coral Dinâmico** (`#E11D48` + `#0D9488`, estilo neobank)
- Além dos presets: seletor livre de **Cor Primária**, **Cor de Destaque**, **Estilo de Bordas** (`pill`, `modern`, `corporate`), **Sidebar** (`clean` ou `branded`) e botão **Sol/Lua** opcional para o usuário alternar Claro/Escuro.

---

## 3. Stack Tecnológica

| Camada | Tecnologias |
| --- | --- |
| **Frontend** | React 18, TypeScript 5.6, Vite 6, React Router 7, Vanilla CSS (`NuFácil White-Label Design Engine` com 5 layouts, Dark Mode e `@media print` para PDF), `lucide-react`, `jspdf` / `jspdf-autotable`, `qrcode`, PWA (`manifest.webmanifest` + `sw.js`) |
| **Backend** | Netlify Functions v2 em TypeScript (`.mts`), empacotadas com `esbuild` |
| **Banco de Dados** | PostgreSQL via `@netlify/database`, com **9 migrações** forward-only (**19 tabelas e 21 índices**) em `netlify/database/migrations/` e esquema consolidado em `database/` |
| **Arquivos (KYC/Docs)** | `@netlify/blobs` (store privado `credgestao-documents` protegido por token de sessão) |

---

## 4. Como Rodar Localmente (Windows / Mac / Linux)

O ambiente local emula **100% do PostgreSQL, Blobs e Functions sem gastar créditos na nuvem**. Não importa em qual usuário/pasta você clone (ex.: `C:\Users\Silvio\CredGestao` ou `C:\Users\Weder\CredGestao`), pois não há caminhos fixos no código.

### Pré-requisitos
- **Node.js 20+** (recomendado 22 LTS)
- **Git**

### Passo a passo (primeira vez no computador)

1. **Clonar o repositório e instalar dependências:**
   ```bash
   git clone https://github.com/wederfs40-art/CredGestao.git
   cd CredGestao
   npm install
   ```

2. **Janela 1 do Terminal — Iniciar o servidor de desenvolvimento:**
   ```bash
   npm run dev
   ```
   Aguarde aparecer `VITE ready` e `Local: http://localhost:5173/`. **Mantenha esta janela aberta.**

3. **Janela 2 do Terminal (dentro da pasta `CredGestao`) — Aplicar as 9 migrações no banco local:**
   > O banco PostgreSQL local não aplica migrações automaticamente — rode este comando na primeira vez e sempre que baixar novas migrações com `git pull`.
   ```bash
   npx netlify database migrations apply
   npx netlify database status
   ```
   Deve exibir **`Applied migrations (9)`** e **`Pending migrations (0)`**.

4. **Reiniciar rapidamente a Janela 1** (se necessário após a 1ª migração): aperte `Ctrl + C` na Janela 1 e rode `npm run dev` novamente.

### Atualizando o projeto em qualquer computador (PC ou Notebook)
```bash
cd CredGestao
git pull origin main
npm install
npx netlify database migrations apply
npm run dev
```

### Build de validação (produção)
```bash
npm run build
```

---

## 5. Rotas e Credenciais de Demonstração

| Tela | Rota Local | Acesso Demo |
| --- | --- | --- |
| **Home + Simulador** | `http://localhost:5173/` | Público |
| **Manual Interativo + PDF White-Label** | `http://localhost:5173/documentacao` | Público (Capítulo 12 Master via `/documentacao?modo=master`) |
| **Pré-Análise + KYC + LGPD** | `http://localhost:5173/pre-analise` | Público (suporta `?ref=CARLOS885`) |
| **Painel Admin (Gestor / Dono)** | `http://localhost:5173/admin` | Senha inicial: `admin123` |
| **Painel Admin (Operador Blindado)** | `http://localhost:5173/admin` (aba Operador) | `operador@credgestao.com.br` \| Senha: `op1234` |
| **CRM Reativação & Ofertas** | `http://localhost:5173/admin/campanhas` | Sessão `/admin` |
| **Indique, Acordos, Antifraude & Equipe** | `http://localhost:5173/admin/crescimento` | Sessão `/admin` (aba Equipe só Dono) |
| **Lucro Real (DRE) + Fluxo 30/60/90d** | `http://localhost:5173/admin/financeiro` | Exclusivo Gestor (Dono) |
| **Painel Master White-Label (Sócios)** | `http://localhost:5173/master` | Senha inicial: `master2026` (ou `MASTER_PASSWORD`) |
| **Portal Cliente Bom Pagador (Indique e Ganhe)** | `http://localhost:5173/cliente/cli-carlos-mendes-8f2a` | CPF: `111.222.333-44` \| PIN: `482910` |
| **Portal Cliente em Atraso (Acordo Self-Service)** | `http://localhost:5173/cliente/cli-bruno-ferreira-9d1e` | CPF: `333.444.555-66` \| PIN: `159357` |

---

## 6. Estrutura do Projeto

```text
CredGestao/
├── database/                           # Estrutura SQL consolidada pronta para VPS/Docker/pgAdmin + guia de backup
│   ├── README.md                       # Guia completo das 19 tabelas, implantação PostgreSQL e pg_dump/restore
│   ├── schema_completo_producao.sql    # 19 tabelas + 21 índices + configurações + régua + CRM + Enterprise + Desembolso (produção limpa)
│   └── seed_demonstracao.sql           # Dados fictícios opcionais para testes/demonstração comercial
├── docs/
│   ├── ARQUITETURA_E_RETOMADA.md       # Especificação técnica, White-Label, 5 layouts, CRM, Enterprise e retomada
│   └── HISTORICO_CONVERSA.md           # Registro cronológico completo de todas as decisões e diálogos do projeto
├── netlify/
│   ├── database/migrations/            # 9 migrações SQL PostgreSQL incrementais (nunca editar aplicadas!)
│   │   ├── 20261207120000_initial_schema.sql
│   │   ├── 20261207120500_seed_defaults.sql
│   │   ├── 20261207140000_fintech_upgrades.sql
│   │   ├── 20261207160000_real_credit_analysis.sql
│   │   ├── 20261207170000_contract_compliance.sql
│   │   ├── 20261207180000_white_label_master.sql
│   │   ├── 20261208100000_crm_reactivation.sql
│   │   ├── 20261209100000_enterprise_suite.sql
│   │   └── 20261209120000_disbursement_kit.sql
│   └── functions/                      # Backend APIs (.mts)
│       ├── api-admin.mts               # Login Dono/Operador, KPIs, configurações, convites, backup (Dono) e reset demo
│       ├── api-clients.mts             # Clientes, score 0–1000, ajuste manual e PIN
│       ├── api-collections.mts         # Régua 6 etapas, fila, disparo, logs e webhook WhatsApp
│       ├── api-contracts.mts           # Contratos, parcelas, confirmação de depósito PIX (Kit + E-mail/WhatsApp) e baixa com comissão
│       ├── api-credit-analysis.mts     # Bureau, IA Documental OCR e proxy Tabela FIPE
│       ├── api-crm.mts                 # Radar de reativação, 5 campanhas psicológicas, copy criativa e disparo E-mail/WhatsApp
│       ├── api-enterprise.mts          # DRE/Lucro Real, Indique e Ganhe, Acordos Self-Service PIX, Antifraude/Blacklist e Equipe
│       ├── api-files.mts               # Upload e download autenticado via Netlify Blobs
│       ├── api-master.mts              # Painel Master White-Label, 5 layouts, temas, licença e senhas
│       ├── api-pix.mts                 # Geração PIX EMV/Gateway e webhook de baixa automática
│       ├── api-portal.mts              # Área do cliente (CPF+PIN), saldo, assinatura forense SHA-256 + Termo e link Indique e Ganhe
│       ├── api-pre-analyses.mts        # Ficha pública com LGPD, Radar Antifraude, Indicação, relatório e aprovação
│       ├── scheduled-collections.mts   # Cron diário 09h BRT (0 12 * * * UTC)
│       └── lib/
│           ├── antifraud.ts            # Motor interno de cruzamento de vínculos (CPF/telefone/endereço/placa/blacklist)
│           ├── collections.ts          # Motor WhatsApp, trava horário CDC e alerta nova ficha
│           ├── credit-analysis.ts      # Motor Bureau, IA OCR e Score Composto com Hard Rules
│           ├── crm.ts                  # E-mails HTML White-Label (Reativação + Depósito Realizado estilo Facio), Resend/Brevo/Webhook e copy criativa
│           ├── db.ts                   # Conexão PostgreSQL, HMAC sessão (owner/operator/portal/master) e formatDbError
│           ├── fintech.ts              # Cálculo multa/mora, BR Code EMV CRC16 e gateways PIX
│           └── scoring.ts              # Motor de pontuação 0–1000 e tabela de parcelas
├── public/                             # Manifesto PWA, service worker e ícones
├── src/
│   ├── components/                     # AntifraudRadarBanner, BrandMark, ContractSuccessModal, DeveloperCredits, DisbursementModal, LoanSimulator, PixModal, PortalEnterpriseCards, RealCreditAnalysisPanel, ScoreVisuals, SignaturePadModal, ThemeToggleButton, PwaInstallBanner
│   ├── lib/                            # Cliente HTTP (api.ts), Kit de 3 PDFs White-Label (pdf.ts) e motor White-Label/Layouts/Temas (theme.tsx)
│   ├── pages/                          # HomePage, DocumentationPage (/documentacao), MasterPanelPage, PreAnalysisPublicPage, ClientPortalPage, AdminCrmPage, AdminFinancePage, AdminGrowthSafetyPage e demais /admin/*
│   ├── App.tsx                         # Roteamento principal + trava de licença Cláusula 8.4
│   └── index.css                       # Design System NuFácil + 5 Layouts Estruturais + Dark Mode + @media print PDF
├── index.html
├── netlify.toml
├── package.json
└── vite.config.ts
```

---

## 7. Banco de Dados, Scripts `.sql` e Backups

O repositório mantém **duas formas complementares e 100% sincronizadas** da estrutura PostgreSQL (**19 tabelas + 21 índices**):

1. **Migrações incrementais oficiais (`netlify/database/migrations/`):** usadas pelo ambiente Netlify/local (`npx netlify database migrations apply`).
   > **Regra de ouro:** nunca edite, renomeie ou remova uma migração já aplicada em produção. Qualquer alteração futura deve ser criada como um novo arquivo com timestamp maior que `20261209120000`.
   - `20261207120000_initial_schema.sql` — Tabelas base (`app_settings`, `pre_analysis_invites`, `pre_analyses`, `clients`, `score_history`, `contracts`, `installments`, `payments`, `documents`, `collection_rules`, `collection_logs`).
   - `20261207120500_seed_defaults.sql` — Configurações iniciais, régua de 6 etapas e carteira de demonstração.
   - `20261207140000_fintech_upgrades.sql` — Assinatura digital SHA-256, multa/juros moratórios, CEP/KYC e tabela `pix_charges`.
   - `20261207160000_real_credit_analysis.sql` — Colunas de Bureau, IA Documental, FIPE, `composite_score` e tabela de auditoria `credit_checks`.
   - `20261207170000_contract_compliance.sql` — Colunas de auditoria de consentimento LGPD (`lgpd_accepted`, `lgpd_accepted_at`, `lgpd_ip`).
   - `20261207180000_white_label_master.sql` — Chaves `branding` (White-Label, layout, tema, cores, Dark Mode e status de licença) e `master_auth` em `app_settings`.
   - `20261208100000_crm_reactivation.sql` — Coluna `email` em `clients`/`pre_analyses`, tabelas `crm_campaigns` e `crm_dispatches`, `email_provider` e 5 campanhas criativas com gatilhos psicológicos.
   - `20261209100000_enterprise_suite.sql` — Tabelas `referrals`, `renegotiations`, `fraud_blacklist` e `admin_users`, colunas de indicação/antifraude/comissão e chave `enterprise_rules`.
   - `20261209120000_disbursement_kit.sql` — Colunas de Desembolso PIX (banco/agência/conta/PIX/código UUID), Termo de Autorização (código + SHA-256) e metadados forenses de assinatura (`signature_platform`, `signature_device`) em `contracts`.
2. **Esquema consolidado pronto para VPS / Docker / pgAdmin (`database/`):**
   - [`database/schema_completo_producao.sql`](./database/schema_completo_producao.sql) — **1 único arquivo `.sql` validado em PostgreSQL** contendo todas as **19 tabelas**, **21 índices**, configurações padrão, régua de 6 etapas, 5 campanhas CRM e regras Enterprise (produção limpa, sem dados demo).
   - [`database/seed_demonstracao.sql`](./database/seed_demonstracao.sql) — dados fictícios opcionais para testes e apresentação comercial.
   - [`database/README.md`](./database/README.md) — guia completo de implantação SQL e comandos de backup/restauração (`pg_dump` / `psql` + Backup `.json` em `/admin/configuracoes`).

---

## 8. Mapa Completo de APIs

| Arquivo | Rotas | Descrição |
| --- | --- | --- |
| `api-master.mts` | `/api/public/branding`, `/api/master/login`, `/api/master/me`, `/api/master/branding` | Identidade White-Label pública e gestão exclusiva de marca, 5 layouts, temas, Dark Mode, licença e senhas |
| `api-enterprise.mts` | `/api/admin/finance/dre`, `/referrals`, `/renegotiations`, `/antifraud/*`, `/team`, `/enterprise-rules`, `/api/portal/:token/renegotiation/*` | Lucro Real (DRE + CSV), Indique e Ganhe, Acordos Self-Service PIX, Radar Antifraude/Blacklist e Equipe Blindada/Comissões |
| `api-crm.mts` | `/api/admin/crm/opportunities`, `/campaigns/:id`, `/generate-copy`, `/preview`, `/send`, `/send-batch`, `/dispatches`, `/email-settings` | Radar de reativação, 5 campanhas psicológicas, gerador criativo de copy, E-mail HTML White-Label (Resend/Brevo/Webhook) e WhatsApp |
| `api-admin.mts` | `/api/admin/login`, `/me`, `/dashboard`, `/settings`, `/invites`, `/backup`, `/clear-demo-data` | Autenticação do cliente, KPIs, configurações operacionais, convites, backup JSON e reset demo |
| `api-pre-analyses.mts` | `/api/public/pre-analysis`, `/api/public/invite/:token`, `/api/admin/pre-analyses`, `/:id`, `/:id/decide` | Envio público com LGPD + alerta WhatsApp + relatório + aprovação/conversão |
| `api-credit-analysis.mts` | `/api/admin/pre-analyses/:id/check-bureau`, `/analyze-docs`, `/fipe`, `/checks`, `/api/admin/fipe/*` | Consulta Bureau, auditoria IA de documentos, Tabela FIPE oficial e histórico |
| `api-clients.mts` | `/api/admin/clients`, `/:id`, `/:id/override`, `/:id/recalculate`, `/:id/reset-pin` | Gestão de clientes, score 0–1000, limite manual e redefinição de PIN |
| `api-contracts.mts` | `/api/admin/contracts`, `/api/admin/payments` | Emissão de contratos/parcelas (Price ou Juros Mensais) e baixa de pagamentos |
| `api-collections.mts` | `/api/admin/collections/rules`, `/queue`, `/run`, `/logs`, `/api/whatsapp-webhook` | Régua WhatsApp, trava CDC, fila diária, disparo, promessas e webhook |
| `api-pix.mts` | `/api/admin/pix/*`, `/api/portal/:token/pix/charge`, `/api/pix-webhook` | Cobrança PIX EMV/Asaas/Woovi/Mercado Pago e baixa automática via webhook |
| `api-portal.mts` | `/api/portal/:token/info`, `/login`, `/data`, `/contracts/:contractId/sign` | Portal do cliente (CPF + PIN), saldo com multa/juros e assinatura digital |
| `api-files.mts` | `/api/files/upload`, `/api/files/:id` | Upload e download autenticado via Netlify Blobs |
| `scheduled-collections.mts` | Cron `0 12 * * *` (UTC) | Execução automática diária da régua às 09h BRT |

---

## 9. Integrações Reais (WhatsApp, E-mail, PIX, Bureau, IA e FIPE)

Todas as chaves operacionais podem ser configuradas diretamente em **`/admin/configuracoes`**, **`/admin/cobrancas` → aba WhatsApp** e **`/admin/campanhas` → aba Provedor de E-mail**:

- **Tabela FIPE:** pronta e gratuita em tempo real (`parallelum.com.br/fipe/api/v1`), sem chave.
- **Bureau de Crédito (CPF / Serasa):** `Modo Simulação`, **Asaas Credit Bureau (Serasa)**, **Assertiva Crédito Mix (OAuth2)** ou **Infosimples (Receita Federal)**.
- **IA Documental (OCR + Antifraude) & Copy Criativa CRM:** **Google Gemini 2.5 Flash** (PDF e fotos), **OpenAI GPT-4o-mini Vision** ou **fallback estrutural / biblioteca criativa** (sem chave).
- **WhatsApp:** `wa.me` (gratuito), **Evolution API**, **Z-API** ou **Meta Cloud API** + webhook `/api/whatsapp-webhook`.
- **E-mail HTML White-Label (CRM estilo Facio):** `Modo Preview / Copiar HTML` (sem chave), **Resend API** (até 3.000 e-mails/mês grátis), **Brevo API** (até 300/dia grátis) ou **Webhook HTTP / n8n / SMTP próprio**.
- **PIX Automático:** Chave PIX própria (BR Code EMV Bacen CRC16), **Asaas**, **Woovi/OpenPix** ou **Mercado Pago** + webhook `/api/pix-webhook`.

---

## 10. Conformidade Contratual, LGPD e Entrega ao Cliente

Checklist rápido para implantar uma nova empresa de crédito compradora:
1. Acesse **`/master`** (exclusivo dos sócios):
   - Aba **1. Empresa & Logos**: defina Nome do Sistema/Fantasia (ex.: *CredJá*), Razão Social, CNPJ, endereço, WhatsApp, Logos (Modo Claro/Escuro) e Política LGPD.
   - Aba **2. Layouts (5), Temas & Dark Mode**: escolha um dos **5 layouts estruturais**, selecione o tema/cores/bordas e teste ao vivo.
   - Aba **3. Licença & Acessos**: defina a senha inicial do cliente (`/admin`), altere a Senha Master (ou configure `MASTER_PASSWORD` no servidor) e mantenha a licença como **Ativa**.
2. Em **`/admin/cobrancas` → aba WhatsApp**: ajuste a **janela de horário comercial (CDC)** (padrão `08h` às `18h` BRT) e conecte o provedor de WhatsApp desejado.
3. Em **`/admin/campanhas` → aba 4**: opcionalmente conecte **Resend** ou **Brevo** para disparos automáticos de E-mail HTML de reativação.
4. Em **`/admin/configuracoes` → Limpar Dados de Demonstração**: digite `LIMPAR` para zerar os dados fictícios mantendo as configurações, identidade White-Label, régua de 6 etapas e campanhas CRM.
5. Use **Baixar Backup Completo (`.json`)** periodicamente (ou para entregar cópia dos dados ao cliente conforme Cláusula 8.6).

---

## 11. Variáveis de Ambiente

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `SESSION_SECRET` | Sim (prod) | Segredo para assinatura HMAC-SHA256 dos tokens de sessão (`admin`, `portal` e `master`) |
| `MASTER_PASSWORD` | Recomendada (prod) | Fixa a Senha Master do `/master` no servidor (prioridade sobre o banco; padrão dev: `master2026`) |
| `NETLIFY_DB_URL` | Automática | Injetada pelo Netlify Database / Netlify Dev |
| `ADMIN_PASSWORD` | Opcional | Sobrescreve a senha do painel `/admin` salva no banco |
| `ASAAS_API_KEY` | Opcional | Fallback de ambiente para Asaas (PIX / Bureau Serasa) |
| `ASSERTIVA_CLIENT_ID` / `ASSERTIVA_CLIENT_SECRET` | Opcional | Fallback de ambiente para Assertiva |
| `INFOSIMPLES_TOKEN` | Opcional | Fallback de ambiente para Infosimples |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` | Opcional | Fallback de ambiente para IA Documental OCR e Copy Criativa CRM |
| `RESEND_API_KEY` / `BREVO_API_KEY` | Opcional | Fallback de ambiente para envio automático de E-mail HTML White-Label (CRM) |

---

## 12. Migração Futura para VPS (Hostinger KVM 2)

Toda a lógica de negócio (`lib/scoring.ts`, `lib/collections.ts`, `lib/fintech.ts`, `lib/credit-analysis.ts`, `lib/crm.ts`), o frontend React (incluindo o motor White-Label de 5 layouts e temas) e o schema PostgreSQL consolidado (`database/schema_completo_producao.sql`) são independentes de plataforma. Para migrar para uma **VPS Hostinger KVM 2 (Docker)**:
1. Subir o PostgreSQL da VPS já com [`database/schema_completo_producao.sql`](./database/schema_completo_producao.sql) (ou restaurar um `pg_dump` / backup `.json`);
2. Substituir os 3 adaptadores finos (`@netlify/database` → `pg`, `@netlify/blobs` → volume local/MinIO e wrappers `.mts` → servidor Node/Express/Fastify + `node-cron`);
3. Subir a **Evolution API** no mesmo `docker-compose.yml` para automação de WhatsApp sem custo mensal de gateway terceiro.

---

## 13. Documentação Complementar e Créditos

- **Arquitetura Técnica & Roteiro de Retomada:** [`docs/ARQUITETURA_E_RETOMADA.md`](./docs/ARQUITETURA_E_RETOMADA.md)
- **Estrutura SQL Consolidada & Backups:** [`database/README.md`](./database/README.md)
- **Histórico Completo do Diálogo e Decisões do Projeto:** [`docs/HISTORICO_CONVERSA.md`](./docs/HISTORICO_CONVERSA.md)

---

> **Todos os direitos reservados.**  
> **Desenvolvido por: Weder F. da Silva**
