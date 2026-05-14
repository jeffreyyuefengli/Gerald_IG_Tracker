// Updated: 2026-05-06 — manager reflections + analyst task creation
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { aiRouter } from "./routers/ai";
import { attachmentsRouter } from "./routers/attachments";
import { commentsRouter } from "./routers/comments";
import { notificationsRouter } from "./routers/notifications";
import { scheduleRouter } from "./routers/schedule";
import { recurringTasksRouter } from "./routers/recurringTasks";
import { meetingsRouter } from "./routers/meetings";
import { aiEstimateRouter } from "./routers/aiEstimate";
import { projectNotesRouter } from "./routers/projectNotes";
import { activityLogRouter, logActivity } from "./routers/activityLog";
import { dependenciesRouter } from "./routers/dependencies";
import { templatesRouter } from "./routers/templates";
import { goalsRouter } from "./routers/goals";
import { digestRouter } from "./routers/digest";
import { workloadRouter } from "./routers/workload";
import { analystFeaturesRouter } from "./routers/analystFeatures";
import { approvalsRouter } from "./routers/approvals";
import { protectedProcedure, adminProcedure } from "./_core/trpc";
import { z } from "zod";
import { createHash } from "crypto";
import { sdk } from "./_core/sdk";
import * as db from "./db";
import { TRPCError } from "@trpc/server";

function hashPassword(password: string): string {
  return createHash("sha256").update(password).digest("hex");
}

