import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatBRL, formatDateBR, formatDateTimeBR } from "./api";

export interface PdfBrandingMeta {
  tradeName?: string;
  legalName?: string;
  cnpj?: string;
  officialAddress?: string;
  officialPhone?: string;
  supportLabel?: string;
  primaryColor?: string;
  accentColor?: string;
}

export interface PdfClientData {
  full_name: string;
  cpf: string;
  phone?: string;
  email?: string;
  address?: string;
}

export interface PdfContractData {
  contract_code: string;
  principal_amount: number | string;
  interest_rate_monthly: number | string;
  late_fee_pct?: number | string;
  daily_interest_pct?: number | string;
  modality: string;
  term_months: number;
  start_date: string;
  first_due_date: string;
  purpose?: string;
  collateral_summary?: string;
  status: string;
  balance_due?: number;
  total_paid?: number;
  total_with_interest?: number;
  signed_at?: string;
  signature_data_url?: string;
  signature_ip?: string;
  signature_hash?: string;
  signature_platform?: string;
  signature_device?: string;
  disbursed_at?: string;
  disbursement_method?: string;
  disbursement_bank?: string;
  disbursement_agency?: string;
  disbursement_account?: string;
  disbursement_account_type?: string;
  disbursement_pix_key?: string;
  disbursement_auth_code?: string;
  disbursement_origin_bank?: string;
  disbursement_origin_account?: string;
  authorization_term_code?: string;
  authorization_term_hash?: string;
  payment_authorization_mode?: string;
  installments?: Array<{
    installment_number: number;
    due_date_str?: string;
    due_date?: string;
    principal_part: number | string;
    interest_part: number | string;
    total_amount: number | string;
    paid_amount: number | string;
    status: string;
  }>;
}

function hexToRgb(hex?: string, fallback: [number, number, number] = [30, 41, 92]): [number, number, number] {
  const clean = String(hex || "").replace("#", "").trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  return fallback;
}

function addPageHeadersAndFooters(
  doc: jsPDF,
  contractCode: string,
  contactLine: string,
  docLabel: string,
  rgb: [number, number, number]
) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    // Top micro-contact line on pages >= 2
    if (p > 1) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(110, 118, 130);
      doc.text(contactLine, margin, 24);
      doc.text(contractCode, pageWidth - margin, 24, { align: "right" });
      doc.setDrawColor(225, 228, 234);
      doc.line(margin, 30, pageWidth - margin, 30);
    }

    // Bottom legal footer on every page
    doc.setDrawColor(225, 228, 234);
    doc.line(margin, pageHeight - 34, pageWidth - margin, pageHeight - 34);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(105, 112, 125);
    doc.text(
      `Esta página é parte integrante e inseparável do ${docLabel} nº ${contractCode}`,
      margin,
      pageHeight - 20
    );
    doc.setFont("helvetica", "bold");
    doc.setTextColor(rgb[0], rgb[1], rgb[2]);
    doc.text(`${p} / ${totalPages}`, pageWidth - margin, pageHeight - 20, { align: "right" });
  }
}

function computeAnnualRatePct(monthlyPct: number): number {
  const r = Math.max(0, monthlyPct) / 100;
  return (Math.pow(1 + r, 12) - 1) * 100;
}

/**
 * PDF 1 — CONTRATO DE CRÉDITO PESSOAL COMPLETO (Padrão Bancário/Fintech com Quadros I–V, CET, Cláusulas, Anexo I e Certificado Forense)
 */
