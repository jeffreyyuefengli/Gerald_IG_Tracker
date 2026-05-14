import { z } from "zod";
import { eq, and, desc, gte, lte } from "drizzle-orm";
import { protectedProcedure, adminProcedure, router } from "../_core/trpc";
import { goals, users, projectDeliverables, scheduleBlocks } from "../../drizzle/schema";
import * as db from "../db";
import { TRPCError } from "@trpc/server";

function getCurrentQuarter(): string {
  const now = new Date();
  const q = Math.ceil((now.getMonth() + 1) / 3);
  return `${now.getFullYear()}-Q${q}`;
}

function getQuarterDateRange(quarter: string): { start: string; end: string } {
  const [year, q] = quarter.split("-Q");
  const qNum = parseInt(q);
  const startMonth = (qNum - 1) * 3;
  const start = `${year}-${String(startMonth + 1).padStart(2, "0")}-01`;
  const endMonth = startMonth + 3;
  const endDate = new Date(parseInt(year), endMonth, 0);
  const end = endDate.toISOString().split("T")[0];
  return { start, end };
}

export const goalsRouter = router({
  /** List goals (admin sees all, user sees own) */
  list: protectedProcedure
    .input(z.object({ quarter: z.string().optional(), userId: z.number().optional() }).optional())
    .query(async ({ ctx, input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) return [];

      const quarter = input?.quarter ?? getCurrentQuarter();
      const conditions: any[] = [eq(goals.quarter, quarter)];

      if (ctx.user.role !== "admin") {
        conditions.push(eq(goals.userId, ctx.user.id));
      } else if (input?.userId) {
        conditions.push(eq(goals.userId, input.userId));
      }

      const result = await dbConn
        .select()
        .from(goals)
        .where(and(...conditions))
        .orderBy(desc(goals.createdAt));

      const allUsers = await dbConn.select().from(users);
      const userMap = new Map(allUsers.map((u: any) => [u.id, u.name ?? u.email ?? "Unknown"]));

      return result.map((g: any) => ({
        ...g,
        userName: userMap.get(g.userId) ?? "Unknown",
        targetValue: Number(g.targetValue),
        currentValue: Number(g.currentValue),
      }));
    }),

  /** Create a goal (admin only) */
  create: adminProcedure
    .input(
      z.object({
        userId: z.number().positive(),
        title: z.string().min(1).max(512),
        metricType: z.enum(["deliverables_on_time", "utilization", "response_time", "custom"]),
        targetValue: z.number().positive(),
        unit: z.string().max(30).default(""),
        quarter: z.string().default(getCurrentQuarter()),
      })
    )
    .mutation(async ({ input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [result] = await dbConn.insert(goals).values({
        userId: input.userId,
        title: input.title,
        metricType: input.metricType,
        targetValue: String(input.targetValue),
        unit: input.unit,
        quarter: input.quarter,
        currentValue: "0",
        status: "on_track",
      });
      return { id: (result as any).insertId };
    }),

  /** Delete a goal (admin only) */
  delete: adminProcedure
    .input(z.object({ id: z.number().positive() }))
    .mutation(async ({ input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await dbConn.delete(goals).where(eq(goals.id, input.id));
      return { success: true };
    }),

  /** Recalculate all goals for current quarter (admin only) */
  recalculate: adminProcedure.mutation(async () => {
    const dbConn = await db.getDb();
    if (!dbConn) return { updated: 0 };

    const quarter = getCurrentQuarter();
    const { start, end } = getQuarterDateRange(quarter);

    const allGoals = await dbConn
      .select()
      .from(goals)
      .where(eq(goals.quarter, quarter));

    const allDeliverables = await dbConn.select().from(projectDeliverables);
    const allBlocks = await dbConn.select().from(scheduleBlocks);

    let updated = 0;
    for (const goal of allGoals) {
      let currentValue = 0;
      let status = "on_track";

      if (goal.metricType === "deliverables_on_time") {
        // Count deliverables completed on time for this user in the quarter
        const userDeliverables = allDeliverables.filter(
          (d: any) =>
            d.assignedUserId === goal.userId &&
            d.status === "Completed" &&
            d.updatedAt >= new Date(start) &&
            d.updatedAt <= new Date(end + "T23:59:59")
        );
        // On time = completed before or on deadline
        currentValue = userDeliverables.filter((d: any) => {
          if (!d.deadline) return true;
          const deadlineDate = new Date(d.deadline + "T23:59:59");
          return d.updatedAt <= deadlineDate;
        }).length;
      } else if (goal.metricType === "utilization") {
        // Calculate utilization % for this user in the quarter
        const userBlocks = allBlocks.filter(
          (b: any) =>
            b.userId === goal.userId &&
            b.date >= start &&
            b.date <= end &&
            (b.blockType === "project" || b.blockType === "meeting")
        );
        const totalMinutes = userBlocks.reduce((sum: number, b: any) => {
          const [sh, sm] = b.startTime.split(":").map(Number);
          const [eh, em] = b.endTime.split(":").map(Number);
          return sum + (eh * 60 + em) - (sh * 60 + sm);
        }, 0);
        // Available hours: working days in quarter * 8
        const startDate = new Date(start);
        const endDate = new Date(end);
        let workDays = 0;
        const d = new Date(startDate);
        while (d <= endDate) {
          const day = d.getDay();
          if (day !== 0 && day !== 6) workDays++;
          d.setDate(d.getDate() + 1);
        }
        const availableMinutes = workDays * 8 * 60;
        currentValue = availableMinutes > 0 ? Math.round((totalMinutes / availableMinutes) * 100) : 0;
      } else if (goal.metricType === "response_time") {
        // Average response time in hours (lower is better)
        // For this metric, currentValue is the actual average
        currentValue = 0; // Will be computed when we have activity log data
      }

      // Determine status
      const targetValue = Number(goal.targetValue);
      const progress = targetValue > 0 ? currentValue / targetValue : 0;
      if (progress >= 0.9) status = "on_track";
      else if (progress >= 0.6) status = "at_risk";
      else status = "off_track";

      // For response_time, lower is better
      if (goal.metricType === "response_time" && currentValue > 0) {
        if (currentValue <= targetValue) status = "on_track";
        else if (currentValue <= targetValue * 1.5) status = "at_risk";
        else status = "off_track";
      }

      await dbConn
        .update(goals)
        .set({ currentValue: String(currentValue), status })
        .where(eq(goals.id, goal.id));
      updated++;
    }

    return { updated };
  }),
});
