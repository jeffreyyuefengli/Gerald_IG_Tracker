import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import * as db from "../db";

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

export const commentsRouter = router({
  /** List comments for a deliverable (chronological) */
  list: protectedProcedure
    .input(z.object({ deliverableId: z.number().positive() }))
    .query(async ({ input, ctx }) => {
      await checkDeliverableAccess(input.deliverableId, ctx.user.id, ctx.user.role);
      const comments = await db.getCommentsByDeliverable(input.deliverableId);
      // Enrich with user names
      const allUsers = await db.getAllUsers();
      const userMap = new Map(allUsers.map(u => [u.id, u]));
      return comments.map(c => ({
        ...c,
        userName: userMap.get(c.userId)?.name ?? "Unknown",
        userRole: userMap.get(c.userId)?.role ?? "user",
      }));
    }),

  /** Create a comment on a deliverable */
  create: protectedProcedure
    .input(z.object({
      deliverableId: z.number().positive(),
      text: z.string().min(1).max(5000),
    }))
    .mutation(async ({ input, ctx }) => {
      await checkDeliverableAccess(input.deliverableId, ctx.user.id, ctx.user.role);
      const id = await db.createComment({
        deliverableId: input.deliverableId,
        userId: ctx.user.id,
        text: input.text,
      });

      // Project-wide notification: notify ALL project members except the commenter
      const { projectDeliverables } = await import("../../drizzle/schema");
      const { eq } = await import("drizzle-orm");
      const dbConn = await db.getDb();
      if (dbConn) {
        const rows = await dbConn.select().from(projectDeliverables).where(eq(projectDeliverables.id, input.deliverableId)).limit(1);
        const deliverable = rows[0];
        if (deliverable) {
          const project = await db.getProjectById(deliverable.projectId);
          const commenterName = ctx.user.name ?? "Someone";
          const deliverableName = deliverable.name ?? "a deliverable";

          // Collect all project members
          const recipientIds = new Set<number>();
          if (project && project.leadUserId) recipientIds.add(project.leadUserId);
          if (deliverable.assignedUserId) recipientIds.add(deliverable.assignedUserId);
          const projectMembers = await db.getProjectAssignees(deliverable.projectId);
          projectMembers.forEach(m => recipientIds.add(m.userId));
          const allUsers = await db.getAllUsers();
          allUsers.filter(u => u.role === "admin").forEach(a => recipientIds.add(a.id));
          // Remove the commenter
          recipientIds.delete(ctx.user.id);

          for (const uid of Array.from(recipientIds)) {
            await db.createNotification({
              userId: uid,
              type: "comment",
              title: `${commenterName} commented on "${deliverableName}"`,
              message: input.text.slice(0, 200),
              deliverableId: input.deliverableId,
            });
          }
        }
      }

      return { success: true, id };
    }),
});
