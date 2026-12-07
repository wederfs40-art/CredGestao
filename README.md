# CredGestão — Plataforma Digital de Gestão de Crédito Pessoal

Plataforma fintech completa para operações de crédito pessoal, com identidade visual **NuFácil** (mesclagem do minimalismo roxo do Nubank com a clareza e simplicidade da Fácil.com.br), simulador interativo, pré-análise com KYC e LGPD, motor de **Análise de Crédito Real** (Bureau, IA Documental e Tabela FIPE), área exclusiva do cliente com assinatura eletrônica SHA-256 e PIX automático, além de régua de cobrança pelo WhatsApp com trava de horário comercial (CDC).

---

## Sumário

- [1. Recursos Principais](#1-recursos-principais)
- [2. Stack Tecnológica](#2-stack-tecnológica)
- [3. Como Rodar Localmente (Windows / Mac / Linux)](#3-como-rodar-localmente-windows--mac--linux)
- [4. Rotas e Credenciais de Demonstração](#4-rotas-e-credenciais-de-demonstração)
- [5. Estrutura do Projeto](#5-estrutura-do-projeto)
- [6. Banco de Dados e Migrações](#6-banco-de-dados-e-migrações)
- [7. Mapa Completo de APIs](#7-mapa-completo-de-apis)
- [8. Integrações Reais (WhatsApp, PIX, Bureau, IA e FIPE)](#8-integrações-reais-whatsapp-pix-bureau-ia-e-fipe)
- [9. Conformidade Contratual, LGPD e Entrega ao Cliente](#9-conformidade-contratual-lgpd-e-entrega-ao-cliente)
- [10. Variáveis de Ambiente](#10-variáveis-de-ambiente)
- [11. Migração Futura para VPS (Hostinger KVM 2)](#11-migração-futura-para-vps-hostinger-kvm-2)

---

## 1. Recursos Principais

- **Home Institucional + Simulador Interativo (`/`)**: sliders táteis de valor (`R$ 500` a `R$ 50.000`) e prazo (`1` a `24 meses`), chips rápidos, alternância entre *Parcelas Fixas* e *Só Juros + Capital no Final*, cartão virtual e envio direto dos valores simulados para `/pre-analise`.
- **Pré-Análise Digital em 6 Etapas + KYC + LGPD (`/pre-analise` e `/pre-analise/:token`)**: validação matemática de CPF, busca automática de endereço por CEP (ViaCEP), campo opcional de placa veicular, captura de **Selfie KYC** pela câmera ou upload, anexos de documentos, **Termo de Consentimento LGPD obrigatório** com registro de data/hora/IP e modal com Política de Privacidade modelo (customizável).
- **Motor de Análise de Crédito Real (`/admin/pre-analises`)**:
  - **Bureau de Crédito (CPF / Score / Restrições):** suporte a **Asaas Credit Bureau (Serasa)**, **Assertiva Crédito Mix (OAuth2)**, **Infosimples (Receita Federal)** e **Modo Simulação** para testes.
  - **Auditoria Documental & Antifraude por IA:** leitura OCR de PDFs e imagens (holerites, extratos, RG/CNH, selfie) via **Google Gemini 2.5 Flash** ou **OpenAI GPT-4o-mini Vision**, cruzando renda comprovada vs. declarada (com fallback estrutural quando sem chave de IA).
  - **Tabela FIPE Oficial em Tempo Real (100% gratuita):** busca Carros/Motos/Caminhões → Marca → Modelo → Ano e aplica o valor real de mercado na cobertura da garantia.
  - **Score Composto (0–1.000) + Regras de Corte (Hard Rules)** configuráveis + trilha de auditoria (`credit_checks`) + exportação de relatório em PDF.
- **Área Exclusiva do Cliente (`/cliente/:token`)**: link individual protegido por **CPF + PIN de 6 dígitos**, cabeçalho roxo com **botão de olho para ocultar/mostrar valores**, contratos ativos/encerrados, multa e juros moratórios atualizados, **Assinatura Eletrônica na Tela com Hash SHA-256** no PDF, pagamento via **PIX Copia e Cola + QR Code** e aplicativo instalável (**PWA**).
- **Cobranças Automáticas pelo WhatsApp (`/admin/cobrancas`)**: régua progressiva em **6 etapas** editáveis, parada automática ao quitar, cron diário às **09h BRT** (`0 12 * * *` UTC), **trava de horário comercial (CDC — padrão 08h às 18h BRT)**, aviso automático ao gestor quando chega nova ficha, webhook de respostas, promessas de pagamento e compatibilidade com `wa.me`, **Evolution API**, **Z-API** e **Meta Cloud API**.
- **Score Interno e Limite (`/admin/clientes/:id`)**: cálculo de 0 a 1.000, classificação (*Excelente*, *Bom*, *Regular*, *Ruim*, *Alto risco*), gráfico SVG de evolução e ajuste manual com justificativa.
- **White-Label, Backup e Entrega Limpa (`/admin/configuracoes`)**: upload de **logotipo customizado**, texto personalizado da **Política de Privacidade LGPD**, **Backup Completo em `.json`** e ferramenta **Limpar Dados de Demonstração** (confirmação `LIMPAR`).

---

## 2. Stack Tecnológica

| Camada | Tecnologias |
| --- | --- |
| **Frontend** | React 18, TypeScript 5.6, Vite 6, React Router 7, Vanilla CSS (`NuFácil Design System`), `lucide-react`, `jspdf` / `jspdf-autotable`, `qrcode`, PWA (`manifest.webmanifest` + `sw.js`) |
| **Backend** | Netlify Functions v2 em TypeScript (`.mts`), empacotadas com `esbuild` |
| **Banco de Dados** | PostgreSQL via `@netlify/database`, com migrações forward-only em `netlify/database/migrations/` |
| **Arquivos (KYC/Docs)** | `@netlify/blobs` (store privado `credgestao-documents` protegido por token de sessão) |

---

## 3. Como Rodar Localmente (Windows / Mac / Linux)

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

3. **Janela 2 do Terminal (na mesma pasta `CredGestao`) — Aplicar as migrações no banco local:**
   > O banco PostgreSQL local não aplica migrações automaticamente — rode este comando na primeira vez e sempre que baixar novas migrações com `git pull`.
   ```bash
   npx netlify database migrations apply
   npx netlify database status
   ```
   Deve exibir **`Applied migrations (5)`** e **`Pending migrations (0)`**.

4. **Reiniciar rapidamente a Janela 1** (caso necessário após a 1ª migração): aperte `Ctrl + C` na Janela 1 e rode `npm run dev` novamente.

### Atualizando o projeto em outro computador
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

## 4. Rotas e Credenciais de Demonstração

| Tela | Rota Local | Acesso Demo |
| --- | --- | --- |
| **Home + Simulador** | `http://localhost:5173/` | Público |
| **Pré-Análise + KYC + LGPD** | `http://localhost:5173/pre-analise` | Público |
| **Painel Administrativo (Cliente)** | `http://localhost:5173/admin` | Senha inicial: `admin123` |
| **Painel Master White-Label (Exclusivo Sócios)** | `http://localhost:5173/master` | Senha inicial: `master2026` (ou `MASTER_PASSWORD`) |
| **Área do Cliente (Demo)** | `http://localhost:5173/cliente/cli-carlos-mendes-8f2a` | CPF: `111.222.333-44` \| PIN: `482910` |

---

## 5. Estrutura do Projeto

```text
CredGestao/
├── docs/
│   └── ARQUITETURA_E_RETOMADA.md       # Especificação técnica e guia de retomada/entrega
├── netlify/
│   ├── database/migrations/            # Migrações SQL PostgreSQL (nunca editar aplicadas!)
│   │   ├── 20261207120000_initial_schema.sql
│   │   ├── 20261207120500_seed_defaults.sql
│   │   ├── 20261207140000_fintech_upgrades.sql
│   │   ├── 20261207160000_real_credit_analysis.sql
│   │   └── 20261207170000_contract_compliance.sql
│   └── functions/                      # Backend APIs (.mts)
│       ├── api-admin.mts               # Login, KPIs, configurações, convites, backup e reset demo
│       ├── api-clients.mts             # Clientes, score 0–1000, ajuste manual e PIN
│       ├── api-collections.mts         # Régua 6 etapas, fila, disparo, logs e webhook WhatsApp
│       ├── api-contracts.mts           # Contratos, geração de parcelas e baixa de pagamentos
│       ├── api-credit-analysis.mts     # Bureau, IA Documental OCR e proxy Tabela FIPE
│       ├── api-files.mts               # Upload e download autenticado via Netlify Blobs
│       ├── api-pix.mts                 # Geração PIX EMV/Gateway e webhook de baixa automática
│       ├── api-portal.mts              # Área do cliente (CPF+PIN), saldo e assinatura digital
│       ├── api-pre-analyses.mts        # Ficha pública com LGPD, relatório e aprovação/conversão
│       ├── scheduled-collections.mts   # Cron diário 09h BRT (0 12 * * * UTC)
│       └── lib/
│           ├── collections.ts          # Motor WhatsApp, trava horário CDC e alerta nova ficha
│           ├── credit-analysis.ts      # Motor Bureau, IA OCR e Score Composto com Hard Rules
│           ├── db.ts                   # Conexão PostgreSQL, HMAC sessão, formatDbError e helpers
│           ├── fintech.ts              # Cálculo multa/mora, BR Code EMV CRC16 e gateways PIX
│           └── scoring.ts              # Motor de pontuação 0–1000 e tabela de parcelas
├── public/                             # Manifesto PWA, service worker e ícones (#820AD1)
├── src/
│   ├── components/                     # BrandMark, LoanSimulator, PixModal, RealCreditAnalysisPanel, ScoreVisuals, SignaturePadModal, PwaInstallBanner
│   ├── lib/                            # Cliente HTTP (api.ts) e gerador de PDFs (pdf.ts)
│   ├── pages/                          # HomePage, PreAnalysisPublicPage, ClientPortalPage e páginas /admin/*
│   ├── App.tsx                         # Roteamento principal
│   └── index.css                       # Design System NuFácil (Vanilla CSS)
├── index.html
├── netlify.toml
├── package.json
└── vite.config.ts
```

---

## 6. Banco de Dados e Migrações

> **Regra de ouro:** nunca edite, renomeie ou remova uma migração já aplicada em produção. Qualquer alteração futura deve ser criada como um novo arquivo em `netlify/database/migrations/` com timestamp maior que `20261207170000`.

1. `20261207120000_initial_schema.sql` — Tabelas base (`app_settings`, `pre_analysis_invites`, `pre_analyses`, `clients`, `score_history`, `contracts`, `installments`, `payments`, `documents`, `collection_rules`, `collection_logs`).
2. `20261207120500_seed_defaults.sql` — Configurações iniciais, régua de 6 etapas e carteira de demonstração.
3. `20261207140000_fintech_upgrades.sql` — Assinatura digital SHA-256, multa/juros moratórios, CEP/KYC e tabela `pix_charges`.
4. `20261207160000_real_credit_analysis.sql` — Colunas de Bureau, IA Documental, FIPE, `composite_score` e tabela de auditoria `credit_checks`.
5. `20261207170000_contract_compliance.sql` — Colunas de auditoria de consentimento LGPD (`lgpd_accepted`, `lgpd_accepted_at`, `lgpd_ip`).

---

## 7. Mapa Completo de APIs

| Arquivo | Rotas | Descrição |
| --- | --- | --- |
| `api-admin.mts` | `/api/admin/login`, `/me`, `/dashboard`, `/settings`, `/invites`, `/backup`, `/clear-demo-data` | Autenticação, KPIs, logo/LGPD/configurações, convites, backup JSON e reset demo |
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

## 8. Integrações Reais (WhatsApp, PIX, Bureau, IA e FIPE)

Todas as chaves podem ser configuradas diretamente pela interface em **`/admin/configuracoes`** e **`/admin/cobrancas` → aba WhatsApp**:

- **Tabela FIPE:** pronta e gratuita em tempo real (`parallelum.com.br/fipe/api/v1`), sem chave.
- **Bureau de Crédito (CPF / Serasa):**
  - `Modo Simulação` (padrão para testes sem custo);
  - **Asaas Credit Bureau (Serasa)** — `POST /v3/creditBureauReport` (sandbox ou produção);
  - **Assertiva Crédito Mix** — OAuth2 + consulta PF Mix;
  - **Infosimples** — consulta Receita Federal CPF.
- **IA Documental (OCR + Antifraude):**
  - **Google Gemini 2.5 Flash** (lê PDF e fotos de holerites, extratos e RG/CNH);
  - **OpenAI GPT-4o-mini Vision** (lê imagens);
  - **Auditoria Estrutural** (fallback sem chave).
- **WhatsApp:** `wa.me` (gratuito), **Evolution API**, **Z-API** ou **Meta Cloud API** + webhook `/api/whatsapp-webhook`.
- **PIX Automático:** Chave PIX própria (BR Code EMV Bacen CRC16), **Asaas**, **Woovi/OpenPix** ou **Mercado Pago** + webhook `/api/pix-webhook`.

---

## 9. Conformidade Contratual, LGPD e Entrega ao Cliente

Antes de entregar o sistema a um cliente final em produção:
1. Em **`/admin/configuracoes`**: envie o **Logotipo** da empresa, preencha nome, WhatsApp do gestor, taxa padrão, nova **Senha do Painel** e (opcional) personalize o texto da **Política de Privacidade LGPD**.
2. Em **`/admin/cobrancas` → aba WhatsApp**: ajuste a **janela de horário comercial (CDC)** (padrão `08h` às `18h` BRT) e conecte o provedor de WhatsApp desejado.
3. Em **`/admin/configuracoes` → Limpar Dados de Demonstração**: digite `LIMPAR` para zerar os dados fictícios mantendo as configurações e a régua de 6 etapas.
4. Use **Baixar Backup Completo (`.json`)** periodicamente (ou para entregar cópia dos dados ao cliente conforme Cláusula 8.6).

---

## 10. Variáveis de Ambiente

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `SESSION_SECRET` | Sim (prod) | Segredo para assinatura HMAC-SHA256 dos tokens de sessão |
| `NETLIFY_DB_URL` | Automática | Injetada pelo Netlify Database / Netlify Dev |
| `ADMIN_PASSWORD` | Opcional | Sobrescreve a senha do painel salva no banco |
| `ASAAS_API_KEY` | Opcional | Fallback de ambiente para Asaas (PIX / Bureau Serasa) |
| `ASSERTIVA_CLIENT_ID` / `ASSERTIVA_CLIENT_SECRET` | Opcional | Fallback de ambiente para Assertiva |
| `INFOSIMPLES_TOKEN` | Opcional | Fallback de ambiente para Infosimples |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` | Opcional | Fallback de ambiente para IA Documental OCR |

---

## 11. Migração Futura para VPS (Hostinger KVM 2)

Toda a lógica de negócio (`lib/scoring.ts`, `lib/collections.ts`, `lib/fintech.ts`, `lib/credit-analysis.ts`), o frontend React e o schema PostgreSQL (`netlify/database/migrations/*.sql`) são independentes de plataforma. Para migrar para uma **VPS Hostinger KVM 2 (Docker)**:
1. Exportar o PostgreSQL (`pg_dump`) ou usar o backup `.json` e importar no container PostgreSQL da VPS;
2. Substituir os 3 adaptadores finos (`@netlify/database` → `pg`, `@netlify/blobs` → volume local/MinIO e wrappers `.mts` → servidor Node/Express/Fastify + `node-cron`);
3. Subir a **Evolution API** no mesmo `docker-compose.yml` para automação de WhatsApp sem custo mensal de gateway terceiro.

Para detalhes técnicos completos e roteiro de retomada, consulte [`docs/ARQUITETURA_E_RETOMADA.md`](./docs/ARQUITETURA_E_RETOMADA.md).