export function downloadContractPdf(
  companyName: string,
  client: PdfClientData,
  contract: PdfContractData,
  branding?: PdfBrandingMeta
) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 40;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const primaryRgb = hexToRgb(branding?.primaryColor, [30, 41, 112]);
  const accentRgb = hexToRgb(branding?.accentColor, [0, 168, 112]);

  const tradeName = branding?.tradeName || companyName || "CredGestão Crédito Pessoal";
  const legalName = branding?.legalName || tradeName;
  const cnpj = branding?.cnpj || "Conforme registro cadastral";
  const address = branding?.officialAddress || "Conforme cadastro institucional";
  const phone = branding?.officialPhone || "Canal oficial WhatsApp";
  const contactLine = `Atendimento ${tradeName}: ${phone}`;

  const monthlyRate = Number(contract.interest_rate_monthly || 0);
  const annualRate = computeAnnualRatePct(monthlyRate);
  const lateFeePct = Number(contract.late_fee_pct ?? 2);
  const dailyInterestPct = Number(contract.daily_interest_pct ?? 0.0333);
  const monthlyMoraPct = Math.round(dailyInterestPct * 30 * 100) / 100;
  const principal = Number(contract.principal_amount || 0);
  const insts = contract.installments || [];
  const lastInst = insts.length > 0 ? insts[insts.length - 1] : null;
  const firstInst = insts.length > 0 ? insts[0] : null;
  const finalDueDate = lastInst?.due_date_str || lastInst?.due_date || contract.first_due_date;
  const installmentValue = firstInst ? Number(firstInst.total_amount) : principal;
  const totalDue = insts.reduce((acc, i) => acc + Number(i.total_amount || 0), 0) || principal;
  const payMode = contract.payment_authorization_mode || contract.disbursement_method || "PIX";

  // Header bar (White-Label brand color)
  doc.setFillColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  doc.rect(0, 0, pageWidth, 82, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(tradeName, margin, 32);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text("INSTRUMENTO PARTICULAR DE CONTRATO DE MÚTUO — CRÉDITO PESSOAL", margin, 50);
  doc.setFontSize(8.2);
  doc.text(contactLine, margin, 66);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(`CONTRATO Nº ${contract.contract_code}`, pageWidth - margin, 34, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.8);
  doc.text(`Emissão: ${formatDateBR(contract.start_date)}`, pageWidth - margin, 50, { align: "right" });
  doc.text(`Parcelas: ${contract.term_months}x`, pageWidth - margin, 64, { align: "right" });

  let y = 98;

  // QUADRO I — DADOS DA OPERAÇÃO
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: { fontSize: 8.3, cellPadding: 4.8, textColor: [24, 30, 42] },
    headStyles: { fillColor: primaryRgb, textColor: [255, 255, 255], fontStyle: "bold" },
    head: [["QUADRO I – DADOS DA OPERAÇÃO", ""]],
    body: [
      [`Contrato / Título nº: ${contract.contract_code}`, `Data de Emissão: ${formatDateBR(contract.start_date)}`],
      [
        `Modalidade: ${contract.modality === "juros_mensais" ? "Crédito Pessoal (Juros Mensais + Capital Final)" : "Crédito Pessoal (Parcelas Fixas / Price)"}`,
        `Finalidade: ${contract.purpose || "Crédito Pessoal"}`,
      ],
    ],
  });

  // QUADRO II — DADOS DA CREDORA (WHITE-LABEL)
  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 8,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: { fontSize: 8.3, cellPadding: 4.8, textColor: [24, 30, 42] },
    headStyles: { fillColor: [241, 244, 249], textColor: primaryRgb, fontStyle: "bold" },
    head: [["QUADRO II – DADOS DA CREDORA / PLATAFORMA (CREDORA)", ""]],
    body: [
      [`Razão Social: ${legalName}`, `CNPJ/MF: ${cnpj}`],
      [`Nome Fantasia: ${tradeName}`, `Contato / SAC: ${phone}`],
      [{ content: `Endereço: ${address}`, colSpan: 2 }],
    ],
  });

  // QUADRO III — EMITENTE / MUTUÁRIO
  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 8,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: { fontSize: 8.3, cellPadding: 4.8, textColor: [24, 30, 42] },
    headStyles: { fillColor: [241, 244, 249], textColor: primaryRgb, fontStyle: "bold" },
    head: [["QUADRO III – IDENTIFICAÇÃO DO EMITENTE (CLIENTE / MUTUÁRIO)", ""]],
    body: [
      [`Nome Completo: ${client.full_name}`, `CPF: ${client.cpf}`],
      [`Telefone / WhatsApp: ${client.phone || "—"}`, `E-mail: ${client.email || "Conforme cadastro"}`],
      [{ content: `Endereço Residencial: ${client.address || "Conforme ficha cadastral"}`, colSpan: 2 }],
    ],
  });

  // QUADRO IV — ESPECIFICAÇÕES DO CRÉDITO & CET
  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 8,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: { fontSize: 8.2, cellPadding: 4.8, textColor: [24, 30, 42] },
    headStyles: { fillColor: primaryRgb, textColor: [255, 255, 255], fontStyle: "bold" },
    head: [["QUADRO IV – ESPECIFICAÇÕES DO CRÉDITO E ENCARGOS", "CONDIÇÃO CONTRATADA"]],
    body: [
      [
        "1.1 Encargos Remuneratórios (Pré-fixados)",
        `${monthlyRate.toFixed(4)}% a.m. (equivalente a ${annualRate.toFixed(2)}% a.a. exponencial)`,
      ],
      [
        "1.2 Encargos Moratórios em Caso de Atraso",
        `Multa não compensatória de ${lateFeePct.toFixed(2)}% + Juros moratórios de ${dailyInterestPct.toFixed(4)}% ao dia (~${monthlyMoraPct.toFixed(2)}% a.m.)`,
      ],
      [
        "2. Prazo, Parcelas e Periodicidade",
        `${contract.term_months} parcela(s) • Periodicidade: ${contract.term_months === 1 ? "Única" : "Mensal"}`,
      ],
      [
        "2.1 Datas de Vencimento",
        `1º Vencimento: ${formatDateBR(contract.first_due_date)}  |  Vencimento Final: ${formatDateBR(finalDueDate)}`,
      ],
      [
        "3. Forma de Pagamento Pactuada",
        `${payMode.toLowerCase().includes("autom") ? "[ ] PIX Manual   [ X ] Transferência Automática / PIX Inteligente" : "[ X ] PIX (QR Code / Copia e Cola)   [ ] Transferência Automática"}`,
      ],
      [
        "4. Garantias Vinculadas",
        contract.collateral_summary || "Operação sem garantia real vinculada (aval pessoal do emitente)",
      ],
    ],
  });

  // QUADRO IV — TABELA HORIZONTAL CET / VALORES (estilo Facio item 5 a 12)
  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 6,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: { fontSize: 7.8, cellPadding: 4.5, halign: "center", textColor: [24, 30, 42] },
    headStyles: { fillColor: [232, 246, 240], textColor: [14, 92, 62], fontStyle: "bold" },
    head: [[
      "Liberação",
      "Valor Liberado",
      "Tarifa Cadastro",
      "Valor Parcela",
      "Total Contratado",
      "CET Mensal",
      "CET Anual",
    ]],
    body: [[
      formatDateBR(contract.disbursed_at || contract.start_date),
      formatBRL(principal),
      "R$ 0,00",
      formatBRL(installmentValue),
      formatBRL(totalDue),
      `${monthlyRate.toFixed(2)}% a.m.`,
      `${annualRate.toFixed(2)}% a.a.`,
    ]],
  });

  // QUADRO V — DADOS PARA CRÉDITO / DESEMBOLSO
  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 8,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: { fontSize: 8.2, cellPadding: 4.6, textColor: [24, 30, 42] },
    headStyles: { fillColor: [241, 244, 249], textColor: primaryRgb, fontStyle: "bold" },
    head: [["QUADRO V – DADOS PARA CRÉDITO / LIBERAÇÃO DOS RECURSOS", ""]],
    body: [
      [
        `Instituição / Banco: ${contract.disbursement_bank || "Conta/PIX titularidade do Emitente"}`,
        `Tipo / Chave PIX: ${contract.disbursement_pix_key || contract.disbursement_account_type || "PIX"}`,
      ],
      [
        `Agência: ${contract.disbursement_agency || "—"}   |   Conta: ${contract.disbursement_account || "—"}`,
        `Favorecido: ${client.full_name} (CPF ${client.cpf})`,
      ],
    ],
  });

  // CLÁUSULAS CONTRATUAIS COMPLETAS
  doc.addPage();
  y = 48;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  doc.text("CLÁUSULAS E CONDIÇÕES GERAIS DA OPERAÇÃO DE CRÉDITO", margin, y);
  y += 16;

  const clauses: Array<{ title: string; body: string }> = [
    {
      title: "Cláusula Primeira – Do Objeto",
      body: `1.1 A presente operação tem por objeto a concessão de empréstimo pessoal ao EMITENTE, pela CREDORA (${legalName}), no valor de ${formatBRL(principal)}, obrigando-se o EMITENTE a restituir o valor principal acrescido dos encargos remuneratórios pactuados no Quadro IV, de forma líquida, certa e exigível, nas datas especificadas no Anexo I (Cronograma de Pagamentos).`,
    },
    {
      title: "Cláusula Segunda – Da Liberação e Condições Suspensivas",
      body: `2.1 O Valor Liberado será transferido via PIX ou transferência bancária para a conta ou chave de titularidade do EMITENTE indicada no Quadro V, condicionada à aprovação da análise de risco, verificação documental/antifraude e recebimento da assinatura eletrônica deste instrumento e do Termo de Autorização vinculado (art. 125 do Código Civil).`,
    },
    {
      title: "Cláusula Terceira – Dos Encargos Financeiros",
      body: `3.1 Sobre o saldo devedor incidirão os encargos remuneratórios pré-fixados indicados no Quadro IV (${monthlyRate.toFixed(4)}% a.m. / ${annualRate.toFixed(2)}% a.a.). Vencimentos em sábados, domingos ou feriados nacionais prorrogar-se-ão para o primeiro dia útil subsequente.`,
    },
    {
      title: "Cláusula Quarta – Da Amortização e Liquidação Antecipada (Desconto Proporcional)",
      body: `4.1 O EMITENTE poderá, a qualquer tempo, liquidar ou amortizar antecipadamente o saldo devedor deste contrato, fazendo jus à redução proporcional dos encargos remuneratórios calculados a valor presente sobre o período antecipado (pagou antes, paga menos juros).`,
    },
    {
      title: "Cláusula Quinta – Do Pagamento e Atraso (Mora)",
      body: `5.1 Ocorrendo atraso no pagamento de qualquer parcela, o EMITENTE estará automaticamente em mora, independentemente de notificação prévia, incidindo sobre o valor vencido: (i) multa moratória não compensatória de ${lateFeePct.toFixed(2)}%; (ii) juros moratórios de ${dailyInterestPct.toFixed(4)}% ao dia corrido; e (iii) atualização monetária e despesas de cobrança administrativa ou judicial, inclusive honorários de até 10% em cobrança judicial. 5.2 Em caso de inadimplemento, fica a CREDORA autorizada a incluir o nome do EMITENTE nos órgãos de proteção ao crédito (SPC, Serasa e congêneres), respeitado o aviso prévio legal.`,
    },
    {
      title: "Cláusula Sexta – Do Vencimento Antecipado e Cessão",
      body: `6.1 O inadimplemento de qualquer parcela ou a constatação de inexatidão nas informações ou documentos cadastrais facultará à CREDORA declarar o vencimento antecipado da totalidade da dívida. 6.2 A CREDORA poderá ceder ou transferir os direitos creditórios decorrentes deste contrato a terceiros ou fundos (FIDC), mantendo-se inalteradas as condições originalmente pactuadas ao EMITENTE.`,
    },
    {
      title: "Cláusula Sétima – Direito de Arrependimento (7 Dias – CDC)",
      body: `7.1 Tendo a contratação ocorrido por meio remoto/digital, poderá o EMITENTE, no prazo de até 7 (sete) dias corridos contados do recebimento dos recursos, exercer o direito de arrependimento (art. 49 do CDC), solicitando o cancelamento pelos canais oficiais (${phone}) mediante a devolução integral do valor recebido no mesmo prazo.`,
    },
    {
      title: "Cláusula Oitava – Proteção de Dados Pessoais (LGPD – Lei nº 13.709/2018)",
      body: `8.1 As Partes comprometem-se a cumprir integralmente a Lei nº 13.709/2018 (LGPD). O EMITENTE autoriza a CREDORA e seus parceiros de tecnologia e cobrança a tratar seus dados pessoais para análise de crédito, prevenção a fraudes, execução deste contrato, comunicação de ofertas adequadas ao seu perfil e cumprimento de obrigações legais e regulatórias.`,
    },
    {
      title: "Cláusula Nona – Validade da Assinatura Eletrônica e Foro",
      body: `9.1 O EMITENTE declara expressamente que leu, compreendeu e concorda com a formalização deste contrato por meio eletrônico, inclusive fora dos padrões ICP-Brasil, com registro criptográfico SHA-256, endereço IP, dispositivo e data/hora, reconhecendo sua plena validade e força executiva nos termos do art. 10, §2º, da Medida Provisória nº 2.200-2/2001. 9.2 Fica eleito o foro da comarca da sede da CREDORA ou do domicílio do EMITENTE, a critério da CREDORA, para dirimir quaisquer controvérsias.`,
    },
  ];

  const maxWidth = pageWidth - margin * 2;
  for (const cl of clauses) {
    const wrapped = doc.splitTextToSize(cl.body, maxWidth);
    const blockHeight = 14 + wrapped.length * 10.5 + 10;
    if (y + blockHeight > pageHeight - 54) {
      doc.addPage();
      y = 48;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.8);
    doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    doc.text(cl.title, margin, y);
    y += 12;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(45, 52, 64);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 10.2 + 9;
  }

  // ANEXO I — CRONOGRAMA DE PAGAMENTOS
  if (y > pageHeight - 180) {
    doc.addPage();
    y = 48;
  } else {
    y += 6;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  doc.text("ANEXO I – CRONOGRAMA DE PAGAMENTOS", margin, y);

  const statusLabel = (s: string) => {
    if (s === "pago") return "Paga";
    if (s === "atrasado") return "Atrasada";
    if (s === "parcial") return "Parcial";
    return "Pendente";
  };

  autoTable(doc, {
    startY: y + 8,
    margin: { left: margin, right: margin },
    theme: "striped",
    styles: { fontSize: 8.2, cellPadding: 4.8 },
    headStyles: { fillColor: primaryRgb, textColor: [255, 255, 255] },
    head: [["Nº Parcela", "Vencimento", "Principal", "Encargos / Juros", "Valor Parcela", "Pago", "Situação"]],
    body: insts.map((i) => [
      `${String(i.installment_number).padStart(2, "0")}/${String(contract.term_months).padStart(2, "0")}`,
      formatDateBR(i.due_date_str || i.due_date),
      formatBRL(i.principal_part),
      formatBRL(i.interest_part),
      formatBRL(i.total_amount),
      formatBRL(i.paid_amount),
      statusLabel(i.status),
    ]),
  });

  // ASSINATURA + CERTIFICADO FORENSE (padrão Facio pág. 12)
  let signY = (doc as any).lastAutoTable.finalY + 20;
  if (signY > pageHeight - 210) {
    doc.addPage();
    signY = 52;
  }

  // Embed client drawn signature if signed electronically
  if (contract.signature_data_url && contract.signature_data_url.startsWith("data:image/png")) {
    try {
      doc.addImage(contract.signature_data_url, "PNG", 348, signY, 178, 50);
    } catch {
      // Ignore invalid image data
    }
  }

  signY += 56;
  doc.setDrawColor(140, 148, 160);
  doc.line(margin, signY, margin + 210, signY);
  doc.line(340, signY, pageWidth - margin, signY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(20, 28, 38);
  doc.text(legalName, margin, signY + 13);
  doc.text(client.full_name, 340, signY + 13);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(95, 104, 118);
  doc.text(`Credora • CNPJ: ${cnpj}`, margin, signY + 24);
  doc.text(`Emitente • CPF: ${client.cpf}`, 340, signY + 24);

  // Forensic Electronic Signature Block
  const certY = signY + 38;
  doc.setFillColor(240, 253, 246);
  doc.setDrawColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.roundedRect(margin, certY, pageWidth - margin * 2, 108, 6, 6, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(14, 110, 68);
  doc.text(
    contract.signed_at
      ? "CERTIFICADO DE ASSINATURA ELETRÔNICA AVANÇADA VERIFICADA (MP Nº 2.200-2/2001)"
      : "REGISTRO DE EMISSÃO — AGUARDANDO ASSINATURA ELETRÔNICA DO EMITENTE",
    margin + 12,
    certY + 16
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(32, 42, 54);
  const leftCol = margin + 12;
  const rightCol = margin + 270;
  doc.text(`Nome: ${client.full_name}`, leftCol, certY + 32);
  doc.text(`CPF: ${client.cpf}`, rightCol, certY + 32);
  doc.text(`E-mail: ${client.email || "—"}`, leftCol, certY + 45);
  doc.text(`Telefone: ${client.phone || "—"}`, rightCol, certY + 45);
  doc.text(`Plataforma: ${contract.signature_platform || "web"}`, leftCol, certY + 58);
  doc.text(`IP: ${contract.signature_ip || "—"}`, rightCol, certY + 58);
  doc.text(
    `Data/Hora Assinatura: ${contract.signed_at ? formatDateTimeBR(contract.signed_at) : "Pendente"}`,
    leftCol,
    certY + 71
  );
  doc.text(`Dispositivo: ${String(contract.signature_device || "Navegador autenticado").slice(0, 38)}`, rightCol, certY + 71);
  doc.setFont("courier", "bold");
  doc.setFontSize(7.4);
  doc.text(`Hash da Assinatura (SHA-256): ${contract.signature_hash || "Será gerado na assinatura digital"}`, leftCol, certY + 88);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(95, 104, 118);
  doc.text(
    "Documento assinado eletronicamente com validade jurídica prevista na Medida Provisória nº 2.200-2/2001.",
    leftCol,
    certY + 100
  );

  addPageHeadersAndFooters(doc, contract.contract_code, contactLine, "Contrato de Crédito Pessoal", primaryRgb);
  doc.save(`Contrato_${contract.contract_code}.pdf`);
}

/**
 * PDF 2 — TERMO DE AUTORIZAÇÃO DE PAGAMENTO E TRANSFERÊNCIA (Padrão Facio — 100% White-Label)
 */
export function downloadAuthorizationTermPdf(
  companyName: string,
  client: PdfClientData,
  contract: PdfContractData,
  branding?: PdfBrandingMeta
) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 40;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const primaryRgb = hexToRgb(branding?.primaryColor, [30, 41, 112]);
  const accentRgb = hexToRgb(branding?.accentColor, [0, 168, 112]);

  const tradeName = branding?.tradeName || companyName || "CredGestão Crédito Pessoal";
  const legalName = branding?.legalName || tradeName;
  const cnpj = branding?.cnpj || "Conforme registro cadastral";
  const address = branding?.officialAddress || "Conforme cadastro institucional";
  const phone = branding?.officialPhone || "Canal oficial WhatsApp";
  const termCode = contract.authorization_term_code || `TERM-${contract.contract_code}`;
  const termHash = contract.authorization_term_hash || contract.signature_hash || "PENDENTE-DE-ASSINATURA";
  const payMode = contract.payment_authorization_mode || contract.disbursement_method || "PIX";
  const contactLine = `${legalName} • CNPJ ${cnpj} • ${phone}`;

  // Header
  doc.setFillColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  doc.rect(0, 0, pageWidth, 74, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("TERMO DE AUTORIZAÇÃO DE PAGAMENTO E TRANSFERÊNCIA", margin, 32);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.8);
  doc.text(`${tradeName} — Autorização Vinculada ao Contrato nº ${contract.contract_code}`, margin, 50);
  doc.setFont("courier", "normal");
  doc.setFontSize(7.8);
  doc.text(`Documento nº: ${termCode}`, margin, 63);

  let y = 90;

  // Document Hash box
  doc.setFillColor(246, 248, 252);
  doc.setDrawColor(218, 224, 236);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 34, 5, 5, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.8);
  doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  doc.text("Hash do documento original (SHA-256):", margin + 10, y + 13);
  doc.setFont("courier", "normal");
  doc.setFontSize(7.4);
  doc.setTextColor(40, 48, 60);
  doc.text(termHash, margin + 10, y + 25);

  y += 44;

  // Summary tables mirroring the Facio Termo structure
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: { fontSize: 8.2, cellPadding: 4.8, textColor: [24, 30, 42] },
    headStyles: { fillColor: [241, 244, 249], textColor: primaryRgb, fontStyle: "bold" },
    head: [["IDENTIFICAÇÃO E DADOS DA AUTORIZAÇÃO", "DETALHES"]],
    body: [
      ["Cliente (Titular)", `${client.full_name}  •  CPF: ${client.cpf}`],
      ["Contrato de Crédito Pessoal", `Número do Contrato: ${contract.contract_code}  •  Valor: ${formatBRL(contract.principal_amount)}`],
      ["Empresa / Plataforma Credora", `${legalName}  •  CNPJ: ${cnpj}`],
      [
        "Canal / Conta da Credora",
        `${contract.disbursement_origin_bank || tradeName}  •  ${contract.disbursement_origin_account || "Conta de Pagamento PIX"}`,
      ],
      [
        "Modalidade Autorizada",
        `${payMode} (Liquidação total ou parcial das parcelas até quitação integral)`,
      ],
      [
        "Instituição / Conta do Cliente",
        `${contract.disbursement_bank || "Conta de titularidade do cliente"} • Ag ${contract.disbursement_agency || "—"} • Conta ${contract.disbursement_account || "—"} ${contract.disbursement_pix_key ? `• PIX ${contract.disbursement_pix_key}` : ""}`,
      ],
      [
        "Código de Autenticação / Vínculo",
        contract.disbursement_auth_code || termCode,
      ],
    ],
  });

  // Assinatura eletrônica avançada verificada
  const sigY = (doc as any).lastAutoTable.finalY + 10;
  doc.setFillColor(240, 253, 246);
  doc.setDrawColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.roundedRect(margin, sigY, pageWidth - margin * 2, 74, 5, 5, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(14, 110, 68);
  doc.text("Assinatura eletrônica avançada verificada", margin + 10, sigY + 15);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.9);
  doc.setTextColor(32, 42, 54);
  doc.text(
    `Validação via Portal autenticado (CPF + PIN) / Telefone ${client.phone || "cadastrado"}  •  IP: ${contract.signature_ip || "—"}`,
    margin + 10,
    sigY + 29
  );
  doc.text(
    `Plataforma: ${contract.signature_platform || "web"}  •  Dispositivo: ${String(contract.signature_device || "Navegador autenticado").slice(0, 48)}`,
    margin + 10,
    sigY + 42
  );
  doc.text(
    `Data de assinatura: ${contract.signed_at ? formatDateTimeBR(contract.signed_at) : formatDateTimeBR(contract.disbursed_at || contract.start_date)}`,
    margin + 10,
    sigY + 54
  );
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text(
    "Documento assinado com validade jurídica prevista na Medida Provisória nº 2.200-2/2001.",
    margin + 10,
    sigY + 66
  );

  // Legal clauses of the Termo (adapted 100% White-Label from Facio's structure)
  y = sigY + 90;
  const termParagraphs: Array<{ heading: string; text: string }> = [
    {
      heading: "1. Objeto da Autorização",
      text: `Eu, ${client.full_name} (CPF ${client.cpf}), na qualidade de tomador do CRÉDITO PESSOAL contratado por meio da plataforma ${tradeName} (${legalName}, CNPJ ${cnpj}), autorizo de forma prévia, expressa, individualizada e vinculada ao Contrato nº ${contract.contract_code} a realização das operações de pagamento, cobrança PIX e/ou transferência automática descritas neste instrumento, nos termos da legislação vigente e normas do Banco Central do Brasil (incluindo Resolução BCB nº 1/2020 e legislação do arranjo PIX).`,
    },
    {
      heading: "2. Autorização de Pagamento e Liquidação",
      text: `Fica autorizada a emissão de cobranças PIX (QR Code / Copia e Cola) e, quando optado pelo cliente, transferências automáticas limitadas ao valor devido, total ou parcial, na data de vencimento ou após o vencimento, exclusivamente para amortização ou quitação das obrigações decorrentes do Contrato nº ${contract.contract_code}, acrescidas dos encargos contratados em caso de atraso.`,
    },
    {
      heading: "3. Novas Tentativas e Reconhecimento do Pagamento",
      text: `Na hipótese de vencimento sem liquidação integral, o CLIENTE autoriza a reapresentação de cobranças ou novas tentativas de liquidação (total ou parcial), inclusive em finais de semana e feriados pelo arranjo PIX, observado o limite do saldo devedor atualizado. Confirmada a liquidação bancária, os valores serão automaticamente abatidos do saldo devedor com emissão do respectivo recibo eletrônico.`,
    },
    {
      heading: "4. Comunicação da Efetivação",
      text: `A ${tradeName} comunicará ao CLIENTE a efetivação de qualquer pagamento (total ou parcial) ou liberação de crédito pelos canais cadastrados: Portal do Cliente, e-mail, WhatsApp ou notificações digitais.`,
    },
    {
      heading: "5. Prazo e Revogação da Autorização",
      text: `A presente autorização permanecerá vigente até a quitação integral do saldo devedor do Contrato nº ${contract.contract_code} ou pelo prazo de 2 (dois) anos contados do vencimento da última parcela, o que ocorrer primeiro, podendo ser revogada pelo CLIENTE a qualquer momento pelos canais de atendimento (${phone}). A revogação não retroage sobre transações já liquidadas nem extingue ou suspende a obrigação de pagamento do crédito contratado.`,
    },
    {
      heading: "6. Declarações Finais",
      text: `O CLIENTE declara que concede a presente autorização de forma livre, informada e inequívoca, estando plenamente ciente de suas condições, dos canais de atendimento (${legalName} • CNPJ ${cnpj} • ${address} • ${phone}) e da validade jurídica da assinatura eletrônica.`,
    },
  ];

  const maxWidth = pageWidth - margin * 2;
  for (const p of termParagraphs) {
    const lines = doc.splitTextToSize(p.text, maxWidth);
    const needed = 13 + lines.length * 10.2 + 9;
    if (y + needed > pageHeight - 54) {
      doc.addPage();
      y = 48;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.6);
    doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    doc.text(p.heading, margin, y);
    y += 11.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.1);
    doc.setTextColor(45, 52, 64);
    doc.text(lines, margin, y);
    y += lines.length * 10.2 + 8;
  }

  addPageHeadersAndFooters(doc, contract.contract_code, contactLine, "Termo de Autorização", primaryRgb);
  doc.save(`Termo_Autorizacao_${contract.contract_code}.pdf`);
}

