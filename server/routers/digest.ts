import { z } from "zod";
import { eq, desc, and, gte, lte, lt } from "drizzle-orm";
import { protectedProcedure, adminProcedure, router } from "../_core/trpc";
import { weeklyDigests, projectDeliverables, users, scheduleBlocks, notifications } from "../../drizzle/schema";
import * as db from "../db";
import { TRPCError } from "@trpc/server";
import { invokeLLM } from "../_core/llm";

export const digestRouter = router({
  /** List weekly digests (admin only) */
  list: adminProcedure.query(async () => {
    const dbConn = await db.getDb();
    if (!dbConn) return [];
    return await dbConn
      .select()
      .from(weeklyDigests)
      .orderBy(desc(weeklyDigests.createdAt))
      .limit(20);
  }),

  /** Get a specific digest */
  get: adminProcedure
    .input(z.object({ id: z.number().positive() }))
    .query(async ({ input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) return null;
      const [digest] = await dbConn
        .select()
        .from(weeklyDigests)
        .where(eq(weeklyDigests.id, input.id));
      return digest ?? null;
    }),

  /** Generate a weekly digest (admin only) */
  generate: adminProcedure.mutation(async () => {
    const dbConn = await db.getDb();
    if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

    const now = new Date();
    const weekEnd = new Date(now);
    weekEnd.setDate(weekEnd.getDate() - weekEnd.getDay()); // Last Sunday
    const weekStart = new Date(weekEnd);
    weekStart.setDate(weekStart.getDate() - 6); // Monday before

    const weekStartStr = weekStart.toISOString().split("T")[0];
    const weekEndStr = weekEnd.toISOString().split("T")[0];

    // This week's dates
    const thisWeekStart = new Date(weekEnd);
    thisWeekStart.setDate(thisWeekStart.getDate() + 1); // This Monday
    const thisWeekEnd = new Date(thisWeekStart);
    thisWeekEnd.setDate(thisWeekEnd.getDate() + 4); // This Friday
    const thisWeekEndStr = thisWeekEnd.toISOString().split("T")[0];
    const thisWeekStartStr = thisWeekStart.toISOString().split("T")[0];

    const allDeliverables = await dbConn.select().from(projectDeliverables);
    const allUsers = await dbConn.select().from(users);
    const allBlocks = await dbConn.select().from(scheduleBlocks);

    const analysts = allUsers.filter((u: any) => u.role === "user");
    const userMap = new Map(allUsers.map((u: any) => [u.id, u.name ?? u.email ?? "Unknown"]));

    // Completed last week
    const completedLastWeek = allDeliverables.filter(
      (d: any) =>
        d.status === "Completed" &&
        d.updatedAt >= new Date(weekStartStr) &&
        d.updatedAt <= new Date(weekEndStr + "T23:59:59")
    );

    // Due this week
    const dueThisWeek = allDeliverables.filter(
      (d: any) =>
        d.deadline &&
        d.deadline >= thisWeekStartStr &&
        d.deadline <= thisWeekEndStr &&
        d.status !== "Completed"
    );

    // Overdue
    const today = now.toISOString().split("T")[0];
    const overdue = allDeliverables.filter(
      (d: any) => d.deadline && d.deadline < today && d.status !== "Completed"
    );

    // Utilization per analyst (last week)
    const utilizationData = analysts.map((user: any) => {
      const userBlocks = allBlocks.filter(
        (b: any) =>
          b.userId === user.id &&
          b.date >= weekStartStr &&
          b.date <= weekEndStr &&
          (b.blockType === "project" || b.blockType === "meeting")
      );
      const totalMinutes = userBlocks.reduce((sum: number, b: any) => {
        const [sh, sm] = b.startTime.split(":").map(Number);
        const [eh, em] = b.endTime.split(":").map(Number);
        return sum + (eh * 60 + em) - (sh * 60 + sm);
      }, 0);
      const utilization = Math.round((totalMinutes / (5 * 8 * 60)) * 100);
      return { name: user.name ?? user.email, utilization };
    });

    // Build HTML content
    let html = `<h2>Weekly Digest: ${weekStartStr} to ${weekEndStr}</h2>`;
    html += `<h3>Completed Last Week (${completedLastWeek.length})</h3><ul>`;
    for (const d of completedLastWeek) {
      html += `<li><strong>${d.name}</strong> — ${userMap.get(d.assignedUserId ?? 0) ?? "Unassigned"}</li>`;
    }
    html += `</ul>`;

    html += `<h3>Due This Week (${dueThisWeek.length})</h3><ul>`;
    for (const d of dueThisWeek) {
      html += `<li><strong>${d.name}</strong> — ${userMap.get(d.assignedUserId ?? 0) ?? "Unassigned"} (due ${d.deadline})</li>`;
    }
    html += `</ul>`;

    html += `<h3>Overdue (${overdue.length})</h3><ul>`;
    for (const d of overdue) {
      html += `<li><strong>${d.name}</strong> — ${userMap.get(d.assignedUserId ?? 0) ?? "Unassigned"} (was due ${d.deadline})</li>`;
    }
    html += `</ul>`;

    html += `<h3>Utilization (Last Week)</h3><ul>`;
    for (const u of utilizationData) {
      html += `<li>${u.name}: ${u.utilization}%</li>`;
    }
    html += `</ul>`;

    // AI commentary
    let aiCommentary = "";
    try {
      const summaryText = `Completed: ${completedLastWeek.length}. Due this week: ${dueThisWeek.length}. Overdue: ${overdue.length}. Utilization: ${utilizationData.map((u) => `${u.name} ${u.utilization}%`).join(", ")}`;
      const response = await invokeLLM({
        messages: [
          { role: "system", content: "You are a brief, insightful business analyst. Provide 2-3 sentences of commentary on this weekly team performance data. Be specific and actionable." },
          { role: "user", content: summaryText },
        ],
      });
      aiCommentary = (response?.choices?.[0]?.message?.content as string) ?? "";
    } catch (e) {
      aiCommentary = "AI commentary unavailable this week.";
    }

    // Save digest
    const [result] = await dbConn.insert(weeklyDigests).values({
      weekStartDate: weekStartStr,
      weekEndDate: weekEndStr,
      htmlContent: html,
      aiCommentary,
    });

    return { id: (result as any).insertId, weekStartDate: weekStartStr, weekEndDate: weekEndStr };
  }),

  /** Check deadlines and send reminder notifications */
  checkDeadlines: adminProcedure.mutation(async () => {
    const dbConn = await db.getDb();
    if (!dbConn) return { sent: 0 };

    const now = new Date();
    const today = now.toISOString().split("T")[0];
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().split("T")[0];
    const dayAfter = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString().split("T")[0];

    const allDeliverables = await dbConn.select().from(projectDeliverables);
    const allUsers = await dbConn.select().from(users);
    const manager = allUsers.find((u: any) => u.role === "admin");

    let sent = 0;

    for (const d of allDeliverables) {
      if (d.status === "Completed" || !d.deadline || !d.assignedUserId) continue;

      // 24-hour reminder (due tomorrow)
      if (d.deadline === tomorrow) {
        await dbConn.insert(notifications).values({
          userId: d.assignedUserId,
          type: "deadline_reminder",
          title: "Deadline Tomorrow",
          message: `"${d.name}" is due tomorrow (${d.deadline}).`,
          deliverableId: d.id,
          isRead: 0,
        });
        sent++;
      }

      // 48-hour reminder (due day after tomorrow)
      if (d.deadline === dayAfter) {
        await dbConn.insert(notifications).values({
          userId: d.assignedUserId,
          type: "deadline_reminder",
          title: "Deadline in 2 Days",
          message: `"${d.name}" is due in 2 days (${d.deadline}).`,
          deliverableId: d.id,
          isRead: 0,
        });
        sent++;
      }

      // Overdue escalation to manager
      if (d.deadline < today && manager) {
        // Only send once per day — check if already notified today
        const existingNotifs = await dbConn
          .select()
          .from(notifications)
          .where(
            and(
              eq(notifications.userId, manager.id),
              eq(notifications.deliverableId, d.id),
              eq(notifications.type, "overdue_escalation"),
              gte(notifications.createdAt, new Date(today))
            )
          );
        if (existingNotifs.length === 0) {
          const assigneeName = allUsers.find((u: any) => u.id === d.assignedUserId)?.name ?? "Unknown";
          await dbConn.insert(notifications).values({
            userId: manager.id,
            type: "overdue_escalation",
            title: "Overdue Deliverable",
            message: `"${d.name}" (assigned to ${assigneeName}) is overdue since ${d.deadline}.`,
            deliverableId: d.id,
            isRead: 0,
          });
          sent++;
        }
      }
    }

    return { sent };
  }),
});
