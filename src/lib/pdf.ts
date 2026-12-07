import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatBRL, formatDateBR, formatDateTimeBR } from "./api";

export function downloadContractPdf(
  companyName: string,
  client: { full_name: string; cpf: string; phone?: string; address?: string },
  contract: {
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
    signed_at?: string;
    signature_data_url?: string;
    signature_ip?: string;
    signature_hash?: string;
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
) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 42;

  // Header bar
  doc.setFillColor(15, 61, 46);
  doc.rect(0, 0, 595, 76, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text(companyName || "CredGestão Crédito Pessoal", margin, 36);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("INSTRUMENTO PARTICULAR DE EMPRÉSTIMO PESSOAL E CRONOGRAMA", margin, 55);
  doc.text(`Contrato: ${contract.contract_code}`, 553, 36, { align: "right" });
  doc.text(`Emissão: ${formatDateBR(contract.start_date)}`, 553, 55, { align: "right" });

  doc.setTextColor(20, 28, 38);
  let y = 104;

  // Partes
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("1. IDENTIFICAÇÃO DO CLIENTE (MUTUÁRIO)", margin, y);
  y += 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(`Nome Completo: ${client.full_name}`, margin, y);
  y += 14;
  doc.text(`CPF: ${client.cpf}   |   Telefone: ${client.phone || "—"}`, margin, y);
  y += 14;
  doc.text(`Endereço: ${client.address || "Conforme ficha cadastral"}`, margin, y);

  y += 24;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("2. CONDIÇÕES FINANCEIRAS DO CONTRATO", margin, y);
  y += 10;

  const modalityLabel =
    contract.modality === "juros_mensais"
      ? "Juros mensais + quitação do capital no final"
      : "Parcelas fixas com juros e amortização do capital";

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: { fontSize: 8.8, cellPadding: 5.5 },
    headStyles: { fillColor: [240, 244, 242], textColor: [15, 61, 46], fontStyle: "bold" },
    head: [["Item", "Condição Contratada"]],
    body: [
      ["Valor Original Emprestado", formatBRL(contract.principal_amount)],
      ["Taxa de Juros Mensal", `${Number(contract.interest_rate_monthly).toFixed(2)}% a.m.`],
      [
        "Encargos em Caso de Atraso",
        `Multa de ${Number(contract.late_fee_pct ?? 2).toFixed(2)}% + juros de ${Number(contract.daily_interest_pct ?? 0.0333).toFixed(4)}% ao dia`,
      ],
      ["Modalidade de Pagamento", modalityLabel],
      ["Prazo / Parcelas", `${contract.term_months} parcela(s) mensais`],
      ["1º Vencimento", formatDateBR(contract.first_due_date)],
      ["Finalidade", contract.purpose || "Empréstimo pessoal"],
      ["Garantias Vinculadas", contract.collateral_summary || "Sem garantia real vinculada"],
      ["Total Pago até o Momento", formatBRL(contract.total_paid || 0)],
      ["Saldo Devedor Atualizado", formatBRL(contract.balance_due || 0)],
    ],
  });

  const nextY = (doc as any).lastAutoTable.finalY + 20;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("3. CRONOGRAMA DE PARCELAS E SITUAÇÃO", margin, nextY);

  const statusLabel = (s: string) => {
    if (s === "pago") return "Paga";
    if (s === "atrasado") return "Atrasada";
    if (s === "parcial") return "Parcial";
    return "Pendente";
  };

  autoTable(doc, {
    startY: nextY + 10,
    margin: { left: margin, right: margin },
    theme: "striped",
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [15, 61, 46], textColor: [255, 255, 255] },
    head: [["Parcela", "Vencimento", "Amortização", "Juros", "Valor Parcela", "Pago", "Situação"]],
    body: (contract.installments || []).map((i) => [
      `${i.installment_number}/${contract.term_months}`,
      formatDateBR(i.due_date_str || i.due_date),
      formatBRL(i.principal_part),
      formatBRL(i.interest_part),
      formatBRL(i.total_amount),
      formatBRL(i.paid_amount),
      statusLabel(i.status),
    ]),
  });

  const afterTableY = (doc as any).lastAutoTable.finalY + 24;
  const pageHeight = doc.internal.pageSize.getHeight();
  let signY = afterTableY;
  if (signY > pageHeight - 170) {
    doc.addPage();
    signY = 64;
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(90, 96, 108);
  doc.text(
    "O mutuário declara ciência das datas de vencimento, valores de parcelas, juros e encargos de atraso acima descritos, comprometendo-se a efetuar os pagamentos nas datas acordadas.",
    margin,
    signY,
    { maxWidth: 511 }
  );

  // Embed client drawn signature if signed electronically
  if (contract.signature_data_url && contract.signature_data_url.startsWith("data:image/png")) {
    try {
      doc.addImage(contract.signature_data_url, "PNG", 345, signY + 16, 180, 52);
    } catch {
      // Ignore invalid image data
    }
  }

  signY += 74;
  doc.setDrawColor(140, 148, 160);
  doc.line(margin, signY, margin + 210, signY);
  doc.line(340, signY, 550, signY);
  doc.setFontSize(9);
  doc.setTextColor(20, 28, 38);
  doc.text(companyName || "Credor", margin, signY + 14);
  doc.text(client.full_name, 340, signY + 14);
  doc.setFontSize(8);
  doc.setTextColor(100, 108, 120);
  doc.text("Credor / Gestor", margin, signY + 26);
  doc.text(`CPF: ${client.cpf}`, 340, signY + 26);

  if (contract.signed_at && contract.signature_hash) {
    const certY = signY + 42;
    doc.setFillColor(236, 253, 243);
    doc.setDrawColor(134, 239, 172);
    doc.roundedRect(margin, certY, 511, 46, 5, 5, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(21, 128, 61);
    doc.text("CERTIFICADO DE ASSINATURA ELETRÔNICA REGISTRADA", margin + 10, certY + 15);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.6);
    doc.text(
      `Assinado eletronicamente por ${client.full_name} (CPF ${client.cpf}) em ${formatDateTimeBR(contract.signed_at)} | IP: ${contract.signature_ip || "—"}`,
      margin + 10,
      certY + 28
    );
    doc.text(`Hash SHA-256: ${contract.signature_hash}`, margin + 10, certY + 39);
  }

  doc.save(`Contrato_${contract.contract_code}.pdf`);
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
  }
) {
  const doc = new jsPDF({ unit: "pt", format: "a5", orientation: "landscape" });
  const margin = 36;

  doc.setFillColor(15, 61, 46);
  doc.rect(0, 0, 595, 62, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("RECIBO DE PAGAMENTO", margin, 30);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(companyName || "CredGestão Crédito Pessoal", margin, 47);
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
    `Documento emitido eletronicamente por ${companyName}. Autenticidade confirmada pelo registro ${payment.receipt_code}.`,
    margin,
    endY
  );

  doc.save(`Recibo_${payment.receipt_code}.pdf`);
}

export function downloadPreAnalysisReportPdf(companyName: string, pre: Record<string, any>) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 40;
  const report = pre.report_json || {};

  doc.setFillColor(15, 61, 46);
  doc.rect(0, 0, 595, 72, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("RELATÓRIO DE PRÉ-ANÁLISE DE CRÉDITO", margin, 34);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`${companyName || "CredGestão"}  •  Protocolo ${pre.protocol_code}`, margin, 53);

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
    headStyles: { fillColor: [240, 244, 242], textColor: [15, 61, 46] },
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
