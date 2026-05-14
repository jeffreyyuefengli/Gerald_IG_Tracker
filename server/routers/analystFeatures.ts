import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { eq, and, gte, lte, like, or, desc, asc } from "drizzle-orm";
import { protectedProcedure, adminProcedure, router } from "../_core/trpc";
import { invokeLLM } from "../_core/llm";
import * as db from "../db";
import {
  projectDeliverables, scheduleBlocks, projects, projectAssignees,
  deliverableComments, deliverableAttachments, deliverableScratchpads,
  savedViews, weeklyReflections, deliverableSubtasks, dailySummaries,
  users, projectNotes,
} from "../../drizzle/schema";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const analystFeaturesRouter = router({
  // ─── TODAY PAGE ────────────────────────────────────────────────────────────
  today: protectedProcedure.query(async ({ ctx }) => {
    const dbConn = await db.getDb();
    if (!dbConn) return { dueToday: [], dueThisWeek: [], meetings: [], focusSuggestion: null };

    const today = new Date();
    const todayStr = today.toISOString().split("T")[0];
    // Get Monday and Friday of this week
    const dow = today.getDay();
    const monday = new Date(today);
    monday.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1));
    const friday = new Date(monday);
    friday.setDate(monday.getDate() + 4);
    const mondayStr = monday.toISOString().split("T")[0];
    const fridayStr = friday.toISOString().split("T")[0];

    // All deliverables assigned to this user
    const myDeliverables = await dbConn.select().from(projectDeliverables)
      .where(eq(projectDeliverables.assignedUserId, ctx.user.id));

    const allProjects = await db.getAllProjects();
    const projMap = new Map(allProjects.map(p => [p.id, p.name]));

    const enriched = myDeliverables.map(d => ({
      ...d,
      projectName: projMap.get(d.projectId) ?? "Unknown",
    }));

    const dueToday = enriched.filter(d => d.deadline === todayStr && d.status !== "Completed");
    const dueThisWeek = enriched.filter(d =>
      d.deadline && d.deadline >= mondayStr && d.deadline <= fridayStr && d.status !== "Completed"
    );

    // Today's meetings
    const todayBlocks = await dbConn.select().from(scheduleBlocks)
      .where(and(
        eq(scheduleBlocks.userId, ctx.user.id),
        eq(scheduleBlocks.date, todayStr),
        eq(scheduleBlocks.blockType, "meeting"),
      ));

    const meetings = todayBlocks.map(b => ({
      id: b.id,
      startTime: b.startTime,
      endTime: b.endTime,
      note: b.note ?? "Meeting",
    }));

    // AI focus suggestion — pick top priority incomplete task
    const incomplete = enriched.filter(d => d.status !== "Completed");
    let focusSuggestion: { deliverableId: number; name: string; reason: string } | null = null;
    if (incomplete.length > 0) {
      // Sort by priority then deadline proximity
      const PRIO: Record<string, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };
      incomplete.sort((a, b) => {
        const pa = PRIO[a.priority] ?? 2;
        const pb = PRIO[b.priority] ?? 2;
        if (pa !== pb) return pa - pb;
        // Earlier deadline first
        if (a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline);
        if (a.deadline) return -1;
        return 1;
      });
      const top = incomplete[0];
      const isOverdue = top.deadline && top.deadline < todayStr;
      focusSuggestion = {
        deliverableId: top.id,
        name: top.name,
        reason: isOverdue
          ? `Overdue (was due ${top.deadline}) — ${top.priority} priority`
          : top.deadline === todayStr
            ? `Due today — ${top.priority} priority`
            : `${top.priority} priority, due ${top.deadline ?? "no deadline"}`,
      };
    }

    return { dueToday, dueThisWeek, meetings, focusSuggestion };
  }),

  // ─── DONE FOR TODAY ────────────────────────────────────────────────────────
  doneForToday: protectedProcedure.mutation(async ({ ctx }) => {
    const dbConn = await db.getDb();
    if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

    const todayStr = new Date().toISOString().split("T")[0];

    // Get today's schedule blocks
    const blocks = await dbConn.select().from(scheduleBlocks)
      .where(and(
        eq(scheduleBlocks.userId, ctx.user.id),
        eq(scheduleBlocks.date, todayStr),
      ));

    // Get deliverable names for project blocks
    const delivIds = blocks.filter(b => b.deliverableId).map(b => b.deliverableId!);
    const deliverableRows = delivIds.length > 0
      ? await dbConn.select().from(projectDeliverables).where(
          or(...delivIds.map(id => eq(projectDeliverables.id, id)))
        )
      : [];
    const delivMap = new Map(deliverableRows.map(d => [d.id, d.name]));

    // Build summary text
    let totalMinutes = 0;
    const items: string[] = [];
    for (const b of blocks) {
      const [sh, sm] = b.startTime.split(":").map(Number);
      const [eh, em] = b.endTime.split(":").map(Number);
      const mins = (eh * 60 + em) - (sh * 60 + sm);
      totalMinutes += mins;
      const hours = (mins / 60).toFixed(1);
      if (b.blockType === "project" && b.deliverableId) {
        items.push(`• ${delivMap.get(b.deliverableId) ?? "Task"}: ${hours}h`);
      } else if (b.blockType === "meeting") {
        items.push(`• Meeting (${b.note ?? ""}): ${hours}h`);
      } else if (b.blockType === "routine") {
        items.push(`• Routine: ${hours}h`);
      } else {
        items.push(`• ${b.activityType ?? "Other"}: ${hours}h`);
      }
    }

    const summary = items.length > 0
      ? `Total: ${(totalMinutes / 60).toFixed(1)}h\n${items.join("\n")}`
      : "No schedule blocks logged today.";

    // Save to daily_summaries
    await dbConn.insert(dailySummaries).values({
      userId: ctx.user.id,
      date: todayStr,
      summary,
    });

    return { summary, date: todayStr };
  }),

  // ─── AI TASK BREAKDOWN ─────────────────────────────────────────────────────
  aiBreakdown: protectedProcedure
    .input(z.object({ deliverableId: z.number().positive() }))
    .mutation(async ({ input, ctx }) => {
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [deliv] = await dbConn.select().from(projectDeliverables)
        .where(eq(projectDeliverables.id, input.deliverableId)).limit(1);
      if (!deliv) throw new TRPCError({ code: "NOT_FOUND" });
      if (ctx.user.role !== "admin" && deliv.assignedUserId !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      const allProjects = await db.getAllProjects();
      const proj = allProjects.find(p => p.id === deliv.projectId);

      const response = await invokeLLM({
        messages: [
          { role: "system", content: "You are a project management assistant. Break down the given deliverable into 3-7 actionable sub-steps with time estimates in hours. Return JSON array: [{\"name\":\"...\",\"estimatedHours\":N}]. Only return the JSON array, no other text." },
          { role: "user", content: `Deliverable: "${deliv.name}"\nProject: "${proj?.name ?? "Unknown"}"\nCategory: ${proj?.category ?? "N/A"}\nCommodity: ${proj?.commodity ?? "N/A"}\nNotes: ${deliv.notes ?? "None"}\n\nBreak this into sub-steps with time estimates.` },
        ],
      });

      const rawContent = response.choices?.[0]?.message?.content;
      const content = typeof rawContent === "string" ? rawContent : "[]";
      let subtasks: { name: string; estimatedHours: number }[] = [];
      try {
        subtasks = JSON.parse(content);
      } catch {
        // Try to extract JSON from markdown code block
        const match = content.match(/\[[\s\S]*\]/);
        if (match) subtasks = JSON.parse(match[0]);
      }

      // Save to DB
      for (let i = 0; i < subtasks.length; i++) {
        await dbConn.insert(deliverableSubtasks).values({
          deliverableId: input.deliverableId,
          name: subtasks[i].name,
          estimatedHours: String(subtasks[i].estimatedHours),
          sortOrder: i,
        });
      }

      return subtasks;
    }),

  // Get existing subtasks for a deliverable
  getSubtasks: protectedProcedure
    .input(z.object({ deliverableId: z.number().positive() }))
    .query(async ({ input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) return [];
      return dbConn.select().from(deliverableSubtasks)
        .where(eq(deliverableSubtasks.deliverableId, input.deliverableId))
        .orderBy(asc(deliverableSubtasks.sortOrder));
    }),

  // Toggle subtask completion
  toggleSubtask: protectedProcedure
    .input(z.object({ id: z.number().positive(), isCompleted: z.boolean() }))
    .mutation(async ({ input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await dbConn.update(deliverableSubtasks)
        .set({ isCompleted: input.isCompleted })
        .where(eq(deliverableSubtasks.id, input.id));
      return { success: true };
    }),

  // ─── CROSS-PROJECT SEARCH ──────────────────────────────────────────────────
  search: protectedProcedure
    .input(z.object({ query: z.string().min(1).max(200) }))
    .query(async ({ input, ctx }) => {
      const dbConn = await db.getDb();
      if (!dbConn) return { deliverables: [], comments: [], notes: [] };

      const q = `%${input.query}%`;

      // Search deliverables
      const delivResults = await dbConn.select().from(projectDeliverables)
        .where(or(
          like(projectDeliverables.name, q),
          like(projectDeliverables.notes, q),
        ))
        .limit(20);

      // Filter by access: admin sees all, analyst sees only assigned or project-member
      const allProjects = await db.getAllProjects();
      const projMap = new Map(allProjects.map(p => [p.id, p.name]));

      let filteredDelivs = delivResults;
      if (ctx.user.role !== "admin") {
        const myAssignments = await dbConn.select().from(projectAssignees)
          .where(eq(projectAssignees.userId, ctx.user.id));
        const myProjectIds = new Set(myAssignments.map(a => a.projectId));
        filteredDelivs = delivResults.filter(d =>
          d.assignedUserId === ctx.user.id || myProjectIds.has(d.projectId)
        );
      }

      // Search comments
      const commentResults = await dbConn.select().from(deliverableComments)
        .where(like(deliverableComments.text, q))
        .limit(10);

      // Search project notes
      const noteResults = await dbConn.select().from(projectNotes)
        .where(like(projectNotes.text, q))
        .limit(10);

      return {
        deliverables: filteredDelivs.map(d => ({
          id: d.id,
          name: d.name,
          status: d.status,
          projectName: projMap.get(d.projectId) ?? "Unknown",
          projectId: d.projectId,
          deadline: d.deadline,
        })),
        comments: commentResults.map(c => ({
          id: c.id,
          deliverableId: c.deliverableId,
          text: c.text.length > 100 ? c.text.slice(0, 100) + "…" : c.text,
        })),
        notes: noteResults.map(n => ({
          id: n.id,
          projectId: n.projectId,
          text: n.text.length > 100 ? n.text.slice(0, 100) + "…" : n.text,
        })),
      };
    }),

  // ─── WEEKLY REFLECTION ─────────────────────────────────────────────────────
  submitReflection: protectedProcedure
    .input(z.object({
      weekEndDate: z.string().regex(dateRegex),
      wentWell: z.string().max(2000).optional(),
      blocked: z.string().max(2000).optional(),
      needFromManager: z.string().max(2000).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      // Upsert — check if one exists for this week
      const existing = await dbConn.select().from(weeklyReflections)
        .where(and(
          eq(weeklyReflections.userId, ctx.user.id),
          eq(weeklyReflections.weekEndDate, input.weekEndDate),
        )).limit(1);

      if (existing.length > 0) {
        await dbConn.update(weeklyReflections)
          .set({
            wentWell: input.wentWell ?? null,
            blocked: input.blocked ?? null,
            needFromManager: input.needFromManager ?? null,
          })
          .where(eq(weeklyReflections.id, existing[0].id));
        return { id: existing[0].id };
      }

      const [result] = await dbConn.insert(weeklyReflections).values({
        userId: ctx.user.id,
        weekEndDate: input.weekEndDate,
        wentWell: input.wentWell ?? null,
        blocked: input.blocked ?? null,
        needFromManager: input.needFromManager ?? null,
      });
      return { id: result.insertId };
    }),

  getReflection: protectedProcedure
    .input(z.object({
      weekEndDate: z.string().regex(dateRegex),
      userId: z.number().positive().optional(),
    }))
    .query(async ({ input, ctx }) => {
      const dbConn = await db.getDb();
      if (!dbConn) return null;

      let targetUserId = ctx.user.id;
      if (input.userId && input.userId !== ctx.user.id) {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        targetUserId = input.userId;
      }

      const [row] = await dbConn.select().from(weeklyReflections)
        .where(and(
          eq(weeklyReflections.userId, targetUserId),
          eq(weeklyReflections.weekEndDate, input.weekEndDate),
        )).limit(1);
      return row ?? null;
    }),

  // Manager: list all reflections for a given week
  listReflections: adminProcedure
    .input(z.object({ weekEndDate: z.string().regex(dateRegex) }))
    .query(async ({ input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) return [];
      const rows = await dbConn.select().from(weeklyReflections)
        .where(eq(weeklyReflections.weekEndDate, input.weekEndDate));
      const allUsers = await db.getAllUsers();
      const userMap = new Map(allUsers.map(u => [u.id, u.name ?? u.email ?? "Unknown"]));
      return rows.map(r => ({ ...r, userName: userMap.get(r.userId) ?? "Unknown" }));
    }),

  // Manager: list ALL reflections across all weeks (for the full manager view)
  listAllReflections: adminProcedure
    .query(async () => {
      const dbConn = await db.getDb();
      if (!dbConn) return [];
      const rows = await dbConn.select().from(weeklyReflections)
        .orderBy(weeklyReflections.weekEndDate);
      const allUsers = await db.getAllUsers();
      const userMap = new Map(allUsers.map(u => [u.id, u.name ?? u.email ?? "Unknown"]));
      return rows.map(r => ({ ...r, userName: userMap.get(r.userId) ?? "Unknown" }));
    }),

  // ─── SCRATCHPAD ────────────────────────────────────────────────────────────
  getScratchpad: protectedProcedure
    .input(z.object({ deliverableId: z.number().positive() }))
    .query(async ({ input, ctx }) => {
      const dbConn = await db.getDb();
      if (!dbConn) return null;
      const [row] = await dbConn.select().from(deliverableScratchpads)
        .where(and(
          eq(deliverableScratchpads.deliverableId, input.deliverableId),
          eq(deliverableScratchpads.userId, ctx.user.id),
        )).limit(1);
      return row ?? null;
    }),

  saveScratchpad: protectedProcedure
    .input(z.object({
      deliverableId: z.number().positive(),
      content: z.string().max(50000),
    }))
    .mutation(async ({ input, ctx }) => {
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const existing = await dbConn.select().from(deliverableScratchpads)
        .where(and(
          eq(deliverableScratchpads.deliverableId, input.deliverableId),
          eq(deliverableScratchpads.userId, ctx.user.id),
        )).limit(1);

      if (existing.length > 0) {
        await dbConn.update(deliverableScratchpads)
          .set({ content: input.content })
          .where(eq(deliverableScratchpads.id, existing[0].id));
      } else {
        await dbConn.insert(deliverableScratchpads).values({
          deliverableId: input.deliverableId,
          userId: ctx.user.id,
          content: input.content,
        });
      }
      return { success: true };
    }),

  // ─── SAVED VIEWS ───────────────────────────────────────────────────────────
  listSavedViews: protectedProcedure.query(async ({ ctx }) => {
    const dbConn = await db.getDb();
    if (!dbConn) return [];
    return dbConn.select().from(savedViews)
      .where(eq(savedViews.userId, ctx.user.id))
      .orderBy(desc(savedViews.createdAt));
  }),

  createSavedView: protectedProcedure
    .input(z.object({
      name: z.string().min(1).max(200),
      filterConfig: z.string().max(2000),
    }))
    .mutation(async ({ input, ctx }) => {
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [result] = await dbConn.insert(savedViews).values({
        userId: ctx.user.id,
        name: input.name,
        filterConfig: input.filterConfig,
      });
      return { id: result.insertId };
    }),

  deleteSavedView: protectedProcedure
    .input(z.object({ id: z.number().positive() }))
    .mutation(async ({ input, ctx }) => {
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await dbConn.delete(savedViews).where(
        and(eq(savedViews.id, input.id), eq(savedViews.userId, ctx.user.id))
      );
      return { success: true };
    }),

  // ─── DAILY SUMMARIES (history) ─────────────────────────────────────────────
  listSummaries: protectedProcedure
    .input(z.object({ userId: z.number().positive().optional() }))
    .query(async ({ input, ctx }) => {
      const dbConn = await db.getDb();
      if (!dbConn) return [];
      let targetUserId = ctx.user.id;
      if (input.userId && input.userId !== ctx.user.id) {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        targetUserId = input.userId;
      }
      return dbConn.select().from(dailySummaries)
        .where(eq(dailySummaries.userId, targetUserId))
        .orderBy(desc(dailySummaries.date))
        .limit(30);
    }),
});
