# CredGestão — Estrutura do Banco de Dados (`.sql`) e Backups

Esta pasta reúne o **esquema SQL consolidado e pronto para produção** do PostgreSQL (VPS, Docker, pgAdmin, DBeaver ou qualquer servidor PostgreSQL 14+), complementando a pasta oficial de migrações incrementais da Netlify.

---

## Onde estão todos os arquivos `.sql` no repositório?

| Local | Finalidade | Quando usar |
| --- | --- | --- |
| [`netlify/database/migrations/`](../netlify/database/migrations/) | **9 migrações oficiais incrementais** (executadas na ordem por data) | Ambiente **Netlify / local (`npm run dev` + `npx netlify database migrations apply`)**. **Nunca editar ou apagar** arquivos já aplicados. |
| [`database/schema_completo_producao.sql`](./schema_completo_producao.sql) | **Esquema consolidado completo em 1 único `.sql`** (todas as **19 tabelas** + **21 índices** + configurações + régua 6 etapas + 5 campanhas CRM + regras Enterprise, **sem dados fictícios**) | Implantação limpa de um **novo cliente** em **VPS Hostinger KVM 2 / Docker / PostgreSQL puro / pgAdmin / DBeaver**. |
| [`database/seed_demonstracao.sql`](./seed_demonstracao.sql) | **Dados fictícios de demonstração** (2 pré-análises, 3 clientes, contratos, parcelas e pagamentos) | Apenas para ambientes de teste ou apresentação comercial após rodar o `schema_completo_producao.sql`. |

---

## Lista das 19 Tabelas do Banco de Dados

1. `app_settings` — Configurações globais (`general`, `whatsapp`, `pix`, `credit_analysis`, `branding` White-Label/5 layouts/temas/licença, `master_auth`, `email_provider` e `enterprise_rules`)
2. `pre_analysis_invites` — Convites individuais de pré-análise
3. `pre_analyses` — Fichas completas (6 etapas, KYC, LGPD, Bureau, IA OCR, FIPE, Score Composto, Indicação e Alertas Antifraude)
4. `clients` — Carteira de clientes aprovados (token, CPF + PIN, e-mail, score 0–1.000, limite manual e Indique e Ganhe)
5. `score_history` — Evolução histórica do score de cada cliente
6. `contracts` — Contratos (Price/Amortização ou Juros Mensais, multa/juros moratórios, assinatura eletrônica SHA-256 + plataforma/dispositivo, Termo de Autorização e comprovante de desembolso PIX)
7. `installments` — Parcelas e controle de vencimento/quitação
8. `payments` — Pagamentos confirmados, códigos de recibo, operador responsável e comissão
9. `pix_charges` — Cobranças PIX EMV / Gateway e baixa automática por webhook
10. `documents` — Metadados de arquivos KYC/documentos armazenados em Blobs/Storage
11. `collection_rules` — Régua de cobrança WhatsApp em 6 etapas configuráveis
12. `collection_logs` — Histórico de disparos WhatsApp, respostas e promessas de pagamento
13. `credit_checks` — Trilha de auditoria de todas as consultas Bureau, IA OCR e FIPE
14. `crm_campaigns` — Templates criativos de Reativação & Ofertas com gatilhos psicológicos (E-mail HTML estilo Facio + WhatsApp)
15. `crm_dispatches` — Histórico e controle anti-spam (cooldown) de ofertas enviadas por E-mail e WhatsApp
16. `referrals` — Programa viral "Indique e Ganhe" (rastreamento, conversão e pagamento de bônus)
17. `renegotiations` — Acordos & Renegociações Self-Service via PIX solicitados no Portal do Cliente
18. `fraud_blacklist` — Lista Restritiva Interna & Radar Antifraude (CPF/telefone bloqueio ou alerta)
19. `admin_users` — Perfis de equipe (Dono vs. Operador/Cobrador Blindado) e percentual de comissão

---

## Como subir do zero em um PostgreSQL (VPS / Docker / Local)

```bash
# 1. Criar estrutura limpa de produção (13 tabelas + configurações + régua)
psql "$DATABASE_URL" -f database/schema_completo_producao.sql

# 2. (Opcional — somente se quiser dados de demonstração)
psql "$DATABASE_URL" -f database/seed_demonstracao.sql
```

---

## Como fazer e restaurar Backups completos

### Opção A — Pela interface do sistema (1 clique, Cláusula 8.6)
1. Acesse **`/admin/configuracoes`**
2. Clique em **Baixar Backup Completo (`.json`)** (`GET /api/admin/backup`) — exporta todas as tabelas operacionais em um arquivo `.json` pronto para arquivamento ou entrega ao cliente.

### Opção B — Backup nativo SQL em servidor PostgreSQL / VPS (`pg_dump`)
```bash
# Gerar backup completo em arquivo .sql com data
pg_dump "$DATABASE_URL" --no-owner --no-acl -f backup_credgestao_$(date +%Y%m%d_%H%M).sql

# Restaurar backup em outro servidor PostgreSQL
psql "$NEW_DATABASE_URL" -f backup_credgestao_AAAAMMDD_HHMM.sql
```

---

> **Todos os direitos reservados • Desenvolvido por: Weder F. da Silva**