export const appRouter = router({
  system: systemRouter,
  attachments: attachmentsRouter,
  comments: commentsRouter,
  notifications: notificationsRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
    login: publicProcedure
      .input(z.object({
        email: z.string().email(),
        password: z.string().min(1),
      }))
      .mutation(async ({ input, ctx }) => {
        const user = await db.getUserByEmail(input.email.toLowerCase());
        if (!user || !user.password) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid email or password" });
        }

        const hashedInput = hashPassword(input.password);
        if (hashedInput !== user.password) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid email or password" });
        }

        const token = await sdk.createSessionToken(user.openId, { name: user.name || "" });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, token, {
          ...cookieOptions,
          maxAge: 1000 * 60 * 60 * 24 * 365,
        });

        await db.upsertUser({ openId: user.openId, lastSignedIn: new Date() });

        return {
          success: true,
          user: { id: user.id, name: user.name, email: user.email, role: user.role },
        };
      }),
    changePassword: protectedProcedure
      .input(z.object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(6),
      }))
      .mutation(async ({ input, ctx }) => {
        const user = await db.getUserById(ctx.user.id);
        if (!user || !user.password) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Cannot change password" });
        }

        const hashedCurrent = hashPassword(input.currentPassword);
        if (hashedCurrent !== user.password) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Current password is incorrect" });
        }

        const hashedNew = hashPassword(input.newPassword);
        await db.updateUserPassword(user.id, hashedNew);
        return { success: true };
      }),
  }),

  deliverables: router({
    getById: protectedProcedure
      .input(z.object({ id: z.number().positive() }))
      .query(async ({ input }) => {
        return db.getProjectDeliverableById(input.id);
      }),
    submit: protectedProcedure
      .input(z.object({
        submissionDate: z.string(),
        items: z.array(z.object({
          name: z.string().min(1),
          status: z.enum(["In Progress", "Completed", "Blocked"]),
          deadline: z.string().nullable(),
          hoursSpent: z.number().min(0),
          notes: z.string().nullable(),
        })).min(1),
      }))
      .mutation(async ({ input, ctx }) => {
        const submissionDate = new Date(input.submissionDate);
        const items = input.items.map(item => ({
          userId: ctx.user.id,
          submissionDate,
          name: item.name,
          status: item.status,
          deadline: item.deadline ? new Date(item.deadline) : null,
          hoursSpent: item.hoursSpent.toFixed(1),
          notes: item.notes || null,
        }));

        await db.createDeliverables(items);
        return { success: true, count: items.length };
      }),

    myHistory: protectedProcedure
      .input(z.object({
        startDate: z.string().optional(),
        endDate: z.string().optional(),
      }).optional())
      .query(async ({ input, ctx }) => {
        const startDate = input?.startDate ? new Date(input.startDate) : undefined;
        const endDate = input?.endDate ? new Date(input.endDate) : undefined;
        return db.getDeliverablesByUser(ctx.user.id, startDate, endDate);
      }),
  }),

  // ─── Projects ────────────────────────────────────────────────────────────────
  projects: router({
    /** All users: list projects they are assigned to (analysts) or all projects (admin) */
    list: protectedProcedure
      .input(z.object({
        portfolio: z.string().optional(),
        status: z.string().optional(),
      }).optional())
      .query(async ({ input, ctx }) => {
        let projectList;
        if (ctx.user.role === "admin") {
          projectList = await db.getAllProjects({ portfolio: input?.portfolio, status: input?.status });
        } else {
          const userProjects = await db.getProjectsByUser(ctx.user.id);
          projectList = userProjects;
          if (input?.portfolio) projectList = projectList.filter(p => p.portfolio === input.portfolio);
          if (input?.status) projectList = projectList.filter(p => p.status === input.status);
        }
        // Enrich each project with deliverable progress counts and lead user info
        const allUsers = await db.getAllUsers();
        const userMap = new Map(allUsers.map(u => [u.id, u]));
        const enriched = await Promise.all(projectList.map(async (p) => {
          const deliverables = await db.getProjectDeliverables(p.id);
          const deliverableCount = deliverables.length;
          const completedCount = deliverables.filter(d => d.status === "Completed").length;
          const assignees = await db.getProjectAssignees(p.id);
          const leadUser = p.leadUserId ? (userMap.get(p.leadUserId) ?? null) : null;
          return {
            ...p,
            leadUserId: p.leadUserId ?? null,  // always include so Edit dialog can pre-populate
            deliverableCount,
            completedCount,
            leadUserName: leadUser?.name ?? p.lead ?? null,
            assignees,
            // Include deliverables (id + name) for project-meeting tagging
            deliverables: deliverables.map(d => ({ id: d.id, name: d.name })),
          };
        }));
        return enriched;
      }),

    /** Get a single project with its deliverables and assignees */
    detail: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input, ctx }) => {
        const project = await db.getProjectById(input.id);
        if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });

        // Analysts can only view projects they are assigned to OR are the lead of
        if (ctx.user.role !== "admin") {
          const isLead = project.leadUserId === ctx.user.id;
          if (!isLead) {
            const assignees = await db.getProjectAssignees(input.id);
            const isAssigned = assignees.some(a => a.userId === ctx.user.id);
            if (!isAssigned) throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
          }
        }

        const [deliverables, assignees] = await Promise.all([
          db.getProjectDeliverables(input.id),
          db.getProjectAssignees(input.id),
        ]);

        const total = deliverables.length;
        const completed = deliverables.filter(d => d.status === "Completed").length;
        const progress = total > 0 ? Math.round((completed / total) * 100) : 0;

        return { project, deliverables, assignees, progress, total, completed };
      }),

    /** Admin only: create a project */
    create: adminProcedure
      .input(z.object({
        name: z.string().min(1),
        portfolio: z.enum(["Marampa", "Soremi", "Investment/STF", "Gerald Other"]),
        category: z.string().optional(),
        commodity: z.string().optional(),
        status: z.enum(["Active", "Hold", "Closed"]).default("Active"),
        startDate: z.string().nullable().optional(),
        endDate: z.string().min(1, "End date / deadline is required"),
        strategicConsideration: z.string().optional(),
        fromField: z.string().nullable().optional(),
        toField: z.string().nullable().optional(),
        typeField: z.string().nullable().optional(),
        lead: z.string().optional(),
        leadUserId: z.number().nullable().optional(),
        priority: z.enum(["Critical", "High", "Medium", "Low"]).default("Medium").optional(),
        description: z.string().optional(),
        assigneeIds: z.array(z.number()).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const { assigneeIds, ...projectData } = input;
        const id = await db.createProject({
          ...projectData,
          startDate: projectData.startDate || null,
          endDate: projectData.endDate || null,
          leadUserId: projectData.leadUserId ?? null,
          createdBy: ctx.user.id,
        });
        if (assigneeIds && assigneeIds.length > 0) {
          await db.setProjectAssignees(id, assigneeIds);
        }
        // Log project initiation event
        await db.logProjectEvent({
          projectId: id,
          eventType: "project_initiated",
          description: `Project "${projectData.name}" created`,
          userId: ctx.user.id,
        });
        await logActivity(ctx.user.id, "project_created", "project", id, projectData.name);
        return { success: true, id };
      }),

    /** Admin or Lead: update a project */
    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        name: z.string().min(1).optional(),
        portfolio: z.enum(["Marampa", "Soremi", "Investment/STF", "Gerald Other"]).optional(),
        category: z.string().optional(),
        commodity: z.string().optional(),
        status: z.enum(["Active", "Hold", "Closed"]).optional(),
        startDate: z.string().nullable().optional(),
        endDate: z.string().nullable().optional(),
        strategicConsideration: z.string().optional(),
        fromField: z.string().nullable().optional(),
        toField: z.string().nullable().optional(),
        typeField: z.string().nullable().optional(),
        lead: z.string().optional(),
        leadUserId: z.number().nullable().optional(),
        priority: z.enum(["Critical", "High", "Medium", "Low"]).optional(),
        description: z.string().optional(),
        assigneeIds: z.array(z.number()).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        // Check: must be admin or lead of this project
        const project = await db.getProjectById(input.id);
        if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
        if (ctx.user.role !== "admin" && project.leadUserId !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only the admin or project lead can edit this project" });
        }
        // Analysts cannot directly change project status — must submit a request
        if (ctx.user.role !== "admin" && project.leadUserId !== ctx.user.id && input.status !== undefined && input.status !== project.status) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Analysts cannot change project status directly. Please submit a status change request." });
        }
        // Even leads cannot close — must submit closure request
        if (ctx.user.role !== "admin" && input.status === "Closed") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only managers can close a project. Please submit a closure request for manager approval." });
        }
        const { id, assigneeIds, ...data } = input;
        // Detect status change for timeline
        const oldStatus = project.status;
        await db.updateProject(id, { ...data, leadUserId: data.leadUserId ?? null });
        if (assigneeIds !== undefined) {
          await db.setProjectAssignees(id, assigneeIds);
        }
        // Log update event
        if (data.status && data.status !== oldStatus) {
          await db.logProjectEvent({
            projectId: id,
            eventType: "status_changed",
            description: `Project status changed from "${oldStatus}" to "${data.status}"`,
            userId: ctx.user.id,
          });
        } else {
          await db.logProjectEvent({
            projectId: id,
            eventType: "project_updated",
            description: `Project details updated`,
            userId: ctx.user.id,
          });
        }
        await logActivity(ctx.user.id, data.status && data.status !== oldStatus ? "project_status_changed" : "project_updated", "project", id, project.name, data.status ? `Status: ${oldStatus} → ${data.status}` : undefined);
        return { success: true };
      }),

    /** Admin only: delete a project */
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const projToDelete = await db.getProjectById(input.id);
        await db.deleteProject(input.id);
        await logActivity(ctx.user.id, "project_deleted", "project", input.id, projToDelete?.name ?? "Unknown");
        return { success: true };
      }),

    /** All users: get their assigned project deliverables (task board view) */
    myTasks: protectedProcedure.query(async ({ ctx }) => {
      const [deliverables, assignedProjects] = await Promise.all([
        db.getProjectDeliverablesByUser(ctx.user.id),
        db.getProjectsByUser(ctx.user.id),
      ]);
      // Enrich assigned projects with deliverable counts
      const enrichedProjects = await Promise.all(assignedProjects.map(async (p) => {
        const allDeliverables = await db.getProjectDeliverables(p.id);
        const myDeliverables = allDeliverables.filter(d => d.assignedUserId === ctx.user.id);
        return {
          ...p,
          deliverableCount: allDeliverables.length,
          completedCount: allDeliverables.filter(d => d.status === "Completed").length,
          myDeliverableCount: myDeliverables.length,
        };
      }));
      return { deliverables, assignedProjects: enrichedProjects };
    }),

    /** Update a deliverable — analyst can only update status/hoursSpent/startDate/notes; admin/lead can update all */
    updateDeliverable: protectedProcedure
      .input(z.object({
        id: z.number(),
        status: z.enum(["Not Started", "In Progress", "Completed", "Blocked"]).optional(),
        hoursSpent: z.number().min(0).optional(),
        notes: z.string().optional(),
        startDate: z.string().nullable().optional(),
        deadline: z.string().nullable().optional(),
        name: z.string().min(1).optional(),
        assignedUserId: z.number().nullable().optional(),
        priority: z.enum(["Critical", "High", "Medium", "Low"]).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const { id, ...data } = input;

        // Fetch the deliverable to determine project and permissions
        const db2 = await db.getDb();
        const { projectDeliverables: pdTable } = await import("../drizzle/schema");
        const { eq: eqOp } = await import("drizzle-orm");
        if (!db2) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database not available" });
        const currentRows = await db2.select().from(pdTable).where(eqOp(pdTable.id, id)).limit(1);
        if (currentRows.length === 0) throw new TRPCError({ code: "NOT_FOUND", message: "Deliverable not found" });
        const current = currentRows[0];

        const project = await db.getProjectById(current.projectId);
        if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
        const isAdmin = ctx.user.role === "admin";
        const isLead = project.leadUserId === ctx.user.id;
        const isAssigned = current.assignedUserId === ctx.user.id;

        // Access check: must be admin, lead, or the assigned analyst
        if (!isAdmin && !isLead && !isAssigned) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
        }

        const updateData: any = {};

        // Analysts can only update: status (to Not Started/In Progress only), hoursSpent, startDate, notes
        if (isAssigned && !isAdmin && !isLead) {
          if (data.status !== undefined) {
            if (data.status === "Completed" || data.status === "Blocked") {
              throw new TRPCError({ code: "FORBIDDEN", message: "Only managers can set status to Completed or Blocked." });
            }
            updateData.status = data.status;
          }
          if (data.hoursSpent !== undefined) updateData.hoursSpent = data.hoursSpent.toFixed(1);
          if (data.notes !== undefined) updateData.notes = data.notes;
          if (data.startDate !== undefined) updateData.startDate = data.startDate;
          // Ignore deadline, name, assignedUserId changes from analysts
        } else {
          // Admin/Lead can update everything
          if (data.status !== undefined) updateData.status = data.status;
          if (data.hoursSpent !== undefined) updateData.hoursSpent = data.hoursSpent.toFixed(1);
          if (data.notes !== undefined) updateData.notes = data.notes;
          if (data.startDate !== undefined) updateData.startDate = data.startDate;
          if (data.deadline !== undefined) updateData.deadline = data.deadline;
          if (data.name !== undefined) updateData.name = data.name;
          if (data.assignedUserId !== undefined) updateData.assignedUserId = data.assignedUserId;
          if (data.priority !== undefined) updateData.priority = data.priority;
        }

        await db.updateProjectDeliverable(id, updateData);

        // Log timeline event for status changes
        if (data.status && data.status !== current.status) {
          const eventType = data.status === "Completed" ? "deliverable_completed" : "status_changed";
          await db.logProjectEvent({
            projectId: current.projectId,
            eventType,
            description: `"${current.name}" marked ${data.status}`,
            userId: ctx.user.id,
            deliverableId: id,
          });
          await logActivity(ctx.user.id, "deliverable_status_changed", "deliverable", id, current.name, `Status: ${current.status} → ${data.status}`);

          // Project-wide notification: notify all project members except the actor
          const projectMembers = await db.getProjectAssignees(current.projectId);
          const allUsers = await db.getAllUsers();
          const admins = allUsers.filter(u => u.role === "admin");
          const recipientIds = new Set<number>();
          // Add project lead
          if (project && project.leadUserId) recipientIds.add(project.leadUserId);
          // Add all assignees
          projectMembers.forEach(m => recipientIds.add(m.userId));
          // Add admins
          admins.forEach(a => recipientIds.add(a.id));
          // Add assigned analyst
          if (current.assignedUserId) recipientIds.add(current.assignedUserId);
          // Remove the actor
          recipientIds.delete(ctx.user.id);

          const actorName = ctx.user.name ?? "Someone";
          for (const uid of Array.from(recipientIds)) {
            await db.createNotification({
              userId: uid,
              type: "status_change",
              title: `${actorName} changed "${current.name}" to ${data.status}`,
              message: `Status: ${current.status} \u2192 ${data.status}`,
              deliverableId: id,
            });
          }
        } else {
          await logActivity(ctx.user.id, "deliverable_updated", "deliverable", id, current.name);
        }
        return { success: true };
      }),

    /** Admin or Lead: add a deliverable to a project */
    addDeliverable: protectedProcedure
      .input(z.object({
        projectId: z.number(),
        name: z.string().min(1),
        status: z.enum(["Not Started", "In Progress", "Completed", "Blocked"]).default("In Progress"),
        deadline: z.string().min(1, "Deadline is required"),
        assignedUserId: z.number().nullable().optional(),
        notes: z.string().optional(),
        priority: z.enum(["Critical", "High", "Medium", "Low"]).default("Medium").optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const project = await db.getProjectById(input.projectId);
        if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
        // Any authenticated team member can add deliverables to a project they can see
        const id = await db.createProjectDeliverable({
          projectId: input.projectId,
          name: input.name,
          status: input.status,
          deadline: input.deadline || null,
          assignedUserId: input.assignedUserId || null,
          notes: input.notes || null,
          priority: input.priority || "Medium",
        });
        // Log deliverable added event
        await db.logProjectEvent({
          projectId: input.projectId,
          eventType: "deliverable_added",
          description: `Deliverable "${input.name}" added${input.deadline ? ` (due ${input.deadline})` : ""}`,
          userId: ctx.user.id,
          deliverableId: id,
        });
        await logActivity(ctx.user.id, "deliverable_created", "deliverable", id, input.name);
        return { success: true, id };
      }),

    /** Admin or Lead: delete a deliverable */
    deleteDeliverable: protectedProcedure
      .input(z.object({ id: z.number(), projectId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const project = await db.getProjectById(input.projectId);
        if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
        if (ctx.user.role !== "admin" && project.leadUserId !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Analysts cannot delete deliverables directly. Please submit a deletion request." });
        }
        // Fetch deliverable name before deleting for the timeline
        const deliverableRows = await db.getProjectDeliverables(input.projectId);
        const deliverableToDelete = deliverableRows.find(d => d.id === input.id);
        await db.deleteProjectDeliverable(input.id);
        await logActivity(ctx.user.id, "deliverable_deleted", "deliverable", input.id, deliverableToDelete?.name ?? "Unknown");
        // Log deletion event
        await db.logProjectEvent({
          projectId: input.projectId,
          eventType: "deliverable_deleted",
          description: `Deliverable "${deliverableToDelete?.name ?? "Unknown"}" removed`,
          userId: ctx.user.id,
        });
        return { success: true };
      }),

    /** Get the timeline of events for a project */
    timeline: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input, ctx }) => {
        const project = await db.getProjectById(input.id);
        if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
        // Same access check as detail
        if (ctx.user.role !== "admin") {
          const isLead = project.leadUserId === ctx.user.id;
          if (!isLead) {
            const assignees = await db.getProjectAssignees(input.id);
            const isAssigned = assignees.some(a => a.userId === ctx.user.id);
            if (!isAssigned) throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
          }
        }
        return db.getProjectTimeline(input.id);
      }),

    /** Admin only: seed all Excel data */
    seedExcelData: adminProcedure
      .input(z.object({
        projects: z.array(z.object({
          name: z.string(),
          portfolio: z.enum(["Marampa", "Soremi", "Investment/STF", "Gerald Other"]),
          category: z.string().nullable(),
          commodity: z.string().nullable(),
          status: z.enum(["Active", "Hold", "Closed"]),
          startDate: z.string().nullable(),
          endDate: z.string().nullable(),
          strategicConsideration: z.string().nullable(),
          lead: z.string().nullable(),
          pastWeekNotes: z.string().nullable(),
          nextWeekNotes: z.string().nullable(),
        })),
      }))
      .mutation(async ({ input, ctx }) => {
        let created = 0;
        for (const p of input.projects) {
          await db.createProject({
            name: p.name,
            portfolio: p.portfolio,
            category: p.category || null,
            commodity: p.commodity || null,
            status: p.status,
            startDate: p.startDate ? p.startDate : null,
            endDate: p.endDate ? p.endDate : null,
            strategicConsideration: p.strategicConsideration || null,
            lead: p.lead || null,
            pastWeekNotes: p.pastWeekNotes || null,
            nextWeekNotes: p.nextWeekNotes || null,
            createdBy: ctx.user.id,
          });
          created++;
        }
        return { success: true, created };
      }),
  }),

  ai: aiRouter,
  schedule: scheduleRouter,
  recurringTasks: recurringTasksRouter,
  meetings: meetingsRouter,
  aiEstimate: aiEstimateRouter,
  projectNotes: projectNotesRouter,
  activityLog: activityLogRouter,
  dependencies: dependenciesRouter,
  templates: templatesRouter,
  goals: goalsRouter,
  digest: digestRouter,
  workload: workloadRouter,
  analyst: analystFeaturesRouter,
  approvals: approvalsRouter,

  /** User preferences (timezone, etc.) */
  userPrefs: router({
    getTimezone: protectedProcedure.query(async ({ ctx }) => {
      const tz = await db.getUserTimezone(ctx.user.id);
      return { timezone: tz };
    }),
    setTimezone: protectedProcedure
      .input(z.object({ timezone: z.string().min(1).max(64) }))
      .mutation(async ({ input, ctx }) => {
        await db.setUserTimezone(ctx.user.id, input.timezone);
        return { success: true };
      }),
    getMeetingHoursForDeliverable: protectedProcedure
      .input(z.object({ deliverableId: z.number().positive() }))
      .query(async ({ input }) => {
        const hours = await db.sumMeetingHoursForDeliverable(input.deliverableId);
        return { meetingHours: hours };
      }),
  }),
  manager: router({
    allDeliverables: adminProcedure
      .input(z.object({
        userIds: z.array(z.number()).optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        status: z.string().optional(),
      }).optional())
      .query(async ({ input }) => {
        const filters = {
          userIds: input?.userIds,
          startDate: input?.startDate ? new Date(input.startDate) : undefined,
          endDate: input?.endDate ? new Date(input.endDate) : undefined,
          status: input?.status,
        };
        return db.getAllDeliverables(filters);
      }),

    analysts: adminProcedure.query(async () => {
      return db.getAllAnalysts();
    }),
    allUsers: adminProcedure.query(async () => {
      return db.getAllUsers();
    }),
    // Any authenticated user can fetch the team member list (for dropdowns)
    teamMembers: protectedProcedure.query(async () => {
      return db.getAllUsers();
    }),

    stats: adminProcedure.query(async () => {
      const analysts = await db.getAllAnalysts();
      const dbConn = await db.getDb();
      if (!dbConn) return { stats: [], totalDeliverables: 0 };
      const { projectDeliverables: pdTable } = await import("../drizzle/schema");
      const allDeliverables = await dbConn.select().from(pdTable);

      const now = new Date();
      const stats = analysts.map(analyst => {
        const analystDeliverables = allDeliverables.filter((d: any) => d.assignedUserId === analyst.id);
        const totalHours = analystDeliverables.reduce((sum: number, d: any) => sum + parseFloat(d.hoursSpent || '0'), 0);
        const completed = analystDeliverables.filter((d: any) => d.status === "Completed");
        const onTime = completed.filter((d: any) => {
          if (!d.deadline) return true;
          const completedAt = d.updatedAt ?? d.createdAt;
          return new Date(completedAt) <= new Date(d.deadline);
        });
        const overdue = analystDeliverables.filter((d: any) => {
          if (!d.deadline || d.status === "Completed") return false;
          return new Date(d.deadline) < now;
        });

        const weeklyHours: { week: string; hours: number }[] = [];
        for (let i = 0; i < 4; i++) {
          const weekEnd = new Date(now);
          weekEnd.setDate(weekEnd.getDate() - (i * 7));
          const weekStart = new Date(weekEnd);
          weekStart.setDate(weekStart.getDate() - 7);
          const weekItems = analystDeliverables.filter((d: any) => {
            const created = new Date(d.createdAt);
            return created >= weekStart && created <= weekEnd;
          });
          const hours = weekItems.reduce((sum: number, d: any) => sum + parseFloat(d.hoursSpent || '0'), 0);
          weeklyHours.push({
            week: `${weekStart.toLocaleDateString()} - ${weekEnd.toLocaleDateString()}`,
            hours: Math.round(hours * 10) / 10,
          });
        }

        return {
          analystId: analyst.id,
          analystName: analyst.name,
          totalDeliverables: analystDeliverables.length,
          completedCount: completed.length,
          onTimeCount: onTime.length,
          overdueCount: overdue.length,
          totalHours: Math.round(totalHours * 10) / 10,
          completionRate: analystDeliverables.length > 0
            ? Math.round((completed.length / analystDeliverables.length) * 100)
            : 0,
          weeklyHours,
        };
      });

      return { stats, totalDeliverables: allDeliverables.length };
    }),
  }),
});

export type AppRouter = typeof appRouter;