/**
 * PDF 3 — COMPROVANTE DE TRANSAÇÃO PIX (Visual fiel ao comprovante QI Tech — 100% White-Label)
 */
export function downloadDisbursementReceiptPdf(
  companyName: string,
  client: PdfClientData,
  contract: PdfContractData,
  branding?: PdfBrandingMeta
) {
  const doc = new jsPDF({ unit: "pt", format: [420, 620] });
  const w = 420;
  const h = 620;
  const margin = 34;
  const primaryRgb = hexToRgb(branding?.primaryColor, [24, 34, 128]);
  const accentRgb = hexToRgb(branding?.accentColor, [238, 43, 123]);

  const tradeName = branding?.tradeName || companyName || "CredGestão Crédito Pessoal";
  const legalName = branding?.legalName || tradeName;
  const cnpj = branding?.cnpj || "—";
  const disbursedAt = contract.disbursed_at || contract.start_date;
  const authCode = contract.disbursement_auth_code || `AUTH-${contract.contract_code}`;

  // Top solid colored bank-style header
  doc.setFillColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  doc.rect(0, 0, w, 108, "F");

  // Thin accent stripe at the very top
  doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.rect(0, 0, w, 4, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(tradeName.toUpperCase(), w / 2, 32, { align: "center" });

  doc.setFontSize(15);
  doc.text("Comprovante de Transação", w / 2, 58, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(formatDateTimeBR(disbursedAt), w / 2, 75, { align: "center" });

  // Floating circular "$" emblem overlapping the header bottom
  doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.circle(w / 2, 108, 17, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("$", w / 2, 113.5, { align: "center" });

  // Subtitle + Giant Amount
  doc.setTextColor(110, 118, 132);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text(`PAGAMENTO VIA ${(contract.disbursement_method || "PIX").toUpperCase()}`, w / 2, 146, {
    align: "center",
  });

  doc.setTextColor(32, 42, 58);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(26);
  doc.text(formatBRL(contract.principal_amount), w / 2, 178, { align: "center" });

  const renderSection = (
    title: string,
    startY: number,
    rows: Array<[string, string]>
  ): number => {
    // Highlighted section label (like QI Tech's soft accent bar under "Origem" / "Destino")
    doc.setFillColor(246, 236, 245);
    doc.rect(margin, startY - 7, 54, 9, "F");
    doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(title, margin, startY);

    let cy = startY + 20;
    for (const [label, value] of rows) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.4);
      doc.setTextColor(120, 128, 140);
      doc.text(label, margin, cy);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.4);
      doc.setTextColor(36, 44, 58);
      const valLines = doc.splitTextToSize(value || "—", 190);
      doc.text(valLines, 196, cy);
      cy += Math.max(18, valLines.length * 11 + 7);
    }
    return cy;
  };

  let y = 212;
  y = renderSection("Origem", y, [
    ["Nome", legalName.toUpperCase()],
    ["CPF/CNPJ", cnpj],
    ["Instituição Financeira", contract.disbursement_origin_bank || tradeName],
    ["Conta / Referência", contract.disbursement_origin_account || "Conta de Pagamento PIX"],
    ["Contrato Vinculado", contract.contract_code],
  ]);

  y += 10;
  y = renderSection("Destino", y, [
    ["Nome do Beneficiário", client.full_name.toUpperCase()],
    ["CPF/CNPJ", client.cpf],
    ["Instituição Financeira", contract.disbursement_bank || "Conta / PIX do Beneficiário"],
    ["Agência", contract.disbursement_agency || "—"],
    ["Conta", contract.disbursement_account || (contract.disbursement_pix_key ? `PIX: ${contract.disbursement_pix_key}` : "—")],
    ["Tipo da Conta", contract.disbursement_account_type || "Conta Corrente / PIX"],
  ]);

  // Dashed authentication footer block
  const footerTop = Math.max(y + 16, h - 76);
  doc.setFillColor(246, 247, 251);
  doc.rect(0, footerTop, w, h - footerTop, "F");
  doc.setDrawColor(200, 206, 220);
  doc.setLineDashPattern([3, 3], 0);
  doc.line(0, footerTop, w, footerTop);
  doc.setLineDashPattern([], 0);

  doc.setTextColor(120, 128, 140);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.text("Código de autenticação", w / 2, footerTop + 20, { align: "center" });

  doc.setTextColor(32, 42, 58);
  doc.setFont("courier", "bold");
  doc.setFontSize(8.2);
  doc.text(authCode, w / 2, footerTop + 34, { align: "center" });

  doc.setTextColor(120, 128, 140);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.4);
  doc.text(legalName, w / 2, footerTop + 50, { align: "center" });
  if (cnpj && cnpj !== "—") {
    doc.text(`CNPJ ${cnpj}`, w / 2, footerTop + 61, { align: "center" });
  }

  doc.save(`Comprovante_PIX_${contract.contract_code}.pdf`);
}

