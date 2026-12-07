import type { Config, Context } from "@netlify/functions";
import { errorJson, getDb, getSiteOrigin, json, requireAdmin, toNum } from "./lib/db.ts";
import { buildCollectionQueue, normalizePhoneBR, runCollectionCycle } from "./lib/collections.ts";

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  const path = url.pathname;
  const db = getDb();

  try {
    // PUBLIC WEBHOOK: POST /api/whatsapp-webhook (receives client replies from Evolution API / Z-API / Meta Cloud API)
    if (path === "/api/whatsapp-webhook") {
      if (req.method === "GET") {
        // Meta Cloud API webhook challenge verification
        const challenge = url.searchParams.get("hub.challenge");
        if (challenge) return new Response(challenge, { status: 200 });
        return json({ status: "webhook_ready" });
      }
      if (req.method === "POST") {
        const payload = await req.json().catch(() => ({}));
        // Extract sender phone & message across Evolution API, Z-API, Meta Cloud API, or generic JSON
        let senderPhone = "";
        let replyText = "";

        if (payload?.data?.key?.remoteJid) {
          senderPhone = String(payload.data.key.remoteJid).replace(/@.*$/, "");
          replyText =
            payload.data.message?.conversation ||
            payload.data.message?.extendedTextMessage?.text ||
            "";
        } else if (payload?.phone && payload?.text?.message) {
          senderPhone = String(payload.phone);
          replyText = String(payload.text.message);
        } else if (payload?.entry?.[0]?.changes?.[0]?.value?.messages?.[0]) {
          const m = payload.entry[0].changes[0].value.messages[0];
          senderPhone = String(m.from || "");
          replyText = String(m.text?.body || "");
        } else if (payload?.phone && payload?.message) {
          senderPhone = String(payload.phone);
          replyText = String(payload.message);
        }

        const normalized = normalizePhoneBR(senderPhone);
        if (normalized && replyText) {
          const suffix = normalized.slice(-9);
          const [latestLog] = await db.sql<{ id: number }>`
            SELECT cl.id
            FROM collection_logs cl
            JOIN clients c ON c.id = cl.client_id
            WHERE regexp_replace(c.phone, '\D', '', 'g') LIKE ${"%" + suffix}
              AND cl.pending_status != 'regularizado'
            ORDER BY cl.sent_at DESC
            LIMIT 1
          `;
          if (latestLog?.id) {
            await db.sql`
              UPDATE collection_logs
              SET client_response = ${replyText}, updated_at = NOW()
              WHERE id = ${latestLog.id}
            `;
          }
        }
        return json({ received: true });
      }
    }

    // All /api/admin/collections/* routes require admin auth
    const authErr = requireAdmin(req);
    if (authErr) return authErr;

    // GET /api/admin/collections/rules
    if (path === "/api/admin/collections/rules" && req.method === "GET") {
      const rules = await db.sql<Record<string, unknown>>`
        SELECT * FROM collection_rules ORDER BY sort_order ASC, id ASC
      `;
      return json({ rules });
    }

    // PUT /api/admin/collections/rules/:id
    if (path.startsWith("/api/admin/collections/rules/") && req.method === "PUT") {
      const id = Number(context.params?.id);
      const body = await req.json();
      const [updated] = await db.sql<Record<string, unknown>>`
        UPDATE collection_rules
        SET
          name = COALESCE(${body.name ?? null}, name),
          tone = COALESCE(${body.tone ?? null}, tone),
          min_days_overdue = COALESCE(${body.minDaysOverdue !== undefined ? Number(body.minDaysOverdue) : null}, min_days_overdue),
          max_days_overdue = ${body.maxDaysOverdue !== undefined && body.maxDaysOverdue !== null && body.maxDaysOverdue !== "" ? Number(body.maxDaysOverdue) : null},
          message_template = COALESCE(${body.messageTemplate ?? null}, message_template),
          active = COALESCE(${body.active !== undefined ? Boolean(body.active) : null}, active),
          updated_at = NOW()
        WHERE id = ${id}
        RETURNING *
      `;
      if (!updated) return errorJson("Regra de cobrança não encontrada.", 404);
      return json({ ok: true, rule: updated });
    }

    // GET /api/admin/collections/queue
    if (path === "/api/admin/collections/queue" && req.method === "GET") {
      const queue = await buildCollectionQueue(getSiteOrigin(req));
      return json({ queue });
    }

    // POST /api/admin/collections/run (Run full automatic cycle OR single installment send)
    if (path === "/api/admin/collections/run" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const result = await runCollectionCycle(getSiteOrigin(req), {
        onlyInstallmentId: body.installmentId ? Number(body.installmentId) : undefined,
        force: Boolean(body.force),
        customMessage: body.customMessage ? String(body.customMessage) : undefined,
        ignoreScheduleWindow: Boolean(body.ignoreScheduleWindow),
      });
      return json({ ok: true, ...result });
    }

    // GET /api/admin/collections/logs
    if (path === "/api/admin/collections/logs" && req.method === "GET") {
      const logs = await db.sql<Record<string, unknown>>`
        SELECT
          cl.*,
          cl.payment_promise_date::text AS payment_promise_date_str,
          c.full_name AS client_name,
          c.phone AS client_phone,
          ct.contract_code,
          i.installment_number,
          i.due_date::text AS installment_due_date,
          i.status AS installment_status,
          (i.total_amount - i.paid_amount) AS installment_remaining
        FROM collection_logs cl
        JOIN clients c ON c.id = cl.client_id
        JOIN contracts ct ON ct.id = cl.contract_id
        JOIN installments i ON i.id = cl.installment_id
        ORDER BY cl.sent_at DESC
        LIMIT 150
      `;
      return json({ logs });
    }

    // PUT /api/admin/collections/logs/:id (Record client response, payment promise, and status)
    if (path.startsWith("/api/admin/collections/logs/") && req.method === "PUT") {
      const id = Number(context.params?.id);
      const body = await req.json();
      const [updated] = await db.sql<Record<string, unknown>>`
        UPDATE collection_logs
        SET
          client_response = ${body.clientResponse ?? null},
          payment_promise_date = ${body.paymentPromiseDate ? String(body.paymentPromiseDate).slice(0, 10) : null},
          payment_promise_amount = ${body.paymentPromiseAmount !== undefined && body.paymentPromiseAmount !== "" && body.paymentPromiseAmount !== null ? toNum(body.paymentPromiseAmount) : null},
          payment_promise_notes = ${body.paymentPromiseNotes ?? null},
          pending_status = COALESCE(${body.pendingStatus ?? null}, pending_status),
          updated_at = NOW()
        WHERE id = ${id}
        RETURNING *
      `;
      if (!updated) return errorJson("Registro de cobrança não encontrado.", 404);
      return json({ ok: true, log: updated });
    }

    return errorJson("Rota de cobranças não encontrada.", 404);
  } catch (err) {
    console.error("api-collections error:", err);
    return errorJson(`Erro interno: ${err instanceof Error ? err.message : String(err)}`, 500);
  }
};

export const config: Config = {
  path: [
    "/api/whatsapp-webhook",
    "/api/admin/collections/rules",
    "/api/admin/collections/rules/:id",
    "/api/admin/collections/queue",
    "/api/admin/collections/run",
    "/api/admin/collections/logs",
    "/api/admin/collections/logs/:id",
  ],
};
