import { getDb, toNum } from "./db.ts";

export type Classification = "Excelente" | "Bom" | "Regular" | "Ruim" | "Alto risco";

export function classifyScore(score: number): Classification {
  if (score >= 800) return "Excelente";
  if (score >= 650) return "Bom";
  if (score >= 500) return "Regular";
  if (score >= 350) return "Ruim";
  return "Alto risco";
}

export interface PreAnalysisInput {
  monthlyIncome: number;
  otherIncome: number;
  existingLoansMonthly: number;
  existingFinancingMonthly: number;
  monthlyExpenses: number;
  statedPaymentCapacity: number;
  employmentMonths: number;
  employmentType: string;
  hasVehicle: boolean;
  hasProperty: boolean;
  hasGoldOrOther: boolean;
  collateralDescription: string;
  collateralEstimatedValue: number;
  collateralPaidOffAndOwned: boolean;
  requestedAmount: number;
  desiredPayoffMonths: number;
  desiredMonthlyPayment: number;
  preferredModality: string;
  documentsCount: number;
}

export interface PreAnalysisResult {
  preliminaryScore: number;
  suggestedLimit: number;
  verdict: "favoravel" | "atencao" | "alto_risco";
  incomeCommitmentPct: number;
  estimatedPaymentCapacity: number;
  report: {
    resumoFinanceiro: string;
    estabilidadeProfissional: string;
    pontosPositivos: string[];
    pontosNegativos: string[];
    riscosIdentificados: string[];
    parecer: string;
    parcelaEstimada: number;
    coberturaGarantiaPct: number;
  };
}

