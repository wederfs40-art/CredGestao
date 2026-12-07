import { randomBytes } from "node:crypto";
import { getDb, toNum } from "./db.ts";
import { recalculateClientScore } from "./scoring.ts";

export interface PixConfig {
  provider: "chave_pix" | "asaas" | "woovi" | "mercadopago";
  pixKey: string;
  merchantName: string;
  merchantCity: string;
  defaultLateFeePct: number;
  defaultDailyInterestPct: number;
  asaasApiKey?: string;
  asaasSandbox?: boolean;
  wooviAppId?: string;
  mercadoPagoToken?: string;
  webhookSecret?: string;
}

export async function getPixConfig(): Promise<PixConfig> {
  const db = getDb();
  const [row] = await db.sql<{ value: Partial<PixConfig> }>`
    SELECT value FROM app_settings WHERE key = 'pix'
  `;
  const v = row?.value || {};
  return {
    provider: v.provider || "chave_pix",
    pixKey: v.pixKey || "credgestao@pix.com.br",
    merchantName: v.merchantName || "CREDGESTAO CREDITO",
    merchantCity: v.merchantCity || "SAO PAULO",
    defaultLateFeePct: v.defaultLateFeePct !== undefined ? toNum(v.defaultLateFeePct) : 2.0,
    defaultDailyInterestPct:
      v.defaultDailyInterestPct !== undefined ? toNum(v.defaultDailyInterestPct) : 0.0333,
    asaasApiKey: v.asaasApiKey || "",
    asaasSandbox: v.asaasSandbox !== undefined ? Boolean(v.asaasSandbox) : true,
    wooviAppId: v.wooviAppId || "",
    mercadoPagoToken: v.mercadoPagoToken || "",
    webhookSecret: v.webhookSecret || "credgestao-pix-hook",
  };
}

export interface LateChargesBreakdown {
  baseRemaining: number;
  daysOverdue: number;
  lateFeePct: number;
  dailyInterestPct: number;
  lateFeeAmount: number;
  lateInterestAmount: number;
  updatedTotalDue: number;
}

export function calculateLateCharges(
  baseRemaining: number,
  daysOverdue: number,
  lateFeePct = 2.0,
  dailyInterestPct = 0.0333
): LateChargesBreakdown {
  const base = Math.max(0, Math.round(baseRemaining * 100) / 100);
  const lateDays = Math.max(0, Math.floor(daysOverdue));
  if (base <= 0 || lateDays <= 0) {
    return {
      baseRemaining: base,
      daysOverdue: Math.max(0, lateDays),
      lateFeePct,
      dailyInterestPct,
      lateFeeAmount: 0,
      lateInterestAmount: 0,
      updatedTotalDue: base,
    };
  }
  const lateFeeAmount = Math.round(base * (lateFeePct / 100) * 100) / 100;
  const lateInterestAmount = Math.round(base * (dailyInterestPct / 100) * lateDays * 100) / 100;
  const updatedTotalDue = Math.round((base + lateFeeAmount + lateInterestAmount) * 100) / 100;
  return {
    baseRemaining: base,
    daysOverdue: lateDays,
    lateFeePct,
    dailyInterestPct,
    lateFeeAmount,
    lateInterestAmount,
    updatedTotalDue,
  };
}

// --- EMVCo / Bacen Standard PIX BR Code Generator with CRC16-CCITT ---
function sanitizeAscii(str: string, maxLen: number): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9 .\-/@]/g, "")
    .trim()
    .slice(0, maxLen)
    .toUpperCase();
}

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, "0");
  return `${id}${len}${value}`;
}

function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function generatePixBrCode(params: {
  pixKey: string;
  merchantName: string;
  merchantCity: string;
  amount: number;
  txid: string;
  description?: string;
}): string {
  const gui = tlv("00", "br.gov.bcb.pix");
  const key = tlv("01", params.pixKey.trim());
  const desc = params.description ? tlv("02", sanitizeAscii(params.description, 40)) : "";
  const merchantAccount = tlv("26", `${gui}${key}${desc}`);

  const cleanTxid = params.txid.replace(/[^a-zA-Z0-9]/g, "").slice(0, 25) || "CREDGESTAO";
  const additionalData = tlv("62", tlv("05", cleanTxid));

  const amountStr = Math.max(0.01, params.amount).toFixed(2);
  const name = sanitizeAscii(params.merchantName || "CREDGESTAO", 25) || "CREDGESTAO";
  const city = sanitizeAscii(params.merchantCity || "SAO PAULO", 15) || "SAO PAULO";

  const withoutCrc =
    tlv("00", "01") +
    merchantAccount +
    tlv("52", "0000") +
    tlv("53", "986") +
    tlv("54", amountStr) +
    tlv("58", "BR") +
    tlv("59", name) +
    tlv("60", city) +
    additionalData +
    "6304";

  return `${withoutCrc}${crc16Ccitt(withoutCrc)}`;
}

