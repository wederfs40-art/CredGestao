import type { Config, Context } from "@netlify/functions";
import { errorJson, getDb, json, requireAdmin, toNum, verifyClientSession } from "./lib/db.ts";
import {
  createPixChargeForInstallment,
  getPixConfig,
  settleInstallmentPayment,
} from "./lib/fintech.ts";

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  const path = url.pathname;
  const db = getDb();

  try {
    // PUBLIC WEBHOOK: POST /api/pix-webhook (Asaas, Woovi/OpenPix, Mercado Pago, or custom bank webhook)
    if (path === "/api/pix-webhook") {
      if (req.method === "GET") {
        return json({ status: "pix_webhook_ready" });
      }
      if (req.method === "POST") {
        const pixConfig = await getPixConfig();
        const body = await req.json().catch(() => ({}));

        // Optional secret check if caller passes ?secret= or header x-webhook-secret
        const providedSecret =
          url.searchParams.get("secret") ||
          req.headers.get("x-webhook-secret") ||
          req.headers.get("asaas-access-token");

        if (
          pixConfig.webhookSecret &&
          providedSecret &&
          providedSecret !== pixConfig.webhookSecret
        ) {
          return errorJson("Assinatura de webhook PIX inválida.", 401);
        }

        // Normalize txid / externalId across gateways
        let txid = "";
        let externalId = "";
        let paidAmount = 0;
        let isPaidEvent = false;

        // 1. Asaas format
        if (body?.event && body?.payment) {
          if (["PAYMENT_RECEIVED", "PAYMENT_CONFIRMED"].includes(String(body.event))) {
            isPaidEvent = true;
            txid = String(body.payment.externalReference || "");
            externalId = String(body.payment.id || "");
            paidAmount = toNum(body.payment.value);
          }
        }
        // 2. Woovi / OpenPix format
        else if (body?.event === "OPENPIX:CHARGE_COMPLETED" && body?.charge) {
          isPaidEvent = true;
          txid = String(body.charge.correlationID || "");
          externalId = String(body.charge.correlationID || "");
          paidAmount = toNum(body.charge.value) / 100;
        }
        // 3. Mercado Pago format
        else if (body?.action?.startsWith("payment") || body?.type === "payment") {
          externalId = String(body?.data?.id || "");
          if (externalId && pixConfig.mercadoPagoToken) {
            const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${externalId}`, {
              headers: { Authorization: `Bearer ${pixConfig.mercadoPagoToken}` },
            });
            if (mpRes.ok) {
              const mpData = await mpRes.json();
              if (mpData.status === "approved") {
                isPaidEvent = true;
                txid = String(mpData.external_reference || "");
                paidAmount = toNum(mpData.transaction_amount);
              }
            }
          }
        }
        // 4. Generic / direct webhook format { txid, status: "paid", amount }
        else if (body?.txid && ["paid", "paga", "confirmed", "concluida"].includes(String(body.status || "").toLowerCase())) {
          isPaidEvent = true;
          txid = String(body.txid);
          paidAmount = toNum(body.amount);
        }

        if (!isPaidEvent || (!txid && !externalId)) {
          return json({ received: true, settled: false });
        }

        const [charge] = await db.sql<Record<string, unknown>>`
          SELECT * FROM pix_charges
          WHERE (txid = ${txid} AND ${txid !== ""})
             OR (external_id = ${externalId} AND ${externalId !== ""})
          LIMIT 1
        `;

        if (!charge) {
          return json({ received: true, settled: false, reason: "charge_not_found" });
        }
        if (charge.status === "paga") {
          return json({ received: true, settled: true, alreadyPaid: true });
        }

        const settleAmt = paidAmount > 0 ? paidAmount : toNum(charge.total_amount);
        const settlement = await settleInstallmentPayment({
          installmentId: Number(charge.installment_id),
          amount: settleAmt,
          paymentMethod: "PIX Automático",
          notes: `Baixa automática via Webhook PIX (TXID: ${charge.txid})`,
          pixChargeId: Number(charge.id),
        });

        return json({
          received: true,
          settled: true,
          txid: charge.txid,
          receiptCode: settlement.payment.receipt_code,
          collectionsStopped: settlement.collectionsStopped,
        });
      }
    }

    // CLIENT PORTAL: POST /api/portal/:token/pix/charge
    if (path.startsWith("/api/portal/") && path.endsWith("/pix/charge") && req.method === "POST") {
      const accessToken = String(context.params?.token || "");
      const session = verifyClientSession(req, accessToken);
      if (session instanceof Response) return session;

      const body = await req.json();
      const installmentId = Number(body.installmentId);
      if (!installmentId) return errorJson("Parcela inválida.", 400);

      // Verify ownership
      const [inst] = await db.sql<{ id: number }>`
        SELECT id FROM installments WHERE id = ${installmentId} AND client_id = ${session.clientId}
      `;
      if (!inst) return errorJson("Parcela não encontrada para este cliente.", 404);

      const res = await createPixChargeForInstallment(installmentId);
      return json({ ok: true, ...res });
    }

    // ADMIN ROUTES below
    const authErr = requireAdmin(req);
    if (authErr) return authErr;

    // GET /api/admin/pix/charges
    if (path === "/api/admin/pix/charges" && req.method === "GET") {
      const charges = await db.sql<Record<string, unknown>>`
        SELECT
          pc.*,
          cl.full_name AS client_name,
          c.contract_code,
          i.installment_number
        FROM pix_charges pc
        JOIN clients cl ON cl.id = pc.client_id
        JOIN contracts c ON c.id = pc.contract_id
        JOIN installments i ON i.id = pc.installment_id
        ORDER BY pc.created_at DESC
        LIMIT 80
      `;
      return json({ charges });
    }

    // POST /api/admin/pix/charge (Admin generates PIX charge for an installment)
    if (path === "/api/admin/pix/charge" && req.method === "POST") {
      const body = await req.json();
      const installmentId = Number(body.installmentId);
      if (!installmentId) return errorJson("Informe o ID da parcela.", 400);

      const res = await createPixChargeForInstallment(installmentId);
      return json({ ok: true, ...res }, 201);
    }

    // POST /api/admin/pix/confirm (Admin confirms / simulates instant PIX settlement)
    if (path === "/api/admin/pix/confirm" && req.method === "POST") {
      const body = await req.json();
      const txid = String(body.txid || "");
      const [charge] = await db.sql<Record<string, unknown>>`
        SELECT * FROM pix_charges WHERE txid = ${txid}
      `;
      if (!charge) return errorJson("Cobrança PIX não encontrada.", 404);
      if (charge.status === "paga") return errorJson("Esta cobrança PIX já foi liquidada.", 400);

      const settlement = await settleInstallmentPayment({
        installmentId: Number(charge.installment_id),
        amount: toNum(charge.total_amount),
        paymentMethod: "PIX Automático",
        notes: `Liquidação PIX confirmada (TXID: ${charge.txid})`,
        pixChargeId: Number(charge.id),
      });

      return json({ ok: true, ...settlement });
    }

    return errorJson("Rota PIX não encontrada.", 404);
  } catch (err) {
    console.error("api-pix error:", err);
    return errorJson(`Erro PIX: ${err instanceof Error ? err.message : String(err)}`, 500);
  }
};

export const config: Config = {
  path: [
    "/api/pix-webhook",
    "/api/portal/:token/pix/charge",
    "/api/admin/pix/charges",
    "/api/admin/pix/charge",
    "/api/admin/pix/confirm",
  ],
};
