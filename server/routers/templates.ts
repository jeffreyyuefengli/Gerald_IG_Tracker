import { z } from "zod";
import { eq, desc } from "drizzle-orm";
import { protectedProcedure, adminProcedure, router } from "../_core/trpc";
import { deliverableTemplates, deliverableTemplateItems, projectDeliverables } from "../../drizzle/schema";
import * as db from "../db";
import { TRPCError } from "@trpc/server";

export const templatesRouter = router({
  /** List all templates */
  list: protectedProcedure.query(async () => {
    const dbConn = await db.getDb();
    if (!dbConn) return [];
    const templates = await dbConn
      .select()
      .from(deliverableTemplates)
      .orderBy(desc(deliverableTemplates.createdAt));
    const items = await dbConn.select().from(deliverableTemplateItems);

    return templates.map((t: any) => ({
      ...t,
      items: items
        .filter((i: any) => i.templateId === t.id)
        .sort((a: any, b: any) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    }));
  }),

  /** Create a template (admin only) */
  create: adminProcedure
    .input(
      z.object({
        name: z.string().min(1).max(255),
        description: z.string().optional(),
        items: z.array(
          z.object({
            name: z.string().min(1).max(512),
            estimatedHours: z.number().min(0).default(0),
            relativeDays: z.number().min(0).default(7),
            sortOrder: z.number().default(0),
          })
        ),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [result] = await dbConn.insert(deliverableTemplates).values({
        name: input.name,
        description: input.description ?? null,
        createdByUserId: ctx.user.id,
      });
      const templateId = (result as any).insertId;

      if (input.items.length > 0) {
        await dbConn.insert(deliverableTemplateItems).values(
          input.items.map((item, idx) => ({
            templateId,
            name: item.name,
            estimatedHours: String(item.estimatedHours),
            relativeDays: item.relativeDays,
            sortOrder: item.sortOrder || idx,
          }))
        );
      }
      return { id: templateId };
    }),

  /** Delete a template (admin only) */
  delete: adminProcedure
    .input(z.object({ id: z.number().positive() }))
    .mutation(async ({ input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await dbConn.delete(deliverableTemplateItems).where(eq(deliverableTemplateItems.templateId, input.id));
      await dbConn.delete(deliverableTemplates).where(eq(deliverableTemplates.id, input.id));
      return { success: true };
    }),

  /** Apply a template to a project — creates deliverables from template items */
  applyTemplate: protectedProcedure
    .input(
      z.object({
        templateId: z.number().positive(),
        projectId: z.number().positive(),
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        assignedUserId: z.number().positive().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const items = await dbConn
        .select()
        .from(deliverableTemplateItems)
        .where(eq(deliverableTemplateItems.templateId, input.templateId));

      if (items.length === 0) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Template has no items" });
      }

      const startMs = new Date(input.startDate).getTime();
      const deliverableValues = items.map((item: any, idx: number) => {
        const deadlineDate = new Date(startMs + (item.relativeDays ?? 7) * 86400000);
        const deadline = deadlineDate.toISOString().split("T")[0];
        return {
          projectId: input.projectId,
          name: item.name,
          status: "Not Started" as const,
          deadline,
          startDate: input.startDate,
          assignedUserId: input.assignedUserId ?? null,
          hoursSpent: "0",
          aiEstimatedHours: item.estimatedHours ? String(item.estimatedHours) : null,
          sortOrder: item.sortOrder ?? idx,
        };
      });

      await dbConn.insert(projectDeliverables).values(deliverableValues);
      return { created: deliverableValues.length };
    }),
});