export function evaluatePreAnalysis(input: PreAnalysisInput): PreAnalysisResult {
  const totalIncome = Math.max(0, input.monthlyIncome + input.otherIncome);
  const totalFixedOutflow =
    Math.max(0, input.monthlyExpenses) +
    Math.max(0, input.existingLoansMonthly) +
    Math.max(0, input.existingFinancingMonthly);

  const incomeCommitmentPct =
    totalIncome > 0 ? Math.min(200, Math.round((totalFixedOutflow / totalIncome) * 10000) / 100) : 100;
  const estimatedPaymentCapacity = Math.max(0, Math.round((totalIncome - totalFixedOutflow) * 100) / 100);

  const months = Math.max(1, input.desiredPayoffMonths || 6);
  const refRate = 0.055; // 5.5% a.m. referência de pré-análise
  let estimatedInstallment = 0;
  if (input.preferredModality === "juros_mensais") {
    estimatedInstallment = input.requestedAmount * refRate;
  } else {
    const factor = (refRate * Math.pow(1 + refRate, months)) / (Math.pow(1 + refRate, months) - 1);
    estimatedInstallment = input.requestedAmount * factor;
  }
  estimatedInstallment = Math.round(estimatedInstallment * 100) / 100;

  const pontosPositivos: string[] = [];
  const pontosNegativos: string[] = [];
  const riscosIdentificados: string[] = [];

  // 1. Comprometimento de renda (0..250)
  let scoreComprometimento = 40;
  if (totalIncome <= 0) {
    scoreComprometimento = 10;
    pontosNegativos.push("Renda mensal não informada ou zerada.");
    riscosIdentificados.push("Ausência de comprovação de capacidade geradora de renda.");
  } else if (incomeCommitmentPct <= 45) {
    scoreComprometimento = 240;
    pontosPositivos.push(`Baixo comprometimento de renda atual (${incomeCommitmentPct.toFixed(1)}%).`);
  } else if (incomeCommitmentPct <= 60) {
    scoreComprometimento = 190;
    pontosPositivos.push(`Comprometimento de renda controlado (${incomeCommitmentPct.toFixed(1)}%).`);
  } else if (incomeCommitmentPct <= 75) {
    scoreComprometimento = 120;
    pontosNegativos.push(`Comprometimento de renda elevado (${incomeCommitmentPct.toFixed(1)}%).`);
    riscosIdentificados.push("Orçamento mensal apertado — menor resiliência a imprevistos.");
  } else {
    scoreComprometimento = 45;
    pontosNegativos.push(`Comprometimento crítico de renda (${incomeCommitmentPct.toFixed(1)}%).`);
    riscosIdentificados.push("Risco elevado de superendividamento e inadimplência.");
  }

  // 2. Capacidade de pagamento vs. parcela estimada (0..200)
  let scoreCapacidade = 50;
  const effectiveCapacity =
    input.statedPaymentCapacity > 0
      ? Math.min(estimatedPaymentCapacity, input.statedPaymentCapacity * 1.25)
      : estimatedPaymentCapacity;

  if (estimatedInstallment > 0 && effectiveCapacity >= estimatedInstallment * 1.6) {
    scoreCapacidade = 200;
    pontosPositivos.push(
      `Capacidade mensal estimada (R$ ${estimatedPaymentCapacity.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}) cobre com folga a parcela estimada.`
    );
  } else if (estimatedInstallment > 0 && effectiveCapacity >= estimatedInstallment) {
    scoreCapacidade = 140;
    pontosPositivos.push("Capacidade mensal cobre a parcela estimada para o valor solicitado.");
  } else if (estimatedInstallment > 0 && effectiveCapacity >= estimatedInstallment * 0.7) {
    scoreCapacidade = 80;
    pontosNegativos.push("Parcela estimada fica muito próxima ou acima da sobra mensal disponível.");
    riscosIdentificados.push("Margem insuficiente para absorver oscilações de despesas.");
  } else {
    scoreCapacidade = 25;
    pontosNegativos.push("Sobra mensal estimada é insuficiente para o valor e prazo solicitados.");
    riscosIdentificados.push("Alta probabilidade de atraso nas parcelas caso o valor total seja liberado.");
  }

  // 3. Estabilidade profissional (0..180)
  let scoreEstabilidade = 70;
  const empType = (input.employmentType || "").toLowerCase();
  const isStableType =
    empType.includes("servidor") || empType.includes("público") || empType.includes("aposentado") || empType.includes("clt");
  const monthsWorked = Math.max(0, input.employmentMonths || 0);

  if (isStableType && monthsWorked >= 24) {
    scoreEstabilidade = 180;
    pontosPositivos.push(`Vínculo estável (${input.employmentType}) com ${monthsWorked} meses de atuação.`);
  } else if (monthsWorked >= 24) {
    scoreEstabilidade = 145;
    pontosPositivos.push(`Boa permanência profissional (${monthsWorked} meses em ${input.employmentType || "atividade atual"}).`);
  } else if (isStableType && monthsWorked >= 6) {
    scoreEstabilidade = 130;
    pontosPositivos.push(`Vínculo formal (${input.employmentType}) com ${monthsWorked} meses.`);
  } else if (monthsWorked >= 12) {
    scoreEstabilidade = 105;
  } else {
    scoreEstabilidade = 55;
    pontosNegativos.push("Pouco tempo no vínculo profissional atual (menos de 12 meses).");
    riscosIdentificados.push("Baixa estabilidade ocupacional recente.");
  }

  // 4. Garantias (0..220)
  let scoreGarantia = 40;
  const hasAnyAsset = input.hasVehicle || input.hasProperty || input.hasGoldOrOther || input.collateralEstimatedValue > 0;
  const coveragePct =
    input.requestedAmount > 0 && input.collateralEstimatedValue > 0
      ? Math.round((input.collateralEstimatedValue / input.requestedAmount) * 100)
      : 0;

  if (hasAnyAsset && input.collateralPaidOffAndOwned && coveragePct >= 120) {
    scoreGarantia = 220;
    pontosPositivos.push(
      `Garantia quitada em nome próprio com excelente cobertura (${coveragePct}% do valor solicitado).`
    );
  } else if (hasAnyAsset && input.collateralPaidOffAndOwned && coveragePct >= 70) {
    scoreGarantia = 175;
    pontosPositivos.push(`Garantia quitada em nome próprio cobrindo ${coveragePct}% do valor solicitado.`);
  } else if (hasAnyAsset && !input.collateralPaidOffAndOwned) {
    scoreGarantia = 85;
    pontosNegativos.push("Bem informado como garantia não está quitado ou não está em nome próprio.");
    riscosIdentificados.push("Garantia alienada/não quitada reduz significativamente a recuperabilidade.");
  } else {
    scoreGarantia = 45;
    pontosNegativos.push("Operação sem garantia real quitada vinculada.");
    riscosIdentificados.push("Crédito limpo (sem garantia real) requer limite inicial conservador.");
  }

  // 5. Endividamento & Documentação (0..150)
  let scoreDocsDivida = 90;
  const debtRatio =
    totalIncome > 0
      ? (input.existingLoansMonthly + input.existingFinancingMonthly) / totalIncome
      : 1;
  if (debtRatio === 0) {
    scoreDocsDivida = 120;
    pontosPositivos.push("Sem parcelas de empréstimos ou financiamentos concorrentes informadas.");
  } else if (debtRatio <= 0.2) {
    scoreDocsDivida = 95;
  } else if (debtRatio <= 0.35) {
    scoreDocsDivida = 65;
    pontosNegativos.push("Possui compromissos de crédito/financiamento ativos consumindo parte da renda.");
  } else {
    scoreDocsDivida = 30;
    pontosNegativos.push("Alto peso de parcelas de empréstimos e financiamentos já existentes.");
    riscosIdentificados.push("Concorrência direta de outros credores pela renda mensal.");
  }

  if (input.documentsCount >= 3) {
    scoreDocsDivida += 30;
    pontosPositivos.push(`Documentação robusta anexada (${input.documentsCount} arquivo(s)).`);
  } else if (input.documentsCount >= 1) {
    scoreDocsDivida += 15;
  } else {
    pontosNegativos.push("Nenhum documento comprobatório anexado na pré-análise.");
    riscosIdentificados.push("Necessário solicitar RG/CNH, comprovante de renda e residência antes da aprovação.");
  }

  if (input.preferredModality === "juros_mensais") {
    riscosIdentificados.push(
      "Modalidade 'juros mensais + capital no final' concentra o risco de principal no vencimento final."
    );
  }

  const preliminaryScore = Math.max(
    50,
    Math.min(1000, Math.round(scoreComprometimento + scoreCapacidade + scoreEstabilidade + scoreGarantia + scoreDocsDivida))
  );

  // Suggested Limit calculation
  let limitBase = estimatedPaymentCapacity * 3.5;
  if (input.collateralPaidOffAndOwned && input.collateralEstimatedValue > 0) {
    const collateralLimit = input.collateralEstimatedValue * 0.45;
    limitBase = Math.max(limitBase, Math.min(collateralLimit, totalIncome * 3.0));
  }
  const scoreMultiplier =
    preliminaryScore >= 800
      ? 1.15
      : preliminaryScore >= 650
      ? 0.9
      : preliminaryScore >= 500
      ? 0.6
      : preliminaryScore >= 350
      ? 0.35
      : 0.15;

  const suggestedLimit = Math.max(
    0,
    Math.round((limitBase * scoreMultiplier) / 100) * 100
  );

  if (input.requestedAmount > suggestedLimit && suggestedLimit > 0) {
    pontosNegativos.push(
      `Valor solicitado (R$ ${input.requestedAmount.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}) acima do limite preliminar sugerido (R$ ${suggestedLimit.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}).`
    );
  }

  let verdict: "favoravel" | "atencao" | "alto_risco" = "atencao";
  let parecer = "";
  if (preliminaryScore >= 680 && incomeCommitmentPct <= 65) {
    verdict = "favoravel";
    parecer =
      "Perfil favorável para negociação. Apresenta boa capacidade de pagamento, estabilidade consistente e risco controlado. Recomenda-se validar os documentos comprobatórios antes da liberação final.";
  } else if (preliminaryScore >= 460) {
    verdict = "atencao";
    parecer =
      "Perfil exige atenção. Recomenda-se aprovar um valor mais conservador (próximo ao limite sugerido), preferir parcelas com amortização mensal e/ou exigir garantia quitada.";
  } else {
    verdict = "alto_risco";
    parecer =
      "Perfil apresenta alto risco de inadimplência no momento. Comprometimento elevado, baixa folga financeira ou ausência de garantias sólidas. Recomenda-se recusa ou reestruturação severa com garantia real.";
  }

  if (riscosIdentificados.length === 0) {
    riscosIdentificados.push("Nenhum risco crítico detectado — manter conferência padrão de documentos e CPF.");
  }

  const estabilidadeProfissional =
    monthsWorked >= 36
      ? `Alta estabilidade — ${input.employmentType || "Vínculo ativo"} com ${monthsWorked} meses.`
      : monthsWorked >= 12
      ? `Estabilidade moderada — ${input.employmentType || "Vínculo ativo"} com ${monthsWorked} meses.`
      : `Estabilidade inicial — ${input.employmentType || "Vínculo atual"} com ${monthsWorked} meses.`;

  const resumoFinanceiro = `Renda total de R$ ${totalIncome.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
  })}, compromissos mensais de R$ ${totalFixedOutflow.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
  })} (${incomeCommitmentPct.toFixed(1)}%) e sobra estimada de R$ ${estimatedPaymentCapacity.toLocaleString(
    "pt-BR",
    { minimumFractionDigits: 2 }
  )}/mês.`;

  return {
    preliminaryScore,
    suggestedLimit,
    verdict,
    incomeCommitmentPct,
    estimatedPaymentCapacity,
    report: {
      resumoFinanceiro,
      estabilidadeProfissional,
      pontosPositivos,
      pontosNegativos,
      riscosIdentificados,
      parecer,
      parcelaEstimada: estimatedInstallment,
      coberturaGarantiaPct: coveragePct,
    },
  };
}