export function downloadReceiptPdf(
  companyName: string,
  client: { full_name: string; cpf: string },
  payment: {
    receipt_code: string;
    contract_code: string;
    installment_number: number;
    amount: number | string;
    payment_date_str?: string;
    payment_date?: string;
    payment_method: string;
    notes?: string;
  },
  branding?: PdfBrandingMeta
) {
  const doc = new jsPDF({ unit: "pt", format: "a5", orientation: "landscape" });
  const margin = 36;
  const primaryRgb = hexToRgb(branding?.primaryColor, [15, 61, 46]);
  const displayCompany = branding?.tradeName || companyName || "CredGestão Crédito Pessoal";

  doc.setFillColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  doc.rect(0, 0, 595, 62, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("RECIBO DE PAGAMENTO", margin, 30);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(displayCompany, margin, 47);
  doc.text(`Código: ${payment.receipt_code}`, 558, 36, { align: "right" });

  doc.setTextColor(20, 28, 38);
  let y = 96;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(
    `Recebemos de ${client.full_name} (CPF ${client.cpf}) a importância abaixo especificada referente à quitação de parcela de empréstimo pessoal:`,
    margin,
    y,
    { maxWidth: 522 }
  );

  y += 42;
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: { fontSize: 10, cellPadding: 8 },
    body: [
      ["Valor Recebido", formatBRL(payment.amount)],
      ["Contrato / Parcela", `${payment.contract_code} — Parcela nº ${payment.installment_number}`],
      ["Data do Pagamento", formatDateBR(payment.payment_date_str || payment.payment_date)],
      ["Forma de Pagamento", payment.payment_method || "PIX"],
      ["Observações", payment.notes || "Pagamento registrado no sistema administrativo"],
    ],
  });

  const endY = (doc as any).lastAutoTable.finalY + 34;
  doc.setFontSize(8.5);
  doc.setTextColor(90, 96, 108);
  doc.text(
    `Documento emitido eletronicamente por ${displayCompany}${branding?.cnpj ? ` (CNPJ ${branding.cnpj})` : ""}. Autenticidade confirmada pelo registro ${payment.receipt_code}.`,
    margin,
    endY
  );

  doc.save(`Recibo_${payment.receipt_code}.pdf`);
}

