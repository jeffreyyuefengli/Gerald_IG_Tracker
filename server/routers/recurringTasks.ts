import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import {
  recurringTasks,
  recurringTaskExceptions,
  type RecurringTask,
} from "../../drizzle/schema";
import { eq, and, inArray } from "drizzle-orm";

// ─── Zod schemas ─────────────────────────────────────────────────────────────

const FREQUENCIES = ["daily", "weekly", "biweekly", "monthly", "custom"] as const;
const NON_PROJECT_TYPES = [
  "compliance_training",
  "skill_development",
  "hr_admin",
  "internal_meetings",
  "pto_sick",
  "other",
] as const;

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const recurringTaskInput = z.object({
  name: z.string().min(1).max(200),
  blockType: z.enum(["project", "routine", "other"]).default("routine"),
  deliverableId: z.number().positive().optional().nullable(),
  activityType: z.enum(NON_PROJECT_TYPES).optional().nullable(),
  activityNote: z.string().max(500).optional().nullable(),
  startTime: z.string().regex(timeRegex),
  endTime: z.string().regex(timeRegex),
  frequency: z.enum(FREQUENCIES),
  /** Array of day numbers (0=Sun … 6=Sat) for custom frequency */
  customDays: z.array(z.number().min(0).max(6)).optional(),
  startDate: z.string().regex(dateRegex),
  endDate: z.string().regex(dateRegex).optional().nullable(),
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Returns YYYY-MM-DD dates in [startDate, endDate] on which a recurring task fires */
function expandDates(task: RecurringTask, rangeStart: string, rangeEnd: string): string[] {
  const results: string[] = [];

  const rStart = new Date(task.startDate + "T00:00:00");
  const rEnd = task.endDate ? new Date(task.endDate + "T00:00:00") : null;
  const wStart = new Date(rangeStart + "T00:00:00");
  const wEnd = new Date(rangeEnd + "T00:00:00");

  // Effective window
  const from = rStart > wStart ? rStart : wStart;
  const to = rEnd && rEnd < wEnd ? rEnd : wEnd;

  if (from > to) return [];

  const customDays: number[] = task.customDays ? JSON.parse(task.customDays) : [];

  const cur = new Date(from);
  while (cur <= to) {
    const dow = cur.getDay(); // 0=Sun
    const dateStr = cur.toISOString().slice(0, 10);
    let fires = false;

    switch (task.frequency) {
      case "daily":
        // Only workdays (Mon-Fri)
        fires = dow >= 1 && dow <= 5;
        break;
      case "weekly": {
        const anchor = new Date(task.startDate + "T00:00:00");
        fires = dow === anchor.getDay();
        break;
      }
      case "biweekly": {
        const anchor = new Date(task.startDate + "T00:00:00");
        if (dow === anchor.getDay()) {
          const diffMs = cur.getTime() - anchor.getTime();
          const diffWeeks = Math.round(diffMs / (7 * 86400000));
          fires = diffWeeks % 2 === 0;
        }
        break;
      }
      case "monthly": {
        const anchor = new Date(task.startDate + "T00:00:00");
        fires = cur.getDate() === anchor.getDate();
        break;
      }
      case "custom":
        fires = customDays.includes(dow);
        break;
    }

    if (fires) results.push(dateStr);
    cur.setDate(cur.getDate() + 1);
  }

  return results;
}

// ─── Router ───────────────────────────────────────────────────────────────────

export const recurringTasksRouter = router({
  /** List all recurring tasks for the current user */
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) return [];
    const tasks = await db
      .select()
      .from(recurringTasks)
      .where(eq(recurringTasks.userId, ctx.user.id));
    return tasks;
  }),

  /** Create a new recurring task */
  create: protectedProcedure
    .input(recurringTaskInput)
    .mutation(async ({ input, ctx }) => {
      if (input.endTime <= input.startTime) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "End time must be after start time" });
      }
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [result] = await db.insert(recurringTasks).values({
        userId: ctx.user.id,
        name: input.name,
        blockType: input.blockType,
        deliverableId: input.deliverableId ?? null,
        activityType: input.activityType ?? null,
        activityNote: input.activityNote ?? null,
        startTime: input.startTime,
        endTime: input.endTime,
        frequency: input.frequency,
        customDays: input.customDays ? JSON.stringify(input.customDays) : null,
        startDate: input.startDate,
        endDate: input.endDate ?? null,
        isPaused: false,
      });
      return { id: result.insertId };
    }),

  /** Update a recurring task rule */
  update: protectedProcedure
    .input(recurringTaskInput.partial().extend({ id: z.number().positive() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [task] = await db
        .select()
        .from(recurringTasks)
        .where(eq(recurringTasks.id, input.id))
        .limit(1);
      if (!task) throw new TRPCError({ code: "NOT_FOUND" });
      if (task.userId !== ctx.user.id && ctx.user.role !== "admin") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      const updateData: any = { ...input };
      delete updateData.id;
      if (input.customDays !== undefined) {
        updateData.customDays = input.customDays ? JSON.stringify(input.customDays) : null;
      }
      await db.update(recurringTasks).set(updateData).where(eq(recurringTasks.id, input.id));
      return { success: true };
    }),

  /** Pause or unpause a recurring task */
  setPaused: protectedProcedure
    .input(z.object({ id: z.number().positive(), isPaused: z.boolean() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [task] = await db
        .select()
        .from(recurringTasks)
        .where(eq(recurringTasks.id, input.id))
        .limit(1);
      if (!task) throw new TRPCError({ code: "NOT_FOUND" });
      if (task.userId !== ctx.user.id && ctx.user.role !== "admin") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      await db
        .update(recurringTasks)
        .set({ isPaused: input.isPaused })
        .where(eq(recurringTasks.id, input.id));
      return { success: true };
    }),

  /** Delete a recurring task and all its exceptions */
  delete: protectedProcedure
    .input(z.object({ id: z.number().positive() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [task] = await db
        .select()
        .from(recurringTasks)
        .where(eq(recurringTasks.id, input.id))
        .limit(1);
      if (!task) throw new TRPCError({ code: "NOT_FOUND" });
      if (task.userId !== ctx.user.id && ctx.user.role !== "admin") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      await db
        .delete(recurringTaskExceptions)
        .where(eq(recurringTaskExceptions.recurringTaskId, input.id));
      await db.delete(recurringTasks).where(eq(recurringTasks.id, input.id));
      return { success: true };
    }),

  /** Add a skip or override exception for a single occurrence */
  addException: protectedProcedure
    .input(
      z.object({
        recurringTaskId: z.number().positive(),
        exceptionDate: z.string().regex(dateRegex),
        type: z.enum(["skip", "override"]),
        overrideStartTime: z.string().regex(timeRegex).optional(),
        overrideEndTime: z.string().regex(timeRegex).optional(),
        overrideNote: z.string().max(500).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [task] = await db
        .select()
        .from(recurringTasks)
        .where(eq(recurringTasks.id, input.recurringTaskId))
        .limit(1);
      if (!task) throw new TRPCError({ code: "NOT_FOUND" });
      if (task.userId !== ctx.user.id && ctx.user.role !== "admin") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      // Remove existing exception for same date if any
      await db
        .delete(recurringTaskExceptions)
        .where(
          and(
            eq(recurringTaskExceptions.recurringTaskId, input.recurringTaskId),
            eq(recurringTaskExceptions.exceptionDate, input.exceptionDate)
          )
        );
      await db.insert(recurringTaskExceptions).values({
        recurringTaskId: input.recurringTaskId,
        exceptionDate: input.exceptionDate,
        type: input.type,
        overrideStartTime: input.overrideStartTime ?? null,
        overrideEndTime: input.overrideEndTime ?? null,
        overrideNote: input.overrideNote ?? null,
      });
      return { success: true };
    }),

  /**
   * Expand recurring tasks into concrete virtual blocks for a date range.
   * Returns an array of block-like objects (no DB row, id is negative).
   */
  expand: protectedProcedure
    .input(
      z.object({
        startDate: z.string().regex(dateRegex),
        endDate: z.string().regex(dateRegex),
        userId: z.number().positive().optional(),
      })
    )
    .query(async ({ input, ctx }) => {
      const targetUserId = input.userId ?? ctx.user.id;
      if (targetUserId !== ctx.user.id && ctx.user.role !== "admin") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      const db = await getDb();
      if (!db) return [];

      const tasks = await db
        .select()
        .from(recurringTasks)
        .where(and(eq(recurringTasks.userId, targetUserId), eq(recurringTasks.isPaused, false)));

      if (tasks.length === 0) return [];

      const taskIds = tasks.map((t) => t.id);
      const exceptions = await db
        .select()
        .from(recurringTaskExceptions)
        .where(inArray(recurringTaskExceptions.recurringTaskId, taskIds));

      // Build exception map: taskId -> date -> exception
      const excMap = new Map<string, (typeof exceptions)[0]>();
      for (const ex of exceptions) {
        excMap.set(`${ex.recurringTaskId}:${ex.exceptionDate}`, ex);
      }

      const result: Array<{
        id: number; // negative = virtual (recurring), not a real schedule_block row
        recurringTaskId: number;
        userId: number;
        blockType: string;
        deliverableId: number | null;
        activityType: string | null;
        activityNote: string | null;
        date: string;
        startTime: string;
        endTime: string;
        note: string | null;
        name: string;
        frequency: string;
        isRecurring: true;
        isException: boolean;
      }> = [];

      for (const task of tasks) {
        const dates = expandDates(task, input.startDate, input.endDate);
        for (const date of dates) {
          const key = `${task.id}:${date}`;
          const exc = excMap.get(key);
          if (exc?.type === "skip") continue;

          result.push({
            id: -(task.id * 10000 + parseInt(date.replace(/-/g, "")) % 10000),
            recurringTaskId: task.id,
            userId: task.userId,
            blockType: task.blockType,
            deliverableId: task.deliverableId ?? null,
            activityType: task.activityType ?? null,
            activityNote: task.activityNote ?? null,
            date,
            startTime: exc?.overrideStartTime ?? task.startTime,
            endTime: exc?.overrideEndTime ?? task.endTime,
            note: exc?.overrideNote ?? null,
            name: task.name,
            frequency: task.frequency,
            isRecurring: true,
            isException: !!exc,
          });
        }
      }

      return result;
    }),
});