export interface InstallmentPlanItem {
  installmentNumber: number;
  dueDate: string;
  principalPart: number;
  interestPart: number;
  totalAmount: number;
}

export function generateInstallmentSchedule(
  principalAmount: number,
  monthlyRatePct: number,
  termMonths: number,
  modality: "amortizacao" | "juros_mensais",
  firstDueDateStr: string
): InstallmentPlanItem[] {
  const n = Math.max(1, Math.round(termMonths));
  const r = Math.max(0, monthlyRatePct) / 100;
  const principal = Math.max(0, principalAmount);

  const [y, m, d] = firstDueDateStr.split("-").map(Number);
  const items: InstallmentPlanItem[] = [];

  const getDueDate = (offsetMonths: number): string => {
    const dt = new Date(Date.UTC(y, (m - 1) + offsetMonths, d));
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(dt.getUTCDate()).padStart(2, "0");
    return `${yy}-${mm}-${dd}`;
  };

  if (modality === "juros_mensais") {
    const monthlyInterest = Math.round(principal * r * 100) / 100;
    for (let i = 1; i <= n; i++) {
      const isLast = i === n;
      const pPart = isLast ? Math.round(principal * 100) / 100 : 0;
      const total = Math.round((pPart + monthlyInterest) * 100) / 100;
      items.push({
        installmentNumber: i,
        dueDate: getDueDate(i - 1),
        principalPart: pPart,
        interestPart: monthlyInterest,
        totalAmount: total,
      });
    }
    return items;
  }

  // Tabela Price (parcelas fixas com juros + amortização)
  const pmt =
    r === 0
      ? principal / n
      : (principal * (r * Math.pow(1 + r, n))) / (Math.pow(1 + r, n) - 1);
  const fixedTotal = Math.round(pmt * 100) / 100;

  let remaining = principal;
  for (let i = 1; i <= n; i++) {
    const isLast = i === n;
    const interest = Math.round(remaining * r * 100) / 100;
    let pPart = isLast ? Math.round(remaining * 100) / 100 : Math.round((fixedTotal - interest) * 100) / 100;
    if (pPart < 0) pPart = 0;
    const total = isLast ? Math.round((pPart + interest) * 100) / 100 : fixedTotal;
    remaining = Math.max(0, Math.round((remaining - pPart) * 100) / 100);
    items.push({
      installmentNumber: i,
      dueDate: getDueDate(i - 1),
      principalPart: pPart,
      interestPart: interest,
      totalAmount: total,
    });
  }

  return items;
}