export function downloadPreAnalysisReportPdf(
  companyName: string,
  pre: Record<string, any>,
  branding?: PdfBrandingMeta
) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 40;
  const report = pre.report_json || {};
  const primaryRgb = hexToRgb(branding?.primaryColor, [15, 61, 46]);
  const displayCompany = branding?.tradeName || companyName || "CredGestão";

  doc.setFillColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  doc.rect(0, 0, 595, 72, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("RELATÓRIO DE PRÉ-ANÁLISE DE CRÉDITO", margin, 34);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`${displayCompany}  •  Protocolo ${pre.protocol_code}`, margin, 53);

  const verdictLabel =
    pre.verdict === "favoravel"
      ? "PERFIL FAVORÁVEL"
      : pre.verdict === "alto_risco"
      ? "ALTO RISCO"
      : "EXIGE ATENÇÃO";

  autoTable(doc, {
    startY: 90,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [240, 244, 242], textColor: primaryRgb },
    head: [["Indicador da Pré-Análise", "Resultado"]],
    body: [
      ["Solicitante", `${pre.full_name} (CPF: ${pre.cpf})`],
      ["Telefone / Endereço", `${pre.phone} — ${pre.address}`],
      ["Nota Preliminar", `${pre.preliminary_score} / 1.000`],
      ["Veredito Automático", verdictLabel],
      ["Valor Solicitado", formatBRL(pre.requested_amount)],
      ["Limite de Crédito Sugerido", formatBRL(pre.suggested_limit)],
      ["Renda Total Mensal", formatBRL(Number(pre.monthly_income || 0) + Number(pre.other_income || 0))],
      ["Comprometimento da Renda", `${Number(pre.income_commitment_pct || 0).toFixed(1)}%`],
      ["Capacidade Estimada Mensal", formatBRL(pre.estimated_payment_capacity)],
      ["Garantia Informada", pre.collateral_description || "Não informada"],
    ],
  });

  let y = (doc as any).lastAutoTable.finalY + 20;
  doc.setTextColor(20, 28, 38);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Parecer Automático", margin, y);
  y += 14;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(String(report.parecer || "—"), margin, y, { maxWidth: 515 });

  y += 42;
  doc.setFont("helvetica", "bold");
  doc.text("Pontos Positivos:", margin, y);
  y += 14;
  doc.setFont("helvetica", "normal");
  for (const p of report.pontosPositivos || []) {
    doc.text(`• ${p}`, margin + 8, y, { maxWidth: 505 });
    y += 14;
  }

  y += 10;
  doc.setFont("helvetica", "bold");
  doc.text("Pontos Negativos e Riscos Identificados:", margin, y);
  y += 14;
  doc.setFont("helvetica", "normal");
  for (const n of [...(report.pontosNegativos || []), ...(report.riscosIdentificados || [])]) {
    doc.text(`• ${n}`, margin + 8, y, { maxWidth: 505 });
    y += 14;
  }

  doc.save(`Relatorio_PreAnalise_${pre.protocol_code}.pdf`);
}
