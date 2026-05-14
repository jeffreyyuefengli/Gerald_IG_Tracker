import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { storageGetSignedUrl } from "../storage";

async function checkDeliverableAccess(deliverableId: number, userId: number, userRole: string) {
  const { projectDeliverables } = await import("../../drizzle/schema");
  const { eq } = await import("drizzle-orm");
  const dbConn = await db.getDb();
  if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database not available" });
  const rows = await dbConn.select().from(projectDeliverables).where(eq(projectDeliverables.id, deliverableId)).limit(1);
  if (rows.length === 0) throw new TRPCError({ code: "NOT_FOUND", message: "Deliverable not found" });
  const deliverable = rows[0];
  if (userRole === "admin") return deliverable;
  const project = await db.getProjectById(deliverable.projectId);
  if (project && project.leadUserId === userId) return deliverable;
  if (deliverable.assignedUserId === userId) return deliverable;
  const assignees = await db.getProjectAssignees(deliverable.projectId);
  if (assignees.some(a => a.userId === userId)) return deliverable;
  throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
}

export const attachmentsRouter = router({
  /** List all attachments for a given deliverable (project members only) */
  list: protectedProcedure
    .input(z.object({ deliverableId: z.number().int().positive() }))
    .query(async ({ input, ctx }) => {
      await checkDeliverableAccess(input.deliverableId, ctx.user.id, ctx.user.role);
      return db.getAttachmentsByDeliverable(input.deliverableId);
    }),

  /** Delete an attachment — only the uploader or an admin can delete */
  delete: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input, ctx }) => {
      const attachment = await db.getAttachmentById(input.id);
      if (!attachment) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Attachment not found" });
      }
      const isOwner = attachment.uploadedByUserId === ctx.user.id;
      const isAdmin = ctx.user.role === "admin";
      if (!isOwner && !isAdmin) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Not allowed to delete this attachment" });
      }
      await db.deleteAttachment(input.id);
      return { success: true };
    }),

  /** Get attachment counts for a list of deliverable IDs (for badges) */
  counts: protectedProcedure
    .input(z.object({ deliverableIds: z.array(z.number().int().positive()) }))
    .query(async ({ input }) => {
      return db.getAttachmentCountsByDeliverables(input.deliverableIds);
    }),

  /** Get a short-lived signed URL for previewing an attachment (e.g. in Office Online Viewer) */
  getSignedUrl: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ input }) => {
      const attachment = await db.getAttachmentById(input.id);
      if (!attachment) throw new TRPCError({ code: "NOT_FOUND", message: "Attachment not found" });
      // Any authenticated user can get a signed URL
      const signedUrl = await storageGetSignedUrl(attachment.fileKey);
      return { signedUrl, filename: attachment.filename, mimeType: attachment.mimeType };
    }),
});
