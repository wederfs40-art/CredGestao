import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  BellRing,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ExternalLink,
  Handshake,
  HelpCircle,
  Home,
  Landmark,
  Layers,
  Lock,
  Printer,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  Users,
} from "lucide-react";
import BrandMark from "../components/BrandMark";
import ThemeToggleButton from "../components/ThemeToggleButton";
import DeveloperCredits from "../components/DeveloperCredits";
import { useBranding } from "../lib/theme";

interface DocStep {
  id: string;
  title: string;
  detail: string;
}

interface DocSection {
  id: string;
  number: string;
  title: string;
  badge: string;
  route?: string;
  routeLabel?: string;
  icon: React.ReactNode;
  summary: string;
  highlights: string[];
  steps: DocStep[];
  proTip?: string;
  masterOnly?: boolean;
}

const CHECKLIST_STORAGE_KEY = "credgestao_manual_checklist_v1";

export default function DocumentationPage() {
  const { branding, activeLogo } = useBranding();
  const [searchParams] = useSearchParams();
  const isMasterGuide = searchParams.get("modo") === "master";

  const [query, setQuery] = useState("");
  const [activeSection, setActiveSection] = useState("visao-geral");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(completedSteps));
    } catch {
      // ignore storage errors
    }
  }, [completedSteps]);

  function toggleStep(stepId: string) {
    setCompletedSteps((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
  }

  function resetChecklist() {
    setCompletedSteps({});
  }

  const companyName = branding.tradeName || "CredGestão";

  const sections: DocSection[] = useMemo(
    () => [
      {
        id: "visao-geral",
        number: "01",
        title: "Visão Geral & Jornada do Crédito",
        badge: "Início Rápido",
        route: "/",
        routeLabel: "Abrir Página Inicial",
        icon: <BookOpen size={18} />,
        summary: `A plataforma ${companyName} centraliza toda a operação de crédito pessoal em um único ecossistema: captação com simulador, pré-análise digital com KYC e LGPD, análise real (Bureau + IA + FIPE + Antifraude), assinatura eletrônica SHA-256, recebimento via PIX, cobrança automática no WhatsApp, CRM de reativação e DRE de lucro real.`,
        highlights: [
          "100% online no celular e computador (com aplicativo instalável PWA para o cliente)",
          "Cálculo automático de score 0 a 1.000, multa/mora diária e limite sugerido",
          "Separação de acesso entre Gestor (Dono) e Operador/Cobrador (Blindado)",
          "Identidade visual White-Label completa com Modo Claro e Modo Escuro (Dark)",
        ],
        steps: [
          {
            id: "s1-1",
            title: "1. Simulação e Captação do Interessado",
            detail:
              "O interessado simula valor e prazo na Home (/) ou acessa um link individual de convite/indicação (/pre-analise?ref=CODIGO).",
          },
          {
            id: "s1-2",
            title: "2. Envio da Ficha com Selfie KYC e Consentimento LGPD",
            detail:
              "Em 6 etapas guiadas, o cliente informa dados pessoais, renda, garantias, tira uma selfie KYC, anexa documentos e aceita o Termo LGPD (com gravação de IP e data/hora).",
          },
          {
            id: "s1-3",
            title: "3. Mesa de Crédito Real + Radar Antifraude",
            detail:
              "No painel (/admin/pre-analises), o gestor revisa o Score Composto, executa Bureau (Serasa/Assertiva/Infosimples), audita documentos com IA, valida veículo na FIPE e confere o Radar Antifraude.",
          },
          {
            id: "s1-4",
            title: "4. Aprovação, Assinatura SHA-256 e Pagamento PIX",
            detail:
              "Ao aprovar, o contrato e as parcelas são gerados automaticamente. O cliente recebe seu link exclusivo + PIN, assina na tela do celular e paga cada parcela via PIX Copia e Cola.",
          },
          {
            id: "s1-5",
            title: "5. Cobrança Inteligente, Reativação & Lucro Real",
            detail:
              "Parcelas vencidas entram na régua WhatsApp (com trava CDC) ou Acordo Self-Service; bons pagadores recebem ofertas no CRM estilo Facio e indicam amigos no Indique e Ganhe.",
          },
        ],
        proTip:
          "Você pode marcar as caixas de cada passo neste manual para acompanhar o treinamento da sua equipe ou a implantação de um novo cliente — seu progresso fica salvo automaticamente neste navegador.",
      },
      {
        id: "home-simulador",
        number: "02",
        title: "Home Comercial & Simulador Interativo",
        badge: "Captação",
        route: "/",
        routeLabel: "Testar Simulador",
        icon: <Home size={18} />,
        summary:
          "A página inicial converte visitantes em pedidos de crédito com sliders táteis instantâneos e total transparência sobre parcelas estimadas antes mesmo do cadastro.",
        highlights: [
          "Sliders interativos de R$ 500 a R$ 50.000 e prazo de 1 a 24 meses",
          "Chips rápidos de valores populares e alternância entre Parcelas Fixas (Amortização) ou Só Juros + Capital no Final",
          "Integração automática: ao clicar em 'Continuar com esta simulação', os valores já chegam preenchidos na ficha de pré-análise",
        ],
        steps: [
          {
            id: "s2-1",
            title: "Ajustar valor e quantidade de parcelas",
            detail:
              "O cliente desliza os controles ou toca nos botões rápidos (R$ 1.000, R$ 3.000, R$ 5.000, R$ 10.000) e vê a parcela estimada em tempo real.",
          },
          {
            id: "s2-2",
            title: "Escolher a modalidade preferida",
            detail:
              "Permite alternar entre 'Parcelas Fixas' (abate capital + juros todo mês) ou 'Juros Mensais' (paga juros por mês e o principal ao final).",
          },
          {
            id: "s2-3",
            title: "Transferir a simulação para a Pré-Análise",
            detail:
              "Ao clicar no botão principal, a URL leva ?amount=...&months=...&modality=... diretamente para /pre-analise sem exigir redigitação.",
          },
        ],
      },
      {
        id: "pre-analise-kyc",
        number: "03",
        title: "Pré-Análise Digital (6 Etapas), KYC & LGPD",
        badge: "Onboarding",
        route: "/pre-analise",
        routeLabel: "Abrir Formulário Público",
        icon: <ClipboardCheck size={18} />,
        summary:
          "Formulário progressivo mobile-first com validação real de CPF, busca automática de endereço por CEP, captura de selfie pela câmera, anexos privados e auditoria completa de consentimento LGPD.",
        highlights: [
          "Validação matemática de CPF em tempo real (rejeita CPFs inválidos na digitação)",
          "Preenchimento automático de endereço via ViaCEP + campo opcional de e-mail para ofertas/recibos",
          "Captura de Selfie KYC direto na câmera do celular (+25 pontos no score preliminar)",
          "Checkbox LGPD obrigatório com modal da Política de Privacidade e registro de data, hora e IP",
          "Reconhece links de convite (/pre-analise/:token) e indicações VIP (?ref=CODIGO)",
        ],
        steps: [
          {
            id: "s3-1",
            title: "Etapa 1 — Dados Pessoais, E-mail e CEP",
            detail:
              "Preencha nome, CPF válido, data de nascimento, WhatsApp, e-mail opcional e CEP (o endereço é completado automaticamente).",
          },
          {
            id: "s3-2",
            title: "Etapas 2 e 3 — Perfil Profissional e Comprometimento",
            detail:
              "Informe vínculo (CLT, Autônomo/MEI, PJ, Servidor), tempo de atuação, renda principal/extra, despesas e financiamentos existentes.",
          },
          {
            id: "s3-3",
            title: "Etapas 4 e 5 — Garantias (com Placa FIPE) e Condições",
            detail:
              "Se possuir veículo, imóvel ou bem quitado, marque a garantia e informe a placa opcional para avaliação FIPE na mesa de crédito.",
          },
          {
            id: "s3-4",
            title: "Etapa 6 — Selfie KYC, Documentos e Aceite LGPD",
            detail:
              "Tire a selfie segurando o documento, anexe RG/CNH, holerite/extrato, leia e marque o Termo LGPD e clique em Enviar para gerar o protocolo PRE-XXXX.",
          },
        ],
        proTip:
          "Se o CPF ou telefone estiver cadastrado na Lista Restritiva Interna com ação de 'Bloqueio', o envio é barrado automaticamente no servidor antes de entrar na fila.",
      },
      {
        id: "analise-real",
        number: "04",
        title: "Análise de Crédito Real: Bureau, IA OCR, FIPE & Antifraude",
        badge: "Mesa de Crédito",
        route: "/admin/pre-analises",
        routeLabel: "Ir para Pré-Análises",
        icon: <ShieldCheck size={18} />,
        summary:
          "Motor profissional de decisão que combina dados autodeclarados com fontes externas reais, leitura documental por Inteligência Artificial, preço oficial da Tabela FIPE e cruzamento antifraude interno.",
        highlights: [
          "Bureau de Crédito: Asaas Credit Bureau (Serasa), Assertiva Crédito Mix (OAuth2), Infosimples (Receita Federal) ou Modo Simulação",
          "IA Documental (OCR): Google Gemini 2.5 Flash (lê PDF e imagens) ou OpenAI Vision — cruza renda comprovada vs. declarada",
          "Tabela FIPE Oficial em tempo real (100% gratuita) para Carros, Motos e Caminhões",
          "Radar Antifraude Interno: detecta telefone, endereço, placa ou CPF repetidos em toda a base histórica",
          "Score Composto (0–1.000) com Regras de Corte (Hard Rules) + PDF completo do relatório",
        ],
        steps: [
          {
            id: "s4-1",
            title: "Abrir o Relatório Automático da Ficha",
            detail:
              "Em /admin/pre-analises, clique em 'Relatório' em qualquer protocolo recebido. Logo no topo o Radar Antifraude Interno já exibe se há alertas de vínculo cruzado.",
          },
          {
            id: "s4-2",
            title: "Executar Consulta de Bureau (CPF)",
            detail:
              "No bloco Análise de Crédito Real, clique em 'Consultar Bureau (CPF)' para verificar situação na Receita, score externo e restrições/protestos.",
          },
          {
            id: "s4-3",
            title: "Executar Auditoria Documental por IA e Tabela FIPE",
            detail:
              "Clique em 'Auditar Docs IA' para validar renda e indícios de adulteração nos anexos, e consulte a Tabela FIPE caso haja veículo em garantia.",
          },
          {
            id: "s4-4",
            title: "Aprovar, Converter em Cliente e Emitir Contrato",
            detail:
              "Ao clicar em 'Aprovar', você pode já emitir o primeiro contrato (valor, taxa mensal, prazo e modalidade). O cliente é criado automaticamente com Link Exclusivo e PIN de 6 dígitos.",
          },
        ],
        proTip:
          "No ambiente inicial, o Bureau vem configurado em 'Modo Simulação' para testes sem custo. Para consultas reais no Serasa/CPF, basta colar a chave de API em /admin/configuracoes.",
      },
      {
        id: "clientes-contratos",
        number: "05",
        title: "Clientes, Contratos, Parcelas & Score 0–1.000",
        badge: "Carteira",
        route: "/admin/clientes",
        routeLabel: "Abrir Clientes & Contratos",
        icon: <Users size={18} />,
        summary:
          "Controle completo de toda a carteira ativa e quitada, com motor de pontuação dinâmica que recompensa bons pagadores e alerta sobre risco crescente a cada baixa registrada.",
        highlights: [
          "Score interno de 0 a 1.000 em 5 faixas: Excelente, Bom, Regular, Ruim e Alto risco",
          "Gráfico de evolução histórica do score e possibilidade de ajuste manual (override) com justificativa",
          "Emissão de novos contratos em Tabela Price (parcelas fixas) ou Juros Mensais + Capital no final",
          "Kit Oficial de 3 PDFs White-Label por contrato: Contrato completo (Quadros I–V, CET, Cláusulas, Anexo I e Certificado Forense SHA-256), Termo de Autorização de Pagamento e Comprovante de Transação PIX (estilo QI Tech)",
          "Confirmação de Depósito PIX com disparo automático do E-mail 'Eba! Seu depósito foi realizado 💰' (com dica de desconto antecipado + card Indique e Ganhe) e notificação WhatsApp",
          "Baixa rápida de parcelas (total ou parcial) com geração automática de recibo e comissão de operador",
        ],
        steps: [
          {
            id: "s5-1",
            title: "Consultar a Ficha Completa do Cliente",
            detail:
              "Clique em qualquer cliente em /admin/clientes para ver score detalhado por pilar, limite sugerido, documentos anexados e contratos.",
          },
          {
            id: "s5-2",
            title: "Enviar o Link Exclusivo + PIN e Coletar Assinatura Digital",
            detail:
              "Envie o link individual (/cliente/cli-...) e o PIN pelo WhatsApp. Assim que o cliente assinar na tela, o Portal exibe a tela comemorativa 'Tudo certo! 🎉' com banner Indique e Ganhe e libera o Contrato + Termo assinados.",
          },
          {
            id: "s5-3",
            title: "Confirmar Depósito PIX & Disparar Kit de 3 Documentos",
            detail:
              "No card do contrato em /admin/clientes/:id, clique em 'Confirmar Depósito PIX', informe banco/chave destino e confirme. O sistema gera o Comprovante PIX (com Código de Autenticação UUID) e dispara o E-mail 'Eba! Seu depósito foi realizado 💰' + WhatsApp.",
          },
          {
            id: "s5-4",
            title: "Registrar Pagamentos e Acompanhar Recálculo",
            detail:
              "Ao dar baixa em uma parcela paga, o saldo devedor é atualizado na hora, a parcela sai da fila de cobrança e o score do cliente é recalculado automaticamente.",
          },
        ],
      },
      {
        id: "portal-cliente",
        number: "06",
        title: "Área Exclusiva do Cliente (PWA, Assinatura SHA-256 & PIX)",
        badge: "Experiência Cliente",
        route: "/cliente/cli-carlos-mendes-8f2a",
        routeLabel: "Ver Portal Demo",
        icon: <Smartphone size={18} />,
        summary:
          "Aplicativo individual estilo banco digital protegido por CPF + PIN, onde o cliente assina contratos com validade criptográfica, gera PIX atualizado e acompanha recibos sem depender de atendimento humano.",
        highlights: [
          "Cabeçalho moderno com botão de olho para ocultar/mostrar valores financeiros em locais públicos",
          "Assinatura Eletrônica na tela com captura de IP, data/hora, navegador e Hash SHA-256 impresso no PDF",
          "Geração de PIX Copia e Cola + QR Code com multa e juros moratórios atualizados automaticamente",
          "Instalável na tela inicial do Android e iOS como aplicativo (PWA)",
          "Exibe automaticamente os cards 'Indique e Ganhe' (bons pagadores) ou 'Acordo Self-Service' (atrasados)",
        ],
        steps: [
          {
            id: "s6-1",
            title: "Acessar com CPF e PIN de 6 dígitos",
            detail:
              "Para testar o portal demo agora, use CPF 111.222.333-44 e PIN 482910 (Carlos — bom pagador) ou /cliente/cli-bruno-ferreira-9d1e com CPF 333.444.555-66 e PIN 159357 (Bruno — com atraso para ver Acordo Self-Service).",
          },
          {
            id: "s6-2",
            title: "Assinar o Contrato Digitalmente na Tela",
            detail:
              "Clique em 'Assinar Contrato na Tela', desenhe a assinatura com o dedo ou mouse e confirme. O PDF passa a incluir o certificado digital com Hash SHA-256.",
          },
          {
            id: "s6-3",
            title: "Pagar Parcela via PIX e Baixar Recibo PDF",
            detail:
              "Toque em 'Pagar com PIX' para gerar o QR Code / Copia e Cola atualizado. Após compensação, o recibo em PDF fica disponível na aba 'Histórico de Pagamentos'.",
          },
        ],
      },
      {
        id: "cobrancas-whatsapp",
        number: "07",
        title: "Cobranças Automáticas WhatsApp & Trava CDC",
        badge: "Recuperação",
        route: "/admin/cobrancas",
        routeLabel: "Abrir Régua de Cobrança",
        icon: <BellRing size={18} />,
        summary:
          "Régua progressiva em 6 etapas que cobra no tom certo conforme os dias de atraso, para automaticamente quando o cliente paga e respeita a legislação do consumidor (CDC).",
        highlights: [
          "6 estágios editáveis: Antes do vencimento (-3d), No dia (0d), 1–5d, 6–15d, 16–30d e Acima de 30d",
          "Variáveis automáticas: {nome}, {valor}, {vencimento}, {dias_atraso}, {contrato}, {parcela}, {link_cliente}",
          "Trava de Horário Comercial (CDC): bloqueia disparos em lote fora do horário permitido (padrão 08h às 18h BRT, seg–sex)",
          "Compatível com wa.me (grátis), Evolution API (WhatsApp próprio), Z-API e Meta Cloud API + Cron diário 09h BRT",
          "Registro de respostas do cliente e promessas de pagamento com data combinada",
        ],
        steps: [
          {
            id: "s7-1",
            title: "Revisar a Fila Diária de Cobrança",
            detail:
              "Na aba 'Fila de Hoje', visualize todas as parcelas que vencerão em breve ou estão em atraso, já enquadradas na etapa correspondente.",
          },
          {
            id: "s7-2",
            title: "Disparar Individualmente ou em Lote",
            detail:
              "Clique no botão de WhatsApp de cada cliente (modo wa.me ou API) ou acione 'Executar Régua Agora' dentro do horário comercial.",
          },
          {
            id: "s7-3",
            title: "Personalizar Textos e Conectar API",
            detail:
              "Edite os 6 templates na aba 'Régua (6 Etapas)' e configure Evolution API, Z-API ou Meta Cloud na aba 'WhatsApp & Horário CDC'.",
          },
        ],
      },
      {
        id: "crm-reativacao",
        number: "08",
        title: "CRM de Reativação & Ofertas Estilo Facio (E-mail + WhatsApp)",
        badge: "Vendas Recorrentes",
        route: "/admin/campanhas",
        routeLabel: "Abrir CRM & Ofertas",
        icon: <Sparkles size={18} />,
        summary:
          "Transforma a base de bons pagadores em uma máquina de novos empréstimos recorrentes com gatilhos psicológicos criativos, E-mail HTML White-Label (no visual limpo da Facio) e disparo no WhatsApp.",
        highlights: [
          "Radar automático: detecta bons pagadores inativos, renovações VIP, pré-análises favoráveis pendentes e margem livre (nunca aborda inadimplentes!)",
          "5 campanhas criativas prontas: Alerta de Inatividade (Aversão à Perda), Mérito VIP, Reserva Expirando, Score VIP e PIX Relâmpago",
          "Botão 'Gerar Nova Copy Criativa': cria textos inéditos via IA (Gemini/OpenAI) ou biblioteca fintech rotativa",
          "E-mail HTML responsivo com a logo e cores da empresa + caixa 'Oferta disponível: R$ X' (envio via Resend, Brevo, Webhook ou Copiar HTML)",
          "Controle Anti-Spam (Cooldown): evita enviar ofertas repetidas ao mesmo cliente dentro do prazo configurado (padrão 15 dias)",
        ],
        steps: [
          {
            id: "s8-1",
            title: "Explorar o Radar de Oportunidades",
            detail:
              "Acesse /admin/campanhas e veja quantos clientes bons têm margem livre e o volume total de crédito potencial na mesa.",
          },
          {
            id: "s8-2",
            title: "Pré-visualizar E-mail Facio + WhatsApp e Disparar",
            detail:
              "Clique em 'Preview & Enviar' em qualquer cliente para ver o E-mail HTML White-Label lado a lado com o texto do WhatsApp, ajustar o valor da oferta e disparar nos 2 canais.",
          },
          {
            id: "s8-3",
            title: "Renovar Copies e Configurar Provedor de E-mail",
            detail:
              "Na aba 2, teste 'Gerar Nova Copy Criativa'; na aba 4, conecte Resend (até 3.000/mês grátis), Brevo (300/dia grátis) ou Webhook SMTP.",
          },
        ],
      },
      {
        id: "crescimento-antifraude",
        number: "09",
        title: "Indique e Ganhe, Acordos Self-Service & Radar Antifraude",
        badge: "Suíte Enterprise",
        route: "/admin/crescimento",
        routeLabel: "Abrir Central Enterprise",
        icon: <Handshake size={18} />,
        summary:
          "Central estratégica que combina aquisição viral de bons clientes, recuperação amigável de inadimplentes 24 horas por dia e proteção ativa contra golpes e duplicidades.",
        highlights: [
          "Indique e Ganhe: somente clientes acima do Score mínimo ganham link VIP; conversão automática de bônus + boost de limite",
          "Acordos Self-Service: clientes em atraso fecham quitação com desconto nos encargos ou parcelamento com entrada PIX direto no Portal",
          "Radar Antifraude Interno: cruza CPF, telefone, endereço e placa contra toda a base + Lista Restritiva com bloqueio automático",
        ],
        steps: [
          {
            id: "s9-1",
            title: "Aba 1 — Configurar Regras e Embaixadores do Indique e Ganhe",
            detail:
              "Defina o Score mínimo (ex.: 650), o valor do bônus (ex.: R$ 100) e o aumento de limite (ex.: R$ 500). Acompanhe indicações recebidas e marque bônus pagos.",
          },
          {
            id: "s9-2",
            title: "Aba 2 — Gerenciar Acordos Self-Service PIX",
            detail:
              "Configure o desconto máximo em multa/juros e parcelas máximas. Quando um cliente fechar acordo no Portal e pagar o PIX, clique em 'Confirmar PIX' para quitar ou reativar o contrato.",
          },
          {
            id: "s9-3",
            title: "Aba 3 — Administrar Lista Restritiva e Alertas de Fraude",
            detail:
              "Cadastre CPFs ou telefones problemáticos como 'Bloqueio Automático' ou 'Alerta' e acompanhe todas as fichas sinalizadas por vínculos cruzados.",
          },
        ],
      },
      {
        id: "lucro-real-dre",
        number: "10",
        title: "Painel de Lucro Real (DRE) & Fluxo de Caixa 30/60/90 Dias",
        badge: "Exclusivo Dono",
        route: "/admin/financeiro",
        routeLabel: "Abrir Lucro Real (DRE)",
        icon: <Landmark size={18} />,
        summary:
          "Visão financeira executiva (blindada contra operadores) que separa claramente capital devolvido de lucro líquido em juros, projeta o caixa dos próximos 90 dias e exporta para Excel/CSV.",
        highlights: [
          "Separação exata: Capital na Rua × Capital Recuperado × Lucro Líquido em Juros",
          "Indicadores profissionais: ROI Real da Carteira (%) e Taxa de Inadimplência Real > 30 dias (NPL %)",
          "Previsão de Caixa em 3 janelas: Próximos 30 dias, 31 a 60 dias e 61 a 90 dias",
          "Gráfico comparativo mensal e botão 'Exportar Excel / CSV' com extrato completo e comissões",
        ],
        steps: [
          {
            id: "s10-1",
            title: "Analisar Lucro Líquido vs. Capital Devolvido",
            detail:
              "Acompanhe nos cards superiores quanto de lucro real em juros entrou no mês sem confundir com o capital principal que retornou.",
          },
          {
            id: "s10-2",
            title: "Planejar Reinvestimento com a Previsão 30/60/90d",
            detail:
              "Use as 3 janelas futuras de recebíveis para saber quanto poderá emprestar novamente nas próximas semanas.",
          },
          {
            id: "s10-3",
            title: "Exportar Extrato para Planilha ou Contabilidade",
            detail:
              "Clique em 'Exportar Excel / CSV' para baixar todos os pagamentos já separados em Capital, Juros, Operador responsável e Comissão.",
          },
        ],
      },
      {
        id: "equipe-config-backup",
        number: "11",
        title: "Equipe Blindada (Dono × Operador), Configurações & Backup",
        badge: "Segurança & Governança",
        route: "/admin/configuracoes",
        routeLabel: "Abrir Configurações",
        icon: <Settings size={18} />,
        summary:
          "Permite escalar sua operação contratando atendentes e cobradores com cálculo automático de comissão, protegendo dados sensíveis de faturamento e impedindo cópia da carteira de clientes.",
        highlights: [
          "Blindagem real no servidor (HTTP 403) e no menu: Operadores NÃO veem DRE/Lucro, NÃO veem Equipe, NÃO alteram Configurações e NÃO baixam Backup",
          "Cálculo automático de comissão sobre cada baixa registrada pelo operador",
          "Backup Completo em .json com 1 clique (conformidade Cláusula 8.6 e portabilidade LGPD)",
          "Ferramenta 'Limpar Dados de Demonstração' (confirmação LIMPAR) para entregar base zerada mantendo configurações",
        ],
        steps: [
          {
            id: "s11-1",
            title: "Cadastrar Operadores em /admin/crescimento → Aba 4 (Equipe)",
            detail:
              "Informe nome, e-mail, senha e % de comissão. O operador acessa em /admin selecionando a aba 'Operador / Cobrador' (demo pronto: operador@credgestao.com.br / op1234).",
          },
          {
            id: "s11-2",
            title: "Configurar Chaves de PIX, Bureau e IA em /admin/configuracoes",
            detail:
              "Insira sua Chave PIX (ou Asaas/Woovi/Mercado Pago), credenciais de Bureau e chave Gemini/OpenAI quando desejar ativar consultas em produção.",
          },
          {
            id: "s11-3",
            title: "Realizar Backups Periódicos e Limpeza Demo",
            detail:
              "Baixe periodicamente o arquivo .json em 'Backup Completo dos Dados'. Antes de iniciar com clientes reais, use 'Limpar Dados de Demonstração' digitando LIMPAR.",
          },
        ],
      },
      {
        id: "master-implantacao",
        number: "12",
        title: "Guia Exclusivo de Implantação White-Label (Proprietários)",
        badge: "Uso Interno /master",
        route: "/master",
        routeLabel: "Voltar ao Painel Master",
        icon: <Layers size={18} />,
        summary:
          "Seção técnica exclusiva aberta a partir do Painel Master para personalizar completamente cada empresa compradora (Cliente A, Cliente B...) em minutos, sem alterar código-fonte.",
        highlights: [
          "Altera Nome do Sistema/Marca (ex.: CredJá), Razão Social, CNPJ, endereço, contatos e Logos (Modo Claro e Escuro)",
          "5 Layouts Estruturais Diferenciados (NuFácil Clássico, Editorial Full-Banner + Top Nav, Conversão Direta, Private Executivo com Sidebar Direita e Super-App Flutuante)",
          "6 Temas prontos + Modo Dark + cores primária/destaque e estilo de bordas livres com preview ao vivo",
          "Controle de Licença Ativa / Suspensa (Cláusula 8.4) + redefinição da senha do cliente (/admin)",
          "Esquema SQL consolidado pronto para VPS/Docker em database/schema_completo_producao.sql (19 tabelas / 21 índices)",
        ],
        steps: [
          {
            id: "s12-1",
            title: "Configurar Identidade White-Label (Aba 1 do /master)",
            detail:
              "Preencha Nome Fantasia/Sistema, Razão Social, CNPJ, endereço, contatos, Logos Claro/Escuro e Política LGPD específica da contratante.",
          },
          {
            id: "s12-2",
            title: "Escolher 1 dos 5 Layouts Estruturais + Tema/Cores (Aba 2)",
            detail:
              "Selecione uma arquitetura visual distinta para cada cliente comprador, combine com um dos 6 temas ou cores personalizadas e valide ao vivo.",
          },
          {
            id: "s12-3",
            title: "Definir Senhas e Licença (Aba 3) + Limpar Demo",
            detail:
              "Defina a senha inicial do cliente, fixe MASTER_PASSWORD nas variáveis de ambiente do servidor e limpe os dados demo antes da entrega.",
          },
        ],
        masterOnly: true,
      },
    ],
    [companyName]
  );

  const visibleSections = useMemo(() => {
    const base = sections.filter((s) => (s.masterOnly ? isMasterGuide : true));
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.badge.toLowerCase().includes(q) ||
        s.highlights.some((h) => h.toLowerCase().includes(q)) ||
        s.steps.some(
          (st) => st.title.toLowerCase().includes(q) || st.detail.toLowerCase().includes(q)
        )
    );
  }, [sections, isMasterGuide, query]);

  const totalSteps = useMemo(
    () => visibleSections.reduce((acc, s) => acc + s.steps.length, 0),
    [visibleSections]
  );
  const doneSteps = useMemo(
    () =>
      visibleSections.reduce(
        (acc, s) => acc + s.steps.filter((st) => Boolean(completedSteps[st.id])).length,
        0
      ),
    [visibleSections, completedSteps]
  );
  const progressPct = totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : 0;

  const faqs = [
    {
      q: "O cliente consegue alterar a logomarca, CNPJ ou tema no painel /admin?",
      a: "Não. Toda a identidade White-Label (nome do sistema, CNPJ, logotipos, layout estrutural e tema) é protegida para evitar desconfiguração acidental pelo cliente final.",
    },
    {
      q: "Um Operador/Cobrador consegue ver quanto a empresa lucra ou exportar a lista de clientes?",
      a: "Não! A blindagem funciona tanto na interface quanto na API do servidor (HTTP 403). Operadores trabalham em Pré-Análises, Cobranças, CRM e Indique/Acordos, mas não têm acesso ao DRE/Lucro Real, Equipe, Configurações nem ao Backup.",
    },
    {
      q: "Preciso pagar por Bureau ou E-mail logo no primeiro dia para usar o sistema?",
      a: "Não. O sistema já funciona 100% desde o primeiro minuto usando Score Interno, Tabela FIPE oficial gratuita, PIX EMV com sua própria chave, WhatsApp via wa.me, Modo Simulação de Bureau e Modo Preview/Copiar HTML de E-mail. Quando quiser automatizar 100%, basta adicionar chaves de Asaas/Assertiva, Evolution API, Gemini ou Resend/Brevo.",
    },
    {
      q: "Como gerar um PDF deste Manual Completo com a marca da empresa?",
      a: "Clique no botão 'Salvar / Imprimir PDF' no topo desta página e escolha 'Salvar como PDF' no navegador. O layout de impressão oculta automaticamente os menus laterais e gera um manual editorial limpo com a marca e rodapé oficial.",
    },
    {
      q: "Onde ficam os backups e a estrutura do banco de dados?",
      a: "Pela interface, o Gestor (Dono) baixa o Backup Completo (.json) em 1 clique em /admin/configuracoes. No código-fonte, toda a estrutura PostgreSQL (19 tabelas e 21 índices) está organizada nas 8 migrações oficiais e no arquivo consolidado database/schema_completo_producao.sql.",
    },
  ];

  return (
    <div className="lp-page doc-page">
      {/* Top Navbar (Hidden in Print) */}
      <header className="lp-nav doc-no-print">
        <div className="lp-nav-inner">
          <Link to="/" className="flex-row" aria-label="Início">
            <BrandMark logoDataUrl={activeLogo} label={branding.brandInitials} />
            <div>
              <div className="fw-700" style={{ fontSize: 16.5, letterSpacing: "-0.03em" }}>
                {companyName}
              </div>
              <div className="text-xs text-muted">Manual Interativo &amp; Guia de Operação</div>
            </div>
          </Link>

          <div className="flex-row flex-wrap">
            <ThemeToggleButton />
            <Link to="/admin" className="btn btn-secondary btn-sm">
              <Lock size={14} /> Painel Admin
            </Link>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => window.print()}
            >
              <Printer size={14} /> Salvar / Imprimir PDF
            </button>
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      <section className="doc-hero">
        <div className="doc-container">
          <div className="flex-between flex-wrap" style={{ gap: 24 }}>
            <div style={{ maxWidth: 680 }}>
              <div className="flex-row flex-wrap" style={{ marginBottom: 12 }}>
                <span className="badge badge-info">
                  <BookOpen size={12} /> Manual Oficial Interativo
                </span>
                {isMasterGuide && (
                  <span className="badge badge-warning">Modo Implantação Master Ativo</span>
                )}
              </div>
              <h1
                style={{
                  margin: "0 0 12px",
                  fontSize: "clamp(28px, 3.6vw, 42px)",
                  fontWeight: 800,
                  letterSpacing: "-0.04em",
                  lineHeight: 1.08,
                }}
              >
                Manual Completo da Plataforma {companyName}
              </h1>
              <p className="text-secondary" style={{ margin: 0, fontSize: 16, lineHeight: 1.6 }}>
                Guia passo a passo de todos os módulos — da captação com simulador até Análise Real,
                Assinatura SHA-256, PIX, Cobrança WhatsApp, CRM estilo Facio, Indique e Ganhe,
                Acordos Self-Service, Radar Antifraude, DRE de Lucro Real e Equipe Blindada.
              </p>
            </div>

            {/* Interactive Checklist Progress Widget */}
            <div className="card doc-progress-card doc-no-print">
              <div className="flex-between">
                <span className="text-xs fw-700 text-muted">SEU PROGRESSO NO MANUAL</span>
                <span className="mono fw-700" style={{ color: "var(--brand-primary)" }}>
                  {progressPct}%
                </span>
              </div>
              <div className="progress-track" style={{ margin: "10px 0 8px" }}>
                <div className="progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
              <div className="flex-between text-xs text-muted">
                <span>
                  <strong>{doneSteps}</strong> de {totalSteps} passos concluídos
                </span>
                {doneSteps > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: "2px 8px", fontSize: 11.5 }}
                    onClick={resetChecklist}
                  >
                    Zerar
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Search Bar */}
          <div className="doc-search-wrap doc-no-print">
            <Search size={17} className="doc-search-icon" />
            <input
              type="search"
              className="form-input doc-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar no manual... (ex: PIX, Facio, Serasa, DRE, operador, indique, acordo, LGPD, backup)"
            />
          </div>
        </div>
      </section>

      {/* Main Content Layout: Sticky Sidebar TOC + Chapters */}
      <div className="doc-container doc-grid">
        {/* Sticky Index (Hidden in Print) */}
        <aside className="doc-toc doc-no-print">
          <div className="card stack-sm" style={{ padding: 16 }}>
            <div className="text-xs fw-700 text-muted" style={{ padding: "4px 8px" }}>
              ÍNDICE DE MÓDULOS ({visibleSections.length})
            </div>
            {visibleSections.map((sec) => {
              const secDone = sec.steps.every((st) => Boolean(completedSteps[st.id]));
              return (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className={`doc-toc-link ${activeSection === sec.id ? "active" : ""}`}
                  onClick={() => setActiveSection(sec.id)}
                >
                  <span className="mono text-xs" style={{ opacity: 0.72 }}>
                    {sec.number}
                  </span>
                  <span style={{ flex: 1 }}>{sec.title}</span>
                  {secDone && (
                    <CheckCircle2 size={14} style={{ color: "var(--brand-mint)", flexShrink: 0 }} />
                  )}
                </a>
              );
            })}
            <a
              href="#matriz-permissoes"
              className={`doc-toc-link ${activeSection === "matriz-permissoes" ? "active" : ""}`}
              onClick={() => setActiveSection("matriz-permissoes")}
            >
              <span className="mono text-xs" style={{ opacity: 0.72 }}>
                ★
              </span>
              <span>Matriz de Permissões</span>
            </a>
            <a
              href="#faq-manual"
              className={`doc-toc-link ${activeSection === "faq-manual" ? "active" : ""}`}
              onClick={() => setActiveSection("faq-manual")}
            >
              <span className="mono text-xs" style={{ opacity: 0.72 }}>
                ?
              </span>
              <span>Perguntas Frequentes</span>
            </a>
          </div>
        </aside>

        {/* Chapters Column */}
        <main className="stack-lg">
          {visibleSections.length === 0 ? (
            <div className="card empty-state">
              Nenhum módulo encontrado para <strong>"{query}"</strong>. Limpe a busca para ver todos
              os capítulos.
            </div>
          ) : (
            visibleSections.map((sec) => (
              <article key={sec.id} id={sec.id} className="card stack-md doc-chapter">
                <div className="flex-between flex-wrap">
                  <div className="flex-row">
                    <div className="kpi-icon purple">{sec.icon}</div>
                    <div>
                      <div className="flex-row flex-wrap" style={{ gap: 8 }}>
                        <span className="mono text-xs fw-700" style={{ color: "var(--brand-primary)" }}>
                          MÓDULO {sec.number}
                        </span>
                        <span className="badge badge-neutral">{sec.badge}</span>
                      </div>
                      <h2 style={{ margin: "2px 0 0", fontSize: 21, fontWeight: 800, letterSpacing: "-0.025em" }}>
                        {sec.title}
                      </h2>
                    </div>
                  </div>

                  {sec.route && (
                    <Link
                      to={sec.route}
                      className="btn btn-secondary btn-sm doc-no-print"
                    >
                      {sec.routeLabel || "Abrir Módulo"} <ArrowRight size={13} />
                    </Link>
                  )}
                </div>

                <p className="text-secondary" style={{ margin: 0, lineHeight: 1.65 }}>
                  {sec.summary}
                </p>

                {/* Highlights */}
                <div
                  style={{
                    background: "var(--bg-canvas)",
                    border: "1px solid var(--border-subtle)",
                    borderRadius: 14,
                    padding: 16,
                  }}
                >
                  <div className="text-xs fw-700 text-muted" style={{ marginBottom: 8 }}>
                    PRINCIPAIS RECURSOS DESTE MÓDULO
                  </div>
                  <div className="stack-sm">
                    {sec.highlights.map((h, i) => (
                      <div key={i} className="flex-row text-sm" style={{ alignItems: "flex-start" }}>
                        <CheckCircle2
                          size={15}
                          style={{ color: "var(--brand-mint)", marginTop: 2, flexShrink: 0 }}
                        />
                        <span>{h}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Interactive Step-by-Step Checklist */}
                <div className="stack-sm">
                  <div className="text-xs fw-700 text-muted">
                    PASSO A PASSO INTERATIVO (CLIQUE PARA MARCAR COMO CONCLUÍDO)
                  </div>
                  {sec.steps.map((st) => {
                    const checked = Boolean(completedSteps[st.id]);
                    return (
                      <button
                        key={st.id}
                        type="button"
                        className={`doc-step-btn ${checked ? "done" : ""}`}
                        onClick={() => toggleStep(st.id)}
                      >
                        <span className="doc-step-check" aria-hidden="true">
                          {checked ? (
                            <CheckSquare size={18} style={{ color: "var(--brand-mint)" }} />
                          ) : (
                            <Square size={18} style={{ color: "var(--ink-muted)" }} />
                          )}
                        </span>
                        <div style={{ textAlign: "left", flex: 1 }}>
                          <div className="fw-700 text-sm">{st.title}</div>
                          <div className="text-xs text-secondary" style={{ marginTop: 3, lineHeight: 1.55 }}>
                            {st.detail}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {sec.proTip && (
                  <div className="alert alert-info text-xs">
                    <Sparkles size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>
                      <strong>Dica prática:</strong> {sec.proTip}
                    </span>
                  </div>
                )}
              </article>
            ))
          )}

          {/* Permissions Matrix Card */}
          <section id="matriz-permissoes" className="card stack-md doc-chapter">
            <div className="flex-row">
              <div className="kpi-icon mint">
                <ShieldAlert size={18} />
              </div>
              <div>
                <h2 className="card-title" style={{ fontSize: 20 }}>
                  Matriz de Permissões &amp; Blindagem de Carteira
                </h2>
                <div className="text-xs text-muted">
                  Entenda exatamente o que cada perfil pode visualizar e executar no sistema.
                </div>
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Recurso / Módulo</th>
                    <th>Cliente Final</th>
                    <th>Operador / Cobrador</th>
                    <th>Gestor (Dono)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="fw-600">Simulador &amp; Pré-Análise KYC/LGPD</td>
                    <td><span className="badge badge-success">Sim</span></td>
                    <td><span className="badge badge-success">Analisa / Aprova</span></td>
                    <td><span className="badge badge-success">Total</span></td>
                  </tr>
                  <tr>
                    <td className="fw-600">Portal do Cliente (Assinatura, PIX, Indique, Acordos)</td>
                    <td><span className="badge badge-success">Própria conta</span></td>
                    <td><span className="badge badge-neutral">Envia link</span></td>
                    <td><span className="badge badge-success">Total</span></td>
                  </tr>
                  <tr>
                    <td className="fw-600">Cobranças WhatsApp &amp; CRM Reativação (Facio)</td>
                    <td><span className="badge badge-neutral">Recebe</span></td>
                    <td><span className="badge badge-success">Opera</span></td>
                    <td><span className="badge badge-success">Total</span></td>
                  </tr>
                  <tr>
                    <td className="fw-600">Baixa de Pagamentos + Comissão Automática</td>
                    <td><span className="badge badge-neutral">—</span></td>
                    <td><span className="badge badge-success">Registra (+comissão)</span></td>
                    <td><span className="badge badge-success">Total</span></td>
                  </tr>
                  <tr>
                    <td className="fw-600">Painel de Lucro Real (DRE) &amp; Exportar CSV</td>
                    <td><span className="badge badge-danger">Bloqueado</span></td>
                    <td><span className="badge badge-danger">Blindado (HTTP 403)</span></td>
                    <td><span className="badge badge-success">Exclusivo</span></td>
                  </tr>
                  <tr>
                    <td className="fw-600">Gestão de Equipe, Configurações, Backup &amp; Reset Demo</td>
                    <td><span className="badge badge-danger">Bloqueado</span></td>
                    <td><span className="badge badge-danger">Blindado (HTTP 403)</span></td>
                    <td><span className="badge badge-success">Exclusivo</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Interactive FAQ Accordion */}
          <section id="faq-manual" className="card stack-md doc-chapter">
            <div className="flex-row">
              <div className="kpi-icon purple">
                <HelpCircle size={18} />
              </div>
              <div>
                <h2 className="card-title" style={{ fontSize: 20 }}>
                  Perguntas Frequentes (FAQ)
                </h2>
                <div className="text-xs text-muted">
                  Respostas diretas para as dúvidas mais comuns na operação diária.
                </div>
              </div>
            </div>

            <div className="stack-sm">
              {faqs.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={idx}
                    style={{
                      border: "1px solid var(--border-subtle)",
                      borderRadius: 14,
                      background: "var(--bg-canvas)",
                      overflow: "hidden",
                    }}
                  >
                    <button
                      type="button"
                      className="flex-between"
                      style={{
                        width: "100%",
                        padding: "14px 18px",
                        border: "none",
                        background: "transparent",
                        cursor: "pointer",
                        textAlign: "left",
                        color: "var(--ink-primary)",
                        fontWeight: 700,
                        fontSize: 14,
                      }}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                    >
                      <span>{item.q}</span>
                      {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                    {isOpen && (
                      <div
                        className="text-sm text-secondary"
                        style={{
                          padding: "0 18px 16px",
                          lineHeight: 1.6,
                          borderTop: "1px solid var(--border-subtle)",
                          paddingTop: 12,
                        }}
                      >
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Quick Action Footer */}
          <div className="lp-cta-banner doc-no-print">
            <div>
              <h2 style={{ margin: "0 0 6px", fontSize: 24, fontWeight: 800 }}>
                Pronto para colocar a operação para rodar?
              </h2>
              <p style={{ margin: 0, fontSize: 14.5, color: "rgba(255,255,255,0.86)" }}>
                Salve este manual em PDF para sua equipe ou acesse o Painel Administrativo agora.
              </p>
            </div>
            <div className="flex-row flex-wrap">
              <button
                type="button"
                className="btn btn-white"
                onClick={() => window.print()}
              >
                <Printer size={15} /> Salvar Manual em PDF
              </button>
              <Link to="/admin" className="portal-hero-btn" style={{ padding: "12px 20px" }}>
                <ExternalLink size={15} /> Abrir Painel Admin
              </Link>
            </div>
          </div>
        </main>
      </div>

      <DeveloperCredits variant="bar" />
    </div>
  );
}
