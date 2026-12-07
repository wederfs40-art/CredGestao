import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { randomBytes } from "node:crypto";
import { errorJson, getBearerToken, getDb, json, requireAdmin, verifyToken } from "./lib/db.ts";

const STORE_NAME = "credgestao-documents";
const MAX_BYTES = 4 * 1024 * 1024; // 4 MB limit per file (within Netlify 4.5MB binary limit)

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  const path = url.pathname;
  const db = getDb();

  try {
    // POST /api/files/upload
    if (path === "/api/files/upload" && req.method === "POST") {
      const form = await req.formData();
      const file = form.get("file");
      const ownerType = String(form.get("ownerType") || "pending_pre_analysis");
      const ownerId = Number(form.get("ownerId") || 0);
      const category = String(form.get("category") || "outro");

      if (!(file instanceof File)) {
        return errorJson("Arquivo inválido ou ausente.", 400);
      }
      if (file.size > MAX_BYTES) {
        return errorJson("Arquivo muito grande. Tamanho máximo permitido: 4 MB por arquivo.", 400);
      }

      // Only allow non-admin uploads for pending_pre_analysis (public pre-analysis form)
      if (ownerType !== "pending_pre_analysis") {
        const authErr = requireAdmin(req);
        if (authErr) return authErr;
      }

      const safeExt = (file.name.split(".").pop() || "bin").replace(/[^a-zA-Z0-9]/g, "").slice(0, 10);
      const blobKey = `${ownerType}/${Date.now()}-${randomBytes(6).toString("hex")}.${safeExt}`;

      const store = getStore(STORE_NAME);
      const buf = await file.arrayBuffer();
      await store.set(blobKey, buf, {
        metadata: {
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          category,
        },
      });

      const [doc] = await db.sql<Record<string, unknown>>`
        INSERT INTO documents (owner_type, owner_id, category, file_name, mime_type, file_size, blob_key)
        VALUES (
          ${ownerType}, ${ownerId}, ${category},
          ${file.name}, ${file.type || "application/octet-stream"}, ${file.size}, ${blobKey}
        )
        RETURNING id, owner_type, owner_id, category, file_name, mime_type, file_size, uploaded_at
      `;

      return json({ ok: true, document: doc }, 201);
    }

    // GET /api/files/:id (Authenticated download for admin or owning client)
    if (context.params?.id && req.method === "GET") {
      const docId = Number(context.params.id);
      const [doc] = await db.sql<Record<string, unknown>>`
        SELECT * FROM documents WHERE id = ${docId}
      `;
      if (!doc) return errorJson("Documento não encontrado.", 404);

      // Verify auth via Authorization header or ?token= query param (for direct browser downloads)
      const bearer = getBearerToken(req) || url.searchParams.get("token");
      const payload = verifyToken<{ role?: string; clientId?: number }>(bearer);
      if (!payload) {
        return errorJson("Autenticação necessária para baixar este documento.", 401);
      }

      if (payload.role !== "admin") {
        if (payload.role !== "client" || !payload.clientId) {
          return errorJson("Acesso negado a este documento.", 403);
        }
        // Confirm client owns this document
        let owns = false;
        if (doc.owner_type === "client" && Number(doc.owner_id) === payload.clientId) {
          owns = true;
        } else if (doc.owner_type === "contract") {
          const [ctr] = await db.sql<{ id: number }>`
            SELECT id FROM contracts WHERE id = ${Number(doc.owner_id)} AND client_id = ${payload.clientId}
          `;
          if (ctr) owns = true;
        }
        if (!owns) return errorJson("Você não tem permissão para acessar este documento.", 403);
      }

      const store = getStore(STORE_NAME);
      const data = await store.get(String(doc.blob_key), { type: "arrayBuffer" });
      if (data === null) return errorJson("Arquivo não encontrado no armazenamento.", 404);

      return new Response(data, {
        status: 200,
        headers: {
          "content-type": String(doc.mime_type || "application/octet-stream"),
          "content-disposition": `inline; filename="${String(doc.file_name).replace(/"/g, "")}"`,
          "cache-control": "private, max-age=300",
        },
      });
    }

    return errorJson("Rota de arquivos não encontrada.", 404);
  } catch (err) {
    console.error("api-files error:", err);
    return errorJson(`Erro interno: ${err instanceof Error ? err.message : String(err)}`, 500);
  }
};

export const config: Config = {
  path: ["/api/files/upload", "/api/files/:id"],
};
