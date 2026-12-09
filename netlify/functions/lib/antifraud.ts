import { getDb, normalizeCpf } from "./db.ts";

export interface FraudAlert {
  code: string;
  severity: "bloqueio" | "alto" | "medio";
  title: string;
  detail: string;
  matchedRef?: string;
}

export interface AntifraudCheckResult {
  blocked: boolean;
  blockReason?: string;
  riskLevel: "baixo" | "medio" | "alto" | "bloqueado";
  alerts: FraudAlert[];
}

function normalizePhoneDigits(phone: string): string {
  const d = String(phone || "").replace(/\D/g, "");
  return d.length >= 10 ? d.slice(-11) : d;
}

function normalizeTextSimple(val: string): string {
  return String(val || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Cross-checks an incoming or existing pre-analysis against:
 * 1) Internal Blacklist / Watchlist (CPF or phone)
 * 2) Existing Clients with overdue/high-risk profiles sharing phone, address or CPF
 * 3) Previous Pre-Analyses sharing phone, address, vehicle plate or repeated CPF submissions
 */
export async function runInternalAntifraudCheck(params: {
  cpf: string;
  phone: string;
  address?: string;
  cep?: string;
  vehiclePlate?: string;
  excludePreAnalysisId?: number;
}): Promise<AntifraudCheckResult> {
  const db = getDb();
  const alerts: FraudAlert[] = [];
  const cpfDigits = normalizeCpf(params.cpf);
  const phoneDigits = normalizePhoneDigits(params.phone);
  const plateClean = String(params.vehiclePlate || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  const addrKey = normalizeTextSimple(params.address || "").slice(0, 26);

  let blocked = false;
  let blockReason: string | undefined;

  // Check auto-block setting
  let autoBlock = true;
  try {
    const [ruleRow] = await db.sql<{ value: { antifraudAutoBlockBlacklist?: boolean } }>`
      SELECT value FROM app_settings WHERE key = 'enterprise_rules'
    `;
    if (ruleRow?.value?.antifraudAutoBlockBlacklist === false) autoBlock = false;
  } catch {
    // ignore if migration not yet applied
  }

  // 1. Check Fraud Blacklist
  try {
    const blRows = await db.sql<Record<string, unknown>>`
      SELECT id, cpf, phone, full_name, reason, severity FROM fraud_blacklist
    `;
    for (const row of blRows) {
      const blCpf = normalizeCpf(String(row.cpf || ""));
      const blPhone = normalizePhoneDigits(String(row.phone || ""));
      const matchCpf = cpfDigits && blCpf && cpfDigits === blCpf;
      const matchPhone = phoneDigits.length >= 10 && blPhone && phoneDigits === blPhone;

      if (matchCpf || matchPhone) {
        const isBlock = String(row.severity) === "bloqueio";
        alerts.push({
          code: isBlock ? "BLACKLIST_BLOQUEIO" : "BLACKLIST_ALERTA",
          severity: isBlock ? "bloqueio" : "alto",
          title: matchCpf
            ? "CPF consta na Lista Restritiva Interna"
            : "Telefone consta na Lista Restritiva Interna",
          detail: `${String(row.full_name || "Registro restrito")} — Motivo: ${String(
            row.reason || "Sem motivo detalhado"
          )}`,
          matchedRef: `BL-${row.id}`,
        });
        if (isBlock && autoBlock) {
          blocked = true;
          blockReason =
            "Não foi possível concluir o envio automático para este cadastro. Entre em contato diretamente com o atendimento.";
        }
      }
    }
  } catch {
    // fraud_blacklist table may not exist on unmigrated DBs
  }

  // 2. Cross-check against existing clients (same phone or similar address on a DIFFERENT CPF, or High Risk/Overdue same CPF)
  try {
    const clients = await db.sql<Record<string, unknown>>`
      SELECT
        c.id, c.full_name, c.cpf, c.phone, c.address, c.score_auto,
        c.classification_auto, c.manual_classification,
        COUNT(CASE WHEN i.status <> 'pago' AND i.due_date < CURRENT_DATE THEN 1 END)::int AS overdue_count
      FROM clients c
      LEFT JOIN installments i ON i.client_id = c.id
      GROUP BY c.id
    `;

    for (const cl of clients) {
      const clCpf = normalizeCpf(String(cl.cpf || ""));
      const clPhone = normalizePhoneDigits(String(cl.phone || ""));
      const clAddr = normalizeTextSimple(String(cl.address || "")).slice(0, 26);
      const clClass = String(cl.manual_classification || cl.classification_auto || "");
      const overdueCount = Number(cl.overdue_count || 0);

      if (cpfDigits && clCpf === cpfDigits && (overdueCount > 0 || clClass === "Alto risco")) {
        alerts.push({
          code: "CLIENT_INADIMPLENTE_MESMO_CPF",
          severity: "alto",
          title: "CPF já é cliente com restrição interna / atraso",
          detail: `Cliente ${String(cl.full_name)} possui ${overdueCount} parcela(s) vencida(s) e classificação "${clClass}" (Score ${cl.score_auto}).`,
          matchedRef: `CLI-${cl.id}`,
        });
      }

      if (phoneDigits.length >= 10 && clPhone === phoneDigits && clCpf && clCpf !== cpfDigits) {
        alerts.push({
          code: "TELEFONE_EM_OUTRO_CPF",
          severity: overdueCount > 0 || clClass === "Alto risco" ? "alto" : "medio",
          title: "Telefone já vinculado a OUTRO CPF na base",
          detail: `Mesmo número encontrado no cliente ${String(cl.full_name)} (CPF ${String(
            cl.cpf
          )}, classificação: ${clClass}${overdueCount > 0 ? `, ${overdueCount} parcela(s) atrasada(s)` : ""}).`,
          matchedRef: `CLI-${cl.id}`,
        });
      }

      if (addrKey.length >= 16 && clAddr === addrKey && clCpf && clCpf !== cpfDigits) {
        alerts.push({
          code: "ENDERECO_EM_OUTRO_CPF",
          severity: overdueCount > 0 ? "alto" : "medio",
          title: "Endereço idêntico a outro cliente cadastrado",
          detail: `Mesmo endereço do cliente ${String(cl.full_name)} (${clClass}${
            overdueCount > 0 ? ", com atraso ativo" : ""
          }). Verifique vínculo familiar ou possível laranja.`,
          matchedRef: `CLI-${cl.id}`,
        });
      }
    }
  } catch {
    // ignore
  }

  // 3. Cross-check against previous pre_analyses (phone, vehicle plate, or repeated CPF rejections)
  try {
    const preRows = await db.sql<Record<string, unknown>>`
      SELECT id, protocol_code, full_name, cpf, phone, vehicle_plate, status, verdict, created_at
      FROM pre_analyses
      ORDER BY created_at DESC
      LIMIT 200
    `;

    let sameCpfRecentCount = 0;
    for (const pa of preRows) {
      if (params.excludePreAnalysisId && Number(pa.id) === params.excludePreAnalysisId) continue;

      const paCpf = normalizeCpf(String(pa.cpf || ""));
      const paPhone = normalizePhoneDigits(String(pa.phone || ""));
      const paPlate = String(pa.vehicle_plate || "")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "");

      if (cpfDigits && paCpf === cpfDigits) {
        sameCpfRecentCount++;
        if (String(pa.status) === "reprovada") {
          alerts.push({
            code: "CPF_REPROVADO_ANTERIORMENTE",
            severity: "alto",
            title: "CPF já teve pré-análise reprovada anteriormente",
            detail: `Protocolo ${String(pa.protocol_code)} (${String(
              pa.full_name
            )}) foi reprovado anteriormente.`,
            matchedRef: String(pa.protocol_code),
          });
        }
      }

      if (phoneDigits.length >= 10 && paPhone === phoneDigits && paCpf && paCpf !== cpfDigits) {
        alerts.push({
          code: "TELEFONE_OUTRA_FICHA",
          severity: String(pa.status) === "reprovada" ? "alto" : "medio",
          title: "Mesmo WhatsApp usado em ficha de outro CPF",
          detail: `Apareceu na ficha ${String(pa.protocol_code)} (${String(
            pa.full_name
          )}, status: ${String(pa.status)}).`,
          matchedRef: String(pa.protocol_code),
        });
      }

      if (plateClean.length >= 6 && paPlate === plateClean && paCpf !== cpfDigits) {
        alerts.push({
          code: "PLACA_VEICULO_DUPLICADA",
          severity: "alto",
          title: "Mesma placa de veículo oferecida por outro CPF",
          detail: `Placa ${plateClean} já foi oferecida como garantia na ficha ${String(
            pa.protocol_code
          )} (${String(pa.full_name)}).`,
          matchedRef: String(pa.protocol_code),
        });
      }
    }

    if (sameCpfRecentCount >= 2) {
      alerts.push({
        code: "MULTIPLAS_TENTATIVAS_CPF",
        severity: "medio",
        title: "Múltiplas solicitações com o mesmo CPF",
        detail: `Foram encontradas ${sameCpfRecentCount} ficha(s) anterior(es) com este mesmo CPF no histórico recente.`,
      });
    }
  } catch {
    // ignore
  }

  // Deduplicate by code + matchedRef
  const seen = new Set<string>();
  const uniqueAlerts = alerts.filter((a) => {
    const k = `${a.code}:${a.matchedRef || ""}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const riskLevel = blocked
    ? "bloqueado"
    : uniqueAlerts.some((a) => a.severity === "bloqueio" || a.severity === "alto")
    ? "alto"
    : uniqueAlerts.length > 0
    ? "medio"
    : "baixo";

  return {
    blocked,
    blockReason,
    riskLevel,
    alerts: uniqueAlerts,
  };
}
