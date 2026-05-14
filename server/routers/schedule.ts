import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, adminProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { projectDeliverables, scheduleBlocks } from "../../drizzle/schema";
import { eq, and, gte, lte } from "drizzle-orm";

const OTHER_ACTIVITY_TYPES = [
  "compliance_training",
  "skill_development",
  "hr_admin",
  "internal_meetings",
  "pto_sick",
  "other",
] as const;

/** Recalculate and update hoursSpent on a deliverable from its schedule blocks */
async function syncDeliverableHours(deliverableId: number | null | undefined) {
  if (!deliverableId) return;
  const totalHours = await db.sumScheduleHoursForDeliverable(deliverableId);
  const dbConn = await db.getDb();
  if (!dbConn) return;
  await dbConn
    .update(projectDeliverables)
    .set({ hoursSpent: String(totalHours) })
    .where(eq(projectDeliverables.id, deliverableId));
}

function minutesBetween(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  return (eh * 60 + em) - (sh * 60 + sm);
}

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const scheduleRouter = router({
  /** List blocks for a user in a date range (manager can query any user) */
  list: protectedProcedure
    .input(
      z.object({
        userId: z.number().positive().optional(),
        startDate: z.string().regex(dateRegex),
        endDate: z.string().regex(dateRegex),
      })
    )
    .query(async ({ input, ctx }) => {
      let targetUserId = ctx.user.id;
      if (input.userId && input.userId !== ctx.user.id) {
        if (ctx.user.role !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only managers can view other analysts' schedules" });
        }
        targetUserId = input.userId;
      }
      const blocks = await db.getScheduleBlocks(targetUserId, input.startDate, input.endDate);

      // Enrich project blocks with deliverable/project info
      const dbConn = await db.getDb();
      if (!dbConn) return [];
      const allDeliverables = await dbConn.select().from(projectDeliverables);
      const allProjects = await db.getAllProjects();
      const delivMap = new Map(allDeliverables.map((d) => [d.id, d]));
      const projMap = new Map(allProjects.map((p) => [p.id, p]));

      return blocks.map((b) => {
        if (b.blockType === "project") {
          const deliv = b.deliverableId ? delivMap.get(b.deliverableId) : null;
          const proj = deliv ? projMap.get(deliv.projectId) : null;
          return {
            ...b,
            deliverableName: deliv?.name ?? "Unknown",
            projectName: proj?.name ?? "Unknown",
            projectId: proj?.id ?? 0,
            portfolio: proj?.portfolio ?? "Gerald",
          };
        }
        // meeting block — enrich with tagged project/deliverable names
        if (b.blockType === "meeting") {
          const meetingProj = b.meetingProjectId ? projMap.get(b.meetingProjectId) : null;
          const meetingDeliv = b.meetingDeliverableId ? delivMap.get(b.meetingDeliverableId) : null;
          return {
            ...b,
            deliverableName: meetingDeliv?.name ?? null,
            projectName: meetingProj?.name ?? null,
            projectId: meetingProj?.id ?? null,
            portfolio: meetingProj?.portfolio ?? null,
          };
        }
        // routine or other — no project link
        return {
          ...b,
          deliverableName: null,
          projectName: null,
          projectId: null,
          portfolio: null,
        };
      });
    }),

  /** Create a new schedule block (project, routine, or other) */
  create: protectedProcedure
    .input(
      z.discriminatedUnion("blockType", [
        z.object({
          blockType: z.literal("project"),
          deliverableId: z.number().positive(),
          date: z.string().regex(dateRegex),
          startTime: z.string().regex(timeRegex),
          endTime: z.string().regex(timeRegex),
          note: z.string().max(500).optional(),
        }),
        z.object({
          blockType: z.literal("routine"),
          date: z.string().regex(dateRegex),
          startTime: z.string().regex(timeRegex),
          endTime: z.string().regex(timeRegex),
          note: z.string().max(500).optional(),
        }),
        z.object({
          blockType: z.literal("meeting"),
          date: z.string().regex(dateRegex),
          startTime: z.string().regex(timeRegex),
          endTime: z.string().regex(timeRegex),
          note: z.string().max(500).optional(),
          meetingProjectId: z.number().positive().nullable().optional(),
          meetingDeliverableId: z.number().positive().nullable().optional(),
        }),
        z.object({
          blockType: z.literal("other"),
          activityType: z.enum(OTHER_ACTIVITY_TYPES),
          activityNote: z.string().max(500).optional(),
          date: z.string().regex(dateRegex),
          startTime: z.string().regex(timeRegex),
          endTime: z.string().regex(timeRegex),
          note: z.string().max(500).optional(),
        }),
      ])
    )
    .mutation(async ({ input, ctx }) => {
      if (input.endTime <= input.startTime) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "End time must be after start time" });
      }

      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      // For project blocks: validate deliverable ownership
      if (input.blockType === "project") {
        const [deliv] = await dbConn
          .select()
          .from(projectDeliverables)
          .where(eq(projectDeliverables.id, input.deliverableId))
          .limit(1);
        if (!deliv) throw new TRPCError({ code: "NOT_FOUND", message: "Deliverable not found" });
        if (ctx.user.role !== "admin" && deliv.assignedUserId !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "You can only schedule time for your own deliverables" });
        }
      }

      // Check for overlapping blocks
      const existing = await db.getScheduleBlocks(ctx.user.id, input.date, input.date);
      for (const block of existing) {
        if (input.startTime < block.endTime && input.endTime > block.startTime) {
          throw new TRPCError({
            code: "CONFLICT",
            message: `Time overlaps with existing block (${block.startTime}–${block.endTime})`,
          });
        }
      }

      const id = await db.createScheduleBlock({
        userId: ctx.user.id,
        deliverableId: input.blockType === "project" ? input.deliverableId : null,
        blockType: input.blockType,
        activityType: input.blockType === "other" ? input.activityType : null,
        activityNote: input.blockType === "other" ? (input.activityNote ?? null) : null,
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        note: input.note ?? null,
        meetingProjectId: input.blockType === "meeting" ? ((input as any).meetingProjectId ?? null) : null,
        meetingDeliverableId: input.blockType === "meeting" ? ((input as any).meetingDeliverableId ?? null) : null,
      });

      if (input.blockType === "project") {
        await syncDeliverableHours(input.deliverableId);
      }

      return { id };
    }),

  /** Update an existing block */
  update: protectedProcedure
    .input(
      z.object({
        id: z.number().positive(),
        date: z.string().regex(dateRegex).optional(),
        startTime: z.string().regex(timeRegex).optional(),
        endTime: z.string().regex(timeRegex).optional(),
        note: z.string().max(500).nullable().optional(),
        // Project block fields
        deliverableId: z.number().positive().nullable().optional(),
        // Meeting block fields
        meetingProjectId: z.number().positive().nullable().optional(),
        meetingDeliverableId: z.number().positive().nullable().optional(),
        // Other block fields
        activityType: z.enum(OTHER_ACTIVITY_TYPES).optional(),
        activityNote: z.string().max(500).nullable().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const block = await db.getScheduleBlockById(input.id);
      if (!block) throw new TRPCError({ code: "NOT_FOUND" });
      if (ctx.user.role !== "admin" && block.userId !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      const newStart = input.startTime ?? block.startTime;
      const newEnd = input.endTime ?? block.endTime;
      if (newEnd <= newStart) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "End time must be after start time" });
      }

      // Check overlaps (exclude self)
      const date = input.date ?? block.date;
      const existing = await db.getScheduleBlocks(block.userId, date, date);
      for (const b of existing) {
        if (b.id === input.id) continue;
        if (newStart < b.endTime && newEnd > b.startTime) {
          throw new TRPCError({
            code: "CONFLICT",
            message: `Time overlaps with existing block (${b.startTime}–${b.endTime})`,
          });
        }
      }

      const updateData: any = {};
      if (input.date !== undefined) updateData.date = input.date;
      if (input.startTime !== undefined) updateData.startTime = input.startTime;
      if (input.endTime !== undefined) updateData.endTime = input.endTime;
      if (input.note !== undefined) updateData.note = input.note;
      if (input.deliverableId !== undefined) updateData.deliverableId = input.deliverableId;
      if (input.activityType !== undefined) updateData.activityType = input.activityType;
      if (input.activityNote !== undefined) updateData.activityNote = input.activityNote;
      if (input.meetingProjectId !== undefined) updateData.meetingProjectId = input.meetingProjectId;
      if (input.meetingDeliverableId !== undefined) updateData.meetingDeliverableId = input.meetingDeliverableId;

      await db.updateScheduleBlock(input.id, updateData);

      // Sync hours on old and new deliverable
      await syncDeliverableHours(block.deliverableId);
      if (input.deliverableId && input.deliverableId !== block.deliverableId) {
        await syncDeliverableHours(input.deliverableId);
      }

      return { success: true };
    }),

  /** Delete a schedule block */
  delete: protectedProcedure
    .input(z.object({ id: z.number().positive() }))
    .mutation(async ({ input, ctx }) => {
      const block = await db.getScheduleBlockById(input.id);
      if (!block) throw new TRPCError({ code: "NOT_FOUND" });
      if (ctx.user.role !== "admin" && block.userId !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      await db.deleteScheduleBlock(input.id);
      await syncDeliverableHours(block.deliverableId);

      return { success: true };
    }),

  /** Utilization summary for a given week — admin only.
   *  Returns project hours, routine hours, other hours, and utilization rate.
   *  Utilization = (project + routine) / total
   */
  utilizationByWeek: adminProcedure
    .input(
      z.object({
        startDate: z.string().regex(dateRegex),
        endDate: z.string().regex(dateRegex),
      })
    )
    .query(async ({ input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) return [];

      const blocks = await dbConn
        .select()
        .from(scheduleBlocks)
        .where(
          and(
            gte(scheduleBlocks.date, input.startDate),
            lte(scheduleBlocks.date, input.endDate)
          )
        );

      const allUsers = await db.getAllUsers();
      const userMap = new Map(allUsers.map((a) => [a.id, a.name]));

      // Aggregate per user across three categories
      const stats = new Map<number, { project: number; routine: number; other: number }>();
      for (const block of blocks) {
        const mins = minutesBetween(block.startTime, block.endTime);
        if (mins <= 0) continue;
        const hours = mins / 60;
        const entry = stats.get(block.userId) ?? { project: 0, routine: 0, other: 0 };
        if (block.blockType === "project") {
          entry.project += hours;
        } else if (block.blockType === "routine") {
          entry.routine += hours;
        } else {
          // 'other' or legacy 'non_project'
          entry.other += hours;
        }
        stats.set(block.userId, entry);
      }

      return Array.from(stats.entries()).map(([userId, s]) => {
        const total = s.project + s.routine + s.other;
        const productive = s.project + s.routine;
        return {
          userId,
          userName: userMap.get(userId) ?? `User ${userId}`,
          projectHours: Math.round(s.project * 10) / 10,
          routineHours: Math.round(s.routine * 10) / 10,
          otherHours: Math.round(s.other * 10) / 10,
          totalHours: Math.round(total * 10) / 10,
          utilizationRate: total > 0 ? Math.round((productive / total) * 100) : 0,
        };
      });
    }),

  /** Personal workload summary for the current user — no admin gate, analysts only see their own data */
  myWorkload: protectedProcedure
    .input(z.object({
      startDate: z.string().regex(dateRegex),
      endDate: z.string().regex(dateRegex),
    }))
    .query(async ({ input, ctx }) => {
      const dbConn = await db.getDb();
      if (!dbConn) return { projectHours: 0, routineHours: 0, otherHours: 0, totalHours: 0, utilizationRate: 0, days: [] as { date: string; label: string; projectHours: number; routineHours: number; otherHours: number; totalHours: number }[] };

      const blocks = await dbConn
        .select()
        .from(scheduleBlocks)
        .where(
          and(
            eq(scheduleBlocks.userId, ctx.user.id),
            gte(scheduleBlocks.date, input.startDate),
            lte(scheduleBlocks.date, input.endDate)
          )
        );

      // Aggregate totals
      let project = 0, routine = 0, other = 0;
      const dayMap = new Map<string, { project: number; routine: number; other: number }>();

      for (const block of blocks) {
        const mins = minutesBetween(block.startTime, block.endTime);
        if (mins <= 0) continue;
        const hours = mins / 60;
        if (block.blockType === "project" || block.blockType === "meeting") {
          project += hours;
        } else if (block.blockType === "routine") {
          routine += hours;
        } else {
          other += hours;
        }
        const day = dayMap.get(block.date) ?? { project: 0, routine: 0, other: 0 };
        if (block.blockType === "project" || block.blockType === "meeting") day.project += hours;
        else if (block.blockType === "routine") day.routine += hours;
        else day.other += hours;
        dayMap.set(block.date, day);
      }

      // Build day-by-day array for the bar chart (Mon–Fri only)
      const days: { date: string; label: string; projectHours: number; routineHours: number; otherHours: number; totalHours: number }[] = [];
      const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const start = new Date(input.startDate + "T00:00:00");
      const end = new Date(input.endDate + "T00:00:00");
      const cur = new Date(start);
      while (cur <= end) {
        const dow = cur.getDay();
        if (dow !== 0 && dow !== 6) {
          const dateStr = cur.toISOString().split("T")[0];
          const d = dayMap.get(dateStr) ?? { project: 0, routine: 0, other: 0 };
          days.push({
            date: dateStr,
            label: DAY_LABELS[dow],
            projectHours: Math.round(d.project * 10) / 10,
            routineHours: Math.round(d.routine * 10) / 10,
            otherHours: Math.round(d.other * 10) / 10,
            totalHours: Math.round((d.project + d.routine + d.other) * 10) / 10,
          });
        }
        cur.setDate(cur.getDate() + 1);
      }

      const total = project + routine + other;
      const productive = project + routine;
      return {
        projectHours: Math.round(project * 10) / 10,
        routineHours: Math.round(routine * 10) / 10,
        otherHours: Math.round(other * 10) / 10,
        totalHours: Math.round(total * 10) / 10,
        utilizationRate: total > 0 ? Math.round((productive / total) * 100) : 0,
        days,
      };
    }),

  /** Get deliverable deadlines for a user in a date range (as virtual calendar blocks) */
  deadlines: protectedProcedure
    .input(z.object({
      userId: z.number().positive().optional(),
      startDate: z.string().regex(dateRegex),
      endDate: z.string().regex(dateRegex),
    }))
    .query(async ({ input, ctx }) => {
      let targetUserId = ctx.user.id;
      if (input.userId && input.userId !== ctx.user.id) {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        targetUserId = input.userId;
      }
      const dbConn = await db.getDb();
      if (!dbConn) return [];

      const rows = await dbConn
        .select()
        .from(projectDeliverables)
        .where(
          and(
            gte(projectDeliverables.deadline, input.startDate),
            lte(projectDeliverables.deadline, input.endDate)
          )
        );

      const allProjects = await db.getAllProjects();
      const projMap = new Map(allProjects.map(p => [p.id, p]));

      // Return deadlines for deliverables assigned to this user (or all for admin)
      return rows
        .filter(d => ctx.user.role === "admin" || d.assignedUserId === targetUserId)
        .map(d => ({
          id: d.id,
          name: d.name,
          deadline: d.deadline!,
          status: d.status,
          projectName: projMap.get(d.projectId)?.name ?? "Unknown",
          projectId: d.projectId,
          assignedUserId: d.assignedUserId,
        }));
    }),
});