export async function createPixChargeForInstallment(installmentId: number) {
  const db = getDb();
  const pixConfig = await getPixConfig();

  const [inst] = await db.sql<Record<string, unknown>>`
    SELECT
      i.*,
      (CURRENT_DATE - i.due_date)::int AS days_overdue,
      c.contract_code,
      c.late_fee_pct,
      c.daily_interest_pct,
      cl.full_name AS client_name,
      cl.cpf AS client_cpf,
      cl.phone AS client_phone
    FROM installments i
    JOIN contracts c ON c.id = i.contract_id
    JOIN clients cl ON cl.id = i.client_id
    WHERE i.id = ${installmentId}
  `;

  if (!inst) throw new Error("Parcela não encontrada.");
  if (inst.status === "pago") throw new Error("Esta parcela já está paga.");

  const baseRemaining = Math.max(0, toNum(inst.total_amount) - toNum(inst.paid_amount));
  const late = calculateLateCharges(
    baseRemaining,
    Number(inst.days_overdue || 0),
    toNum(inst.late_fee_pct || pixConfig.defaultLateFeePct),
    toNum(inst.daily_interest_pct || pixConfig.defaultDailyInterestPct)
  );

  // Reuse an active PIX charge for this installment if total_amount matches and still valid
  const [existing] = await db.sql<Record<string, unknown>>`
    SELECT * FROM pix_charges
    WHERE installment_id = ${installmentId}
      AND status = 'ativa'
      AND total_amount = ${late.updatedTotalDue}
      AND (expires_at IS NULL OR expires_at > NOW())
    ORDER BY created_at DESC
    LIMIT 1
  `;
  if (existing) {
    return { charge: existing, breakdown: late, reused: true };
  }

  const txid = `CG${installmentId}${randomBytes(4).toString("hex").toUpperCase()}`.slice(0, 25);
  let providerUsed = pixConfig.provider;
  let externalId: string | null = null;
  let pixCopyPaste = "";
  const description = `${inst.contract_code} P${inst.installment_number}`;

  // Try live gateway if configured, otherwise cleanly fall back to EMV Bacen BR Code
  if (pixConfig.provider === "woovi" && pixConfig.wooviAppId) {
    try {
      const res = await fetch("https://api.openpix.com.br/api/v1/charge", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          Authorization: pixConfig.wooviAppId,
        },
        body: JSON.stringify({
          correlationID: txid,
          value: Math.round(late.updatedTotalDue * 100),
          comment: `Parcela ${inst.installment_number} - ${inst.contract_code}`,
          customer: {
            name: String(inst.client_name),
            taxID: String(inst.client_cpf).replace(/\D/g, ""),
          },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.charge?.brCode) {
          pixCopyPaste = String(data.charge.brCode);
          externalId = String(data.charge.correlationID || txid);
        }
      }
    } catch {
      // Fallback below
    }
  } else if (pixConfig.provider === "mercadopago" && pixConfig.mercadoPagoToken) {
    try {
      const res = await fetch("https://api.mercadopago.com/v1/payments", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          Authorization: `Bearer ${pixConfig.mercadoPagoToken}`,
          "X-Idempotency-Key": txid,
        },
        body: JSON.stringify({
          transaction_amount: late.updatedTotalDue,
          description: `Parcela ${inst.installment_number} - ${inst.contract_code}`,
          payment_method_id: "pix",
          external_reference: txid,
          payer: {
            email: "cliente@credgestao.com.br",
            first_name: String(inst.client_name).split(" ")[0],
            identification: {
              type: "CPF",
              number: String(inst.client_cpf).replace(/\D/g, ""),
            },
          },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const code = data?.point_of_interaction?.transaction_data?.qr_code;
        if (code) {
          pixCopyPaste = String(code);
          externalId = String(data.id || txid);
        }
      }
    } catch {
      // Fallback below
    }
  } else if (pixConfig.provider === "asaas" && pixConfig.asaasApiKey) {
    try {
      const baseApi = pixConfig.asaasSandbox
        ? "https://sandbox.asaas.com/api/v3"
        : "https://api.asaas.com/v3";
      const res = await fetch(`${baseApi}/pix/qrCodes/static`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          access_token: pixConfig.asaasApiKey,
        },
        body: JSON.stringify({
          addressKey: pixConfig.pixKey,
          description,
          value: late.updatedTotalDue,
          externalReference: txid,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.payload) {
          pixCopyPaste = String(data.payload);
          externalId = String(data.id || txid);
        }
      }
    } catch {
      // Fallback below
    }
  }

  if (!pixCopyPaste) {
    providerUsed = "chave_pix";
    pixCopyPaste = generatePixBrCode({
      pixKey: pixConfig.pixKey || "credgestao@pix.com.br",
      merchantName: pixConfig.merchantName,
      merchantCity: pixConfig.merchantCity,
      amount: late.updatedTotalDue,
      txid,
      description,
    });
  }

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const [created] = await db.sql<Record<string, unknown>>`
    INSERT INTO pix_charges (
      installment_id, contract_id, client_id, txid, provider, external_id,
      principal_due, late_fee_amount, late_interest_amount, total_amount,
      pix_copy_paste, status, expires_at
    ) VALUES (
      ${installmentId}, ${Number(inst.contract_id)}, ${Number(inst.client_id)},
      ${txid}, ${providerUsed}, ${externalId},
      ${late.baseRemaining}, ${late.lateFeeAmount}, ${late.lateInterestAmount}, ${late.updatedTotalDue},
      ${pixCopyPaste}, 'ativa', ${expiresAt}::timestamptz
    )
    RETURNING *
  `;

  return { charge: created, breakdown: late, reused: false };
}

export async function settleInstallmentPayment(params: {
  installmentId: number;
  amount: number;
  paymentDate?: string;
  paymentMethod?: string;
  notes?: string;
  pixChargeId?: number;
}) {
  const db = getDb();
  const paymentDate =
    String(params.paymentDate || "").slice(0, 10) || new Date().toISOString().slice(0, 10);
  const paymentMethod = params.paymentMethod || "PIX";

  const [inst] = await db.sql<Record<string, unknown>>`
    SELECT i.*, c.contract_code
    FROM installments i
    JOIN contracts c ON c.id = i.contract_id
    WHERE i.id = ${params.installmentId}
  `;
  if (!inst) throw new Error("Parcela não encontrada.");

  const totalAmt = toNum(inst.total_amount);
  const newPaid = Math.round((toNum(inst.paid_amount) + params.amount) * 100) / 100;
  // If paying full updated amount (which may include late fee/interest), cap paid_amount at totalAmt and mark fully paid
  const isFullyPaid = newPaid + 0.01 >= totalAmt;
  const newStatus = isFullyPaid ? "pago" : "parcial";
  const receiptCode = `REC-${inst.contract_code}-P${inst.installment_number}-${Date.now().toString().slice(-4)}`;

  const [payment] = await db.sql<Record<string, unknown>>`
    INSERT INTO payments (
      installment_id, contract_id, client_id, amount, payment_date, payment_method, notes, receipt_code
    ) VALUES (
      ${params.installmentId}, ${Number(inst.contract_id)}, ${Number(inst.client_id)},
      ${params.amount}, ${paymentDate}, ${paymentMethod}, ${params.notes || null}, ${receiptCode}
    )
    RETURNING *
  `;

  await db.sql`
    UPDATE installments
    SET paid_amount = ${Math.min(totalAmt, newPaid)},
        status = ${newStatus},
        paid_at = CASE WHEN ${isFullyPaid} THEN ${paymentDate}::timestamptz ELSE paid_at END
    WHERE id = ${params.installmentId}
  `;

  if (params.pixChargeId) {
    await db.sql`
      UPDATE pix_charges
      SET status = 'paga', paid_at = NOW(), updated_at = NOW()
      WHERE id = ${params.pixChargeId}
    `;
  } else if (isFullyPaid) {
    await db.sql`
      UPDATE pix_charges
      SET status = 'paga', paid_at = NOW(), updated_at = NOW()
      WHERE installment_id = ${params.installmentId} AND status = 'ativa'
    `;
  }

  if (isFullyPaid) {
    await db.sql`
      UPDATE collection_logs
      SET pending_status = 'regularizado', updated_at = NOW()
      WHERE installment_id = ${params.installmentId}
        AND pending_status != 'regularizado'
    `;
  }

  const [remainingRow] = await db.sql<{ open_count: number; overdue_count: number }>`
    SELECT
      COUNT(*) FILTER (WHERE status != 'pago')::int AS open_count,
      COUNT(*) FILTER (WHERE status = 'atrasado')::int AS overdue_count
    FROM installments
    WHERE contract_id = ${Number(inst.contract_id)}
  `;

  let newContractStatus = "ativo";
  if (Number(remainingRow?.open_count || 0) === 0) {
    newContractStatus = "quitado";
  } else if (Number(remainingRow?.overdue_count || 0) > 0) {
    newContractStatus = "inadimplente";
  }

  await db.sql`
    UPDATE contracts
    SET status = ${newContractStatus}, updated_at = NOW()
    WHERE id = ${Number(inst.contract_id)}
  `;

  const scoreUpdate = await recalculateClientScore(
    Number(inst.client_id),
    isFullyPaid
      ? `Pagamento confirmado (${paymentMethod}) — parcela ${inst.installment_number} (${inst.contract_code})`
      : `Pagamento parcial (${paymentMethod}) — parcela ${inst.installment_number} (${inst.contract_code})`
  );

  return {
    payment,
    installmentStatus: newStatus,
    contractStatus: newContractStatus,
    collectionsStopped: isFullyPaid,
    scoreUpdate,
  };
}
