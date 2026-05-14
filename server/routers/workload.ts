import { z } from "zod";
import { eq, and, gte, lte } from "drizzle-orm";
import { protectedProcedure, adminProcedure, router } from "../_core/trpc";
import { scheduleBlocks, users } from "../../drizzle/schema";
import * as db from "../db";

export const workloadRouter = router({
  /** Get heatmap data for a date range */
  heatmap: protectedProcedure
    .input(
      z.object({
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        userId: z.number().positive().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) return [];

      const allUsers = await dbConn.select().from(users);
      const analysts = ctx.user.role === "admin"
        ? allUsers.filter((u: any) => u.role === "user")
        : allUsers.filter((u: any) => u.id === ctx.user.id);

      if (input.userId && ctx.user.role === "admin") {
        const filtered = analysts.filter((u: any) => u.id === input.userId);
        if (filtered.length === 0) return [];
      }

      const targetUsers = input.userId && ctx.user.role === "admin"
        ? analysts.filter((u: any) => u.id === input.userId)
        : analysts;

      const allBlocks = await dbConn
        .select()
        .from(scheduleBlocks)
        .where(
          and(
            gte(scheduleBlocks.date, input.startDate),
            lte(scheduleBlocks.date, input.endDate)
          )
        );

      // Build heatmap: for each user, for each date, calculate utilization
      return targetUsers.map((user: any) => {
        const userBlocks = allBlocks.filter((b: any) => b.userId === user.id);

        // Group by date
        const dateMap = new Map<string, number>();
        for (const block of userBlocks) {
          const [sh, sm] = block.startTime.split(":").map(Number);
          const [eh, em] = block.endTime.split(":").map(Number);
          const minutes = (eh * 60 + em) - (sh * 60 + sm);
          dateMap.set(block.date, (dateMap.get(block.date) ?? 0) + minutes);
        }

        // Generate all dates in range
        const days: { date: string; minutes: number; utilization: number; level: string }[] = [];
        const start = new Date(input.startDate);
        const end = new Date(input.endDate);
        const d = new Date(start);
        while (d <= end) {
          const dateStr = d.toISOString().split("T")[0];
          const dayOfWeek = d.getDay();
          // Skip weekends
          if (dayOfWeek !== 0 && dayOfWeek !== 6) {
            const minutes = dateMap.get(dateStr) ?? 0;
            const utilization = Math.round((minutes / (8 * 60)) * 100);
            let level = "available"; // <60%
            if (utilization >= 85) level = "overloaded";
            else if (utilization >= 60) level = "busy";
            days.push({ date: dateStr, minutes, utilization, level });
          }
          d.setDate(d.getDate() + 1);
        }

        return {
          userId: user.id,
          userName: user.name ?? user.email ?? "Unknown",
          days,
        };
      });
    }),
});
