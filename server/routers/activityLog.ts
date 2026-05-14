import { z } from "zod";
import { eq, desc, and, gte, lte, sql } from "drizzle-orm";
import { protectedProcedure, adminProcedure, router } from "../_core/trpc";
import { activityLog, users, projectDeliverables } from "../../drizzle/schema";
import * as db from "../db";

// ─── Helper to log activity (call from other routers) ───────────────────────
export async function logActivity(
  userId: number,
  action: string,
  entityType?: string,
  entityId?: number,
  entityName?: string,
  details?: string
) {
  const dbConn = await db.getDb();
  if (!dbConn) return;
  await dbConn.insert(activityLog).values({
    userId,
    action,
    entityType: entityType ?? null,
    entityId: entityId ?? null,
    entityName: entityName ?? null,
    details: details ?? null,
  });
}

export const activityLogRouter = router({
  /** List activity log entries (admin only) */
  list: adminProcedure
    .input(
      z.object({
        userId: z.number().positive().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        limit: z.number().min(1).max(500).default(100),
        offset: z.number().min(0).default(0),
      })
    )
    .query(async ({ input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) return { entries: [], total: 0 };

      const conditions: any[] = [];
      if (input.userId) conditions.push(eq(activityLog.userId, input.userId));
      if (input.startDate) conditions.push(gte(activityLog.createdAt, new Date(input.startDate)));
      if (input.endDate) conditions.push(lte(activityLog.createdAt, new Date(input.endDate + "T23:59:59")));

      const where = conditions.length > 0 ? and(...conditions) : undefined;

      const entries = await dbConn
        .select()
        .from(activityLog)
        .where(where)
        .orderBy(desc(activityLog.createdAt))
        .limit(input.limit)
        .offset(input.offset);

      const [countResult] = await dbConn
        .select({ count: sql<number>`count(*)` })
        .from(activityLog)
        .where(where);

      // Enrich with user names
      const allUsers = await dbConn.select().from(users);
      const userMap = new Map(allUsers.map((u: any) => [u.id, u.name ?? u.email ?? "Unknown"]));

      return {
        entries: entries.map((e: any) => ({
          ...e,
          userName: userMap.get(e.userId) ?? "Unknown",
        })),
        total: Number(countResult?.count ?? 0),
      };
    }),

  /** Get response time metrics per analyst (admin only) */
  responseMetrics: adminProcedure.query(async () => {
    const dbConn = await db.getDb();
    if (!dbConn) return [];

    const allUsers = await dbConn.select().from(users);
    const allDeliverables = await dbConn.select().from(projectDeliverables);
    const allLogs = await dbConn
      .select()
      .from(activityLog)
      .where(eq(activityLog.action, "deliverable_status_changed"));

    const metrics = allUsers
      .filter((u: any) => u.role === "user")
      .map((user: any) => {
        const userDeliverables = allDeliverables.filter((d: any) => d.assignedUserId === user.id);
        const userLogs = allLogs.filter((l: any) => l.userId === user.id);

        const responseTimes: number[] = [];
        for (const d of userDeliverables) {
          const firstUpdate = userLogs.find(
            (l: any) => l.entityId === d.id && l.entityType === "deliverable"
          );
          if (firstUpdate && d.createdAt) {
            const diff = new Date(firstUpdate.createdAt).getTime() - new Date(d.createdAt).getTime();
            if (diff > 0) responseTimes.push(diff / (1000 * 60 * 60));
          }
        }

        const avgResponseHours =
          responseTimes.length > 0
            ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
            : null;

        return {
          userId: user.id,
          userName: user.name ?? user.email ?? "Unknown",
          avgResponseHours: avgResponseHours ? Math.round(avgResponseHours * 10) / 10 : null,
          totalDeliverables: userDeliverables.length,
        };
      });

    return metrics;
  }),
});
