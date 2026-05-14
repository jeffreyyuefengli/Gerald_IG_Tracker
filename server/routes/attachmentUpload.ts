/**
 * REST endpoint for file attachment uploads.
 * POST /api/attachments/upload
 *   - multipart/form-data: field "deliverableId" (number) + field "file" (binary)
 *   - Authenticates via session cookie (same JWT used by tRPC)
 *   - Uploads to S3 via storagePut, saves metadata to deliverable_attachments table
 *   - Returns the created attachment record
 */

import type { Express, Request, Response } from "express";
import multer from "multer";
import { sdk } from "../_core/sdk";
import * as db from "../db";
import { storagePut, storageGetSignedUrl } from "../storage";
import { ENV } from "../_core/env";

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  // Excel
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  // PowerPoint
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  // Images
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/tiff",
  // Email
  "message/rfc822",          // .eml
  "application/vnd.ms-outlook", // .msg
  "application/octet-stream",   // fallback for .msg / .eml on some systems
  // Text
  "text/plain",
  "text/csv",
  "application/csv",
]);

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

// Store file in memory (buffer) — we'll stream it to S3
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    // Accept if MIME type is in the allowed set, or if extension is .eml/.msg
    const ext = file.originalname.split(".").pop()?.toLowerCase();
    const officeExts = new Set(["eml", "msg", "xlsx", "xls", "xls", "pptx", "ppt", "csv", "txt"]);
    if (ALLOWED_MIME_TYPES.has(file.mimetype) || (ext && officeExts.has(ext))) {
      cb(null, true);
    } else {
      cb(new Error(`File type not allowed: ${file.mimetype}`));
    }
  },
});

export function registerAttachmentRoutes(app: Express) {
  /**
   * GET /api/attachments/download/:id
   * Any authenticated user can download any attachment by ID.
   * Proxies the file from S3 with proper Content-Disposition header.
   */
  app.get("/api/attachments/download/:id", async (req: Request, res: Response) => {
    try {
      // Authenticate — any logged-in user can download
      await sdk.authenticateRequest(req);

      const attachmentId = parseInt(req.params.id, 10);
      if (!attachmentId || isNaN(attachmentId)) {
        res.status(400).json({ error: "Invalid attachment ID" });
        return;
      }

      const attachment = await db.getAttachmentById(attachmentId);
      if (!attachment) {
        res.status(404).json({ error: "Attachment not found" });
        return;
      }

      // Get a signed URL for the file from storage
      const forgeUrl = ENV.forgeApiUrl;
      const forgeKey = ENV.forgeApiKey;
      if (!forgeUrl || !forgeKey) {
        res.status(500).json({ error: "Storage not configured" });
        return;
      }

      const getUrl = new URL("v1/storage/presign/get", forgeUrl.replace(/\/+$/, "") + "/");
      getUrl.searchParams.set("path", attachment.fileKey);
      const forgeResp = await fetch(getUrl.toString(), {
        headers: { Authorization: `Bearer ${forgeKey}` },
      });

      if (!forgeResp.ok) {
        res.status(502).json({ error: "Failed to get download URL" });
        return;
      }

      const { url: signedUrl } = (await forgeResp.json()) as { url: string };
      if (!signedUrl) {
        res.status(502).json({ error: "Empty signed URL" });
        return;
      }

      // Proxy the file to avoid cross-origin issues in the browser
      const fileResp = await fetch(signedUrl);
      if (!fileResp.ok) {
        res.status(502).json({ error: "Failed to fetch file from storage" });
        return;
      }

      const contentType = attachment.mimeType || fileResp.headers.get("content-type") || "application/octet-stream";
      const safeFilename = attachment.filename.replace(/"/g, "_");

      res.set("Content-Type", contentType);
      res.set("Content-Disposition", `attachment; filename="${safeFilename}"`);
      res.set("Cache-Control", "no-store");
      if (attachment.fileSize) {
        res.set("Content-Length", String(attachment.fileSize));
      }

      const arrayBuf = await fileResp.arrayBuffer();
      res.send(Buffer.from(arrayBuf));
    } catch (err: any) {
      console.error("[AttachmentDownload] Error:", err);
      if (err?.message?.includes("Invalid session") || err?.message?.includes("Forbidden")) {
        res.status(401).json({ error: "Unauthorized" });
      } else {
        res.status(500).json({ error: "Download failed" });
      }
    }
  });

  // Upload a file and attach it to a deliverable
  app.post(
    "/api/attachments/upload",
    upload.single("file"),
    async (req: Request, res: Response) => {
      try {
        // Authenticate
        const user = await sdk.authenticateRequest(req);

        // Validate inputs
        const deliverableId = parseInt(req.body?.deliverableId, 10);
        if (!deliverableId || isNaN(deliverableId)) {
          res.status(400).json({ error: "deliverableId is required" });
          return;
        }

        const file = req.file;
        if (!file) {
          res.status(400).json({ error: "No file uploaded" });
          return;
        }

        // Build a safe S3 key
        const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
        const s3Key = `attachments/deliverable-${deliverableId}/${safeName}`;

        // Upload to S3
        const { key } = await storagePut(s3Key, file.buffer, file.mimetype);

        // Save metadata to DB
        const attachmentId = await db.createAttachment({
          deliverableId,
          uploadedByUserId: user.id,
          filename: file.originalname,
          mimeType: file.mimetype,
          fileKey: key,
          fileSize: file.size,
        });

        const attachment = await db.getAttachmentById(attachmentId);
        res.status(201).json(attachment);
      } catch (err: any) {
        console.error("[AttachmentUpload] Error:", err);
        if (err?.message?.includes("Invalid session") || err?.message?.includes("Forbidden")) {
          res.status(401).json({ error: "Unauthorized" });
        } else if (err?.message?.includes("File type not allowed")) {
          res.status(400).json({ error: err.message });
        } else if (err?.code === "LIMIT_FILE_SIZE") {
          res.status(413).json({ error: "File too large (max 25 MB)" });
        } else {
          res.status(500).json({ error: "Upload failed" });
        }
      }
    }
  );
}