export async function recalculateClientScore(clientId: number, reason: string) {
  const db = getDb();

  const [client] = await db.sql<Record<string, unknown>>`
    SELECT * FROM clients WHERE id = ${clientId}
  `;
  if (!client) return null;

  const contracts = await db.sql<Record<string, unknown>>`
    SELECT * FROM contracts WHERE client_id = ${clientId}
  `;
  const installments = await db.sql<Record<string, unknown>>`
    SELECT * FROM installments WHERE client_id = ${clientId}
  `;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let paidCount = 0;
  let onTimeCount = 0;
  let overdueOpenCount = 0;
  let severeDefaultCount = 0;
  let totalDelayDays = 0;
  let delayEvents = 0;
  let totalPaidAmount = 0;
  let activeMonthlyBurden = 0;

  for (const inst of installments) {
    const due = new Date(String(inst.due_date) + "T00:00:00");
    const status = String(inst.status);
    totalPaidAmount += toNum(inst.paid_amount);

    if (status === "pago") {
      paidCount++;
      const paidAt = inst.paid_at ? new Date(String(inst.paid_at)) : due;
      paidAt.setHours(0, 0, 0, 0);
      const delay = Math.floor((paidAt.getTime() - due.getTime()) / 86400000);
      if (delay <= 0) {
        onTimeCount++;
      } else {
        delayEvents++;
        totalDelayDays += delay;
        if (delay > 30) severeDefaultCount++;
      }
    } else {
      const daysLate = Math.floor((today.getTime() - due.getTime()) / 86400000);
      if (daysLate > 0) {
        overdueOpenCount++;
        delayEvents++;
        totalDelayDays += daysLate;
        if (daysLate > 30) severeDefaultCount++;
      }
    }
  }

  const paidOffContracts = contracts.filter((c) => c.status === "quitado").length;
  const activeContracts = contracts.filter((c) => c.status === "ativo" || c.status === "inadimplente");

  for (const c of activeContracts) {
    const cInsts = installments.filter((i) => Number(i.contract_id) === Number(c.id) && i.status !== "pago");
    if (cInsts.length > 0) {
      activeMonthlyBurden += toNum(cInsts[0].total_amount);
    }
  }

  // 7 factors (0-100 each)
  // 1. Pontualidade nos pagamentos
  const totalEvaluated = paidCount + overdueOpenCount;
  const pontualidade =
    totalEvaluated > 0 ? Math.round((onTimeCount / totalEvaluated) * 100) : 70;

  // 2. Histórico de atrasos
  const avgDelay = delayEvents > 0 ? totalDelayDays / delayEvents : 0;
  const historicoAtrasos = Math.max(
    0,
    Math.min(100, Math.round(100 - avgDelay * 4 - overdueOpenCount * 15))
  );

  // 3. Contratos quitados e em aberto
  const contratosQuitados = Math.max(
    20,
    Math.min(100, 55 + paidOffContracts * 22 - Math.max(0, activeContracts.length - 1) * 12)
  );

  // 4. Histórico de inadimplência
  const inadimplencia = Math.max(
    0,
    Math.min(100, 100 - severeDefaultCount * 35 - overdueOpenCount * 18)
  );

  // 5. Valores já emprestados e pagos
  const volumePago = Math.max(
    30,
    Math.min(100, Math.round(35 + Math.min(65, (totalPaidAmount / 15000) * 65)))
  );

  // 6. Capacidade financeira
  const totalIncome = toNum(client.monthly_income) + toNum(client.other_income);
  const fixedOutflow =
    toNum(client.monthly_expenses) + toNum(client.existing_debt_payments) + activeMonthlyBurden;
  const freeCash = Math.max(0, totalIncome - fixedOutflow);
  const capacidadeFinanceira =
    totalIncome > 0
      ? Math.max(15, Math.min(100, Math.round((freeCash / Math.max(1, totalIncome * 0.5)) * 100)))
      : 45;

  // 7. Comprometimento da renda
  const commitmentRatio = totalIncome > 0 ? fixedOutflow / totalIncome : 0.7;
  const comprometimentoRenda = Math.max(
    10,
    Math.min(100, Math.round((1 - Math.min(1, commitmentRatio)) * 130))
  );

  // Weighted composite (0..1000)
  const composite = Math.round(
    pontualidade * 2.2 +
      historicoAtrasos * 1.8 +
      contratosQuitados * 1.1 +
      inadimplencia * 1.7 +
      volumePago * 0.8 +
      capacidadeFinanceira * 1.2 +
      comprometimentoRenda * 1.2
  );
  const scoreAuto = Math.max(50, Math.min(1000, composite));
  const classificationAuto = classifyScore(scoreAuto);

  // Suggested Limit
  const multiplier =
    scoreAuto >= 800
      ? 2.4
      : scoreAuto >= 650
      ? 1.6
      : scoreAuto >= 500
      ? 1.0
      : scoreAuto >= 350
      ? 0.5
      : 0.2;
  const baseCapacity = Math.max(totalIncome * 0.8, freeCash * 2.2);
  const suggestedLimitAuto =
    overdueOpenCount > 0 && scoreAuto < 400
      ? Math.round((baseCapacity * 0.2) / 100) * 100
      : Math.max(500, Math.round((baseCapacity * multiplier) / 100) * 100);

  // Opinion
  let autoOpinion = "";
  if (classificationAuto === "Excelente") {
    autoOpinion = `Cliente de perfil Excelente (${scoreAuto}/1000). Alta pontualidade (${pontualidade}%), ${paidOffContracts} contrato(s) quitado(s) e boa margem de renda para novas operações.`;
  } else if (classificationAuto === "Bom") {
    autoOpinion = `Bom perfil de crédito (${scoreAuto}/1000). Mantém pagamentos regulares e comprometimento saudável; apto a operar dentro do limite sugerido.`;
  } else if (classificationAuto === "Regular") {
    autoOpinion = `Perfil Regular (${scoreAuto}/1000). Recomenda-se acompanhar vencimentos de perto e limitar novas liberações até ampliar histórico de pontualidade.`;
  } else if (classificationAuto === "Ruim") {
    autoOpinion = `Perfil Ruim (${scoreAuto}/1000). Registros de atraso ou renda altamente comprometida. Evitar aumento de exposição sem garantia quitada.`;
  } else {
    autoOpinion = `Perfil de Alto Risco (${scoreAuto}/1000). Há ${overdueOpenCount} parcela(s) em atraso ou histórico severo de inadimplência. Recomenda-se suspender novos empréstimos até regularização.`;
  }

  const breakdown = {
    pontualidade,
    historicoAtrasos,
    contratosQuitados,
    inadimplencia,
    volumePago,
    capacidadeFinanceira,
    comprometimentoRenda,
  };

  await db.sql`
    UPDATE clients
    SET
      score_auto = ${scoreAuto},
      classification_auto = ${classificationAuto},
      suggested_limit_auto = ${suggestedLimitAuto},
      score_breakdown_json = ${JSON.stringify(breakdown)}::jsonb,
      auto_opinion = ${autoOpinion},
      updated_at = NOW()
    WHERE id = ${clientId}
  `;

  await db.sql`
    INSERT INTO score_history (client_id, score, classification, reason)
    VALUES (${clientId}, ${scoreAuto}, ${classificationAuto}, ${reason})
  `;

  return {
    scoreAuto,
    classificationAuto,
    suggestedLimitAuto,
    breakdown,
    autoOpinion,
  };
}
