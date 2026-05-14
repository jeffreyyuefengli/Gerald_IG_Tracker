/**
 * Approval workflow router.
 *
 * Analysts can:
 *   - Submit a new project for approval (full fields matching manager form)
 *   - Submit a new deliverable for approval (full fields matching manager form)
 *   - View their own submissions
 *
 * Managers (admin) can:
 *   - List all pending items (with full field data)
 *   - Approve as-is
 *   - Edit fields then approve (editAndApproveProject / editAndApproveDeliverable)
 *   - Reject with a reason
 */

import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure, adminProcedure } from "../_core/trpc";
import { getDb, logProjectEvent } from "../db";
import { projects, projectDeliverables, projectAssignees, users, notifications, changeRequests } from "../../drizzle/schema";
import { eq, and, desc } from "drizzle-orm";

// ─── Shared Zod schemas ───────────────────────────────────────────────────────

const projectInputSchema = z.object({
  name: z.string().min(1),
  portfolio: z.enum(["Marampa", "Soremi", "Investment/STF", "Gerald Other"]),
  category: z.string().optional(),
  commodity: z.string().optional(),
  status: z.enum(["Active", "Hold", "Closed"]).default("Active").optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  strategicConsideration: z.string().optional(),
  fromField: z.string().nullable().optional(),
  toField: z.string().nullable().optional(),
  typeField: z.string().nullable().optional(),
  lead: z.string().optional(),
  leadUserId: z.number().nullable().optional(),
  priority: z.enum(["Critical", "High", "Medium", "Low"]).default("Medium").optional(),
  description: z.string().optional(),
  assigneeIds: z.array(z.number()).optional(),
});

const deliverableInputSchema = z.object({
  projectId: z.number(),
  name: z.string().min(1),
  status: z.enum(["Not Started", "In Progress", "Completed", "Blocked"]).default("In Progress").optional(),
  deadline: z.string().nullable().optional(),
  assignedUserId: z.number().nullable().optional(),
  notes: z.string().optional(),
  priority: z.enum(["Critical", "High", "Medium", "Low"]).default("Medium").optional(),
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function notifyAdmins(title: string, message: string, deliverableId?: number) {
  const db = await getDb();
  if (!db) return;
  const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, "admin"));
  for (const admin of admins) {
    await db.insert(notifications).values({
      userId: admin.id,
      type: "approval_request",
      title,
      message,
      deliverableId: deliverableId ?? null,
      isRead: 0,
    });
  }
}

async function notifyUser(userId: number, title: string, message: string) {
  const db = await getDb();
  if (!db) return;
  await db.insert(notifications).values({
    userId,
    type: "approval_result",
    title,
    message,
    isRead: 0,
  });
}

// ─── Router ───────────────────────────────────────────────────────────────────

export const approvalsRouter = router({
  /**
   * Analyst: submit a new project for approval (full fields).
   */
  submitProject: protectedProcedure
    .input(projectInputSchema)
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const approvalStatus = ctx.user.role === "admin" ? "approved" : "pending";
      const { assigneeIds, ...projectData } = input;

      // Resolve lead name from leadUserId if provided
      let leadName = projectData.lead ?? "";
      if (projectData.leadUserId) {
        const [leadUser] = await db.select({ name: users.name }).from(users).where(eq(users.id, projectData.leadUserId)).limit(1);
        if (leadUser) leadName = leadUser.name ?? leadName;
      }

      const result = await db.insert(projects).values({
        ...projectData,
        lead: leadName,
        startDate: projectData.startDate ?? null,
        endDate: projectData.endDate ?? null,
        strategicConsideration: projectData.strategicConsideration ?? null,
        description: projectData.description ?? null,
        category: projectData.category ?? null,
        commodity: projectData.commodity ?? null,
        fromField: projectData.fromField ?? null,
        toField: projectData.toField ?? null,
        typeField: projectData.typeField ?? null,
        leadUserId: projectData.leadUserId ?? null,
        priority: projectData.priority ?? "Medium",
        status: projectData.status ?? "Active",
        approvalStatus,
        submittedBy: ctx.user.id,
        createdBy: ctx.user.id,
      });
      const id = result[0].insertId as number;

      // Set assignees if provided
      if (assigneeIds && assigneeIds.length > 0) {
        for (const userId of assigneeIds) {
          await db.insert(projectAssignees).values({ projectId: id, userId, role: "member" }).catch(() => {});
        }
      }

      if (approvalStatus === "pending") {
        await notifyAdmins(
          "New Project Awaiting Approval",
          `${ctx.user.name} submitted a new project "${input.name}" for approval.`,
        );
      }

      return { success: true, id, approvalStatus };
    }),

  /**
   * Analyst: submit a new deliverable for approval (full fields).
   */
  submitDeliverable: protectedProcedure
    .input(deliverableInputSchema)
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [project] = await db.select().from(projects).where(eq(projects.id, input.projectId)).limit(1);
      if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });

      const approvalStatus = ctx.user.role === "admin" ? "approved" : "pending";

      const result = await db.insert(projectDeliverables).values({
        projectId: input.projectId,
        name: input.name,
        status: input.status ?? "In Progress",
        deadline: input.deadline ?? null,
        assignedUserId: input.assignedUserId ?? ctx.user.id,
        notes: input.notes ?? null,
        priority: input.priority ?? "Medium",
        approvalStatus,
        submittedBy: ctx.user.id,
      });
      const id = result[0].insertId as number;

      // Notify all project members (lead, assignees, admins) about the new task
      {
        const db2 = await getDb();
        if (db2) {
          const [assigneeRows, allUsers] = await Promise.all([
            db2.select({ userId: projectAssignees.userId }).from(projectAssignees).where(eq(projectAssignees.projectId, input.projectId)),
            db2.select({ id: users.id, role: users.role }).from(users),
          ]);
          const recipientIds = new Set<number>();
          if (project.leadUserId) recipientIds.add(project.leadUserId);
          assigneeRows.forEach(r => recipientIds.add(r.userId));
          allUsers.filter(u => u.role === "admin").forEach(u => recipientIds.add(u.id));
          recipientIds.delete(ctx.user.id);
          for (const uid of Array.from(recipientIds)) {
            await db2.insert(notifications).values({
              userId: uid,
              type: "approval_request",
              title: `New Task: "${input.name}"`,
              message: `${ctx.user.name} created a new task on project "${project.name}".`,
              deliverableId: id,
              isRead: 0,
            });
          }
        }
      }

      return { success: true, id, approvalStatus };
    }),

  /**
   * Manager: list all pending approval items with full field data.
   */
  listPending: adminProcedure
    .query(async () => {
      const db = await getDb();
      if (!db) return { projects: [], deliverables: [] };

      const pendingProjects = await db
        .select({
          id: projects.id,
          name: projects.name,
          portfolio: projects.portfolio,
          priority: projects.priority,
          status: projects.status,
          description: projects.description,
          category: projects.category,
          commodity: projects.commodity,
          startDate: projects.startDate,
          endDate: projects.endDate,
          fromField: projects.fromField,
          toField: projects.toField,
          typeField: projects.typeField,
          lead: projects.lead,
          leadUserId: projects.leadUserId,
          strategicConsideration: projects.strategicConsideration,
          createdAt: projects.createdAt,
          submittedBy: projects.submittedBy,
          submitterName: users.name,
          submitterEmail: users.email,
        })
        .from(projects)
        .leftJoin(users, eq(users.id, projects.submittedBy))
        .where(eq(projects.approvalStatus, "pending"))
        .orderBy(desc(projects.createdAt));

      // Fetch assignees for each pending project
      const pendingProjectsWithAssignees = await Promise.all(
        pendingProjects.map(async (p) => {
          const assignees = await db
            .select({ userId: projectAssignees.userId, name: users.name })
            .from(projectAssignees)
            .leftJoin(users, eq(users.id, projectAssignees.userId))
            .where(eq(projectAssignees.projectId, p.id));
          return { ...p, assignees, assigneeIds: assignees.map(a => a.userId) };
        })
      );

      const pendingDeliverables = await db
        .select({
          id: projectDeliverables.id,
          name: projectDeliverables.name,
          projectId: projectDeliverables.projectId,
          projectName: projects.name,
          priority: projectDeliverables.priority,
          status: projectDeliverables.status,
          deadline: projectDeliverables.deadline,
          notes: projectDeliverables.notes,
          assignedUserId: projectDeliverables.assignedUserId,
          createdAt: projectDeliverables.createdAt,
          submittedBy: projectDeliverables.submittedBy,
          submitterName: users.name,
          submitterEmail: users.email,
        })
        .from(projectDeliverables)
        .leftJoin(projects, eq(projects.id, projectDeliverables.projectId))
        .leftJoin(users, eq(users.id, projectDeliverables.submittedBy))
        .where(eq(projectDeliverables.approvalStatus, "pending"))
        .orderBy(desc(projectDeliverables.createdAt));

      return { projects: pendingProjectsWithAssignees, deliverables: pendingDeliverables };
    }),

  /**
   * Manager: approve a project as-is.
   */
  approveProject: adminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [project] = await db.select().from(projects).where(eq(projects.id, input.id)).limit(1);
      if (!project) throw new TRPCError({ code: "NOT_FOUND" });

      await db.update(projects).set({ approvalStatus: "approved" }).where(eq(projects.id, input.id));

      if (project.submittedBy) {
        await notifyUser(project.submittedBy, "Project Approved", `Your project "${project.name}" has been approved and is now active.`);
      }
      return { success: true };
    }),

  /**
   * Manager: edit fields then approve a project.
   */
  editAndApproveProject: adminProcedure
    .input(z.object({ id: z.number() }).merge(projectInputSchema.partial()))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [project] = await db.select().from(projects).where(eq(projects.id, input.id)).limit(1);
      if (!project) throw new TRPCError({ code: "NOT_FOUND" });

      const { id, assigneeIds, ...fields } = input;

      // Resolve lead name
      let leadName = fields.lead ?? project.lead ?? "";
      if (fields.leadUserId) {
        const [leadUser] = await db.select({ name: users.name }).from(users).where(eq(users.id, fields.leadUserId)).limit(1);
        if (leadUser) leadName = leadUser.name ?? leadName;
      }

      await db.update(projects).set({
        ...fields,
        lead: leadName,
        approvalStatus: "approved",
      }).where(eq(projects.id, id));

      // Update assignees if provided
      if (assigneeIds !== undefined) {
        await db.delete(projectAssignees).where(eq(projectAssignees.projectId, id));
        for (const userId of assigneeIds) {
          await db.insert(projectAssignees).values({ projectId: id, userId, role: "member" }).catch(() => {});
        }
      }

      if (project.submittedBy) {
        await notifyUser(project.submittedBy, "Project Approved", `Your project "${fields.name ?? project.name}" has been approved and is now active.`);
      }
      return { success: true };
    }),

  /**
   * Manager: reject a project with a reason.
   */
  rejectProject: adminProcedure
    .input(z.object({ id: z.number(), reason: z.string().min(1) }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [project] = await db.select().from(projects).where(eq(projects.id, input.id)).limit(1);
      if (!project) throw new TRPCError({ code: "NOT_FOUND" });

      await db.update(projects).set({ approvalStatus: "rejected", rejectionReason: input.reason }).where(eq(projects.id, input.id));

      if (project.submittedBy) {
        await notifyUser(project.submittedBy, "Project Rejected", `Your project "${project.name}" was not approved. Reason: ${input.reason}`);
      }
      return { success: true };
    }),

  /**
   * Manager: approve a deliverable as-is.
   */
  approveDeliverable: adminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [deliverable] = await db.select().from(projectDeliverables).where(eq(projectDeliverables.id, input.id)).limit(1);
      if (!deliverable) throw new TRPCError({ code: "NOT_FOUND" });

      await db.update(projectDeliverables).set({ approvalStatus: "approved" }).where(eq(projectDeliverables.id, input.id));

      if (deliverable.submittedBy) {
        await notifyUser(deliverable.submittedBy, "Task Approved", `Your task "${deliverable.name}" has been approved and is now active.`);
      }
      return { success: true };
    }),

  /**
   * Manager: edit fields then approve a deliverable.
   */
  editAndApproveDeliverable: adminProcedure
    .input(z.object({ id: z.number() }).merge(deliverableInputSchema.partial()))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [deliverable] = await db.select().from(projectDeliverables).where(eq(projectDeliverables.id, input.id)).limit(1);
      if (!deliverable) throw new TRPCError({ code: "NOT_FOUND" });

      const { id, ...fields } = input;

      await db.update(projectDeliverables).set({
        ...fields,
        approvalStatus: "approved",
      }).where(eq(projectDeliverables.id, id));

      if (deliverable.submittedBy) {
        await notifyUser(deliverable.submittedBy, "Task Approved", `Your task "${fields.name ?? deliverable.name}" has been approved and is now active.`);
      }
      return { success: true };
    }),

  /**
   * Manager: reject a deliverable with a reason.
   */
  rejectDeliverable: adminProcedure
    .input(z.object({ id: z.number(), reason: z.string().min(1) }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [deliverable] = await db.select().from(projectDeliverables).where(eq(projectDeliverables.id, input.id)).limit(1);
      if (!deliverable) throw new TRPCError({ code: "NOT_FOUND" });

      await db.update(projectDeliverables).set({ approvalStatus: "rejected", rejectionReason: input.reason }).where(eq(projectDeliverables.id, input.id));

      if (deliverable.submittedBy) {
        await notifyUser(deliverable.submittedBy, "Task Rejected", `Your task "${deliverable.name}" was not approved. Reason: ${input.reason}`);
      }
      return { success: true };
    }),

  /**
   * Analyst: request closure of a project (requires manager approval).
   */
  requestClosure: protectedProcedure
    .input(z.object({
      projectId: z.number(),
      reason: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [project] = await db.select().from(projects).where(eq(projects.id, input.projectId)).limit(1);
      if (!project) throw new TRPCError({ code: "NOT_FOUND" });
      // Block if already pending
      if (project.closureRequestStatus === "pending") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "A closure request is already pending for this project." });
      }
      await db.update(projects).set({
        closureRequestStatus: "pending",
        closureRequestedBy: ctx.user.id,
        closureReason: input.reason ?? null,
      }).where(eq(projects.id, input.projectId));
      await notifyAdmins(
        "Project Closure Request",
        `${ctx.user.name} has requested to close project "${project.name}". Reason: ${input.reason ?? "No reason given"}.`,
      );
      return { success: true };
    }),

  /**
   * Manager: approve a project closure request.
   */
  approveClosure: adminProcedure
    .input(z.object({ projectId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [project] = await db.select().from(projects).where(eq(projects.id, input.projectId)).limit(1);
      if (!project) throw new TRPCError({ code: "NOT_FOUND" });
      await db.update(projects).set({
        status: "Closed",
        closureRequestStatus: "approved",
      }).where(eq(projects.id, input.projectId));
      if (project.closureRequestedBy) {
        await notifyUser(project.closureRequestedBy, "Project Closure Approved", `Your request to close "${project.name}" has been approved.`);
      }
      return { success: true };
    }),

  /**
   * Manager: reject a project closure request.
   */
  rejectClosure: adminProcedure
    .input(z.object({ projectId: z.number(), reason: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [project] = await db.select().from(projects).where(eq(projects.id, input.projectId)).limit(1);
      if (!project) throw new TRPCError({ code: "NOT_FOUND" });
      await db.update(projects).set({
        closureRequestStatus: "rejected",
      }).where(eq(projects.id, input.projectId));
      if (project.closureRequestedBy) {
        await notifyUser(project.closureRequestedBy, "Project Closure Rejected", `Your request to close "${project.name}" was rejected. Reason: ${input.reason}`);
      }
      return { success: true };
    }),

  /**
   * Manager: list all pending closure requests.
   */
  pendingClosures: adminProcedure
    .query(async () => {
      const db = await getDb();
      if (!db) return [];
      return db
        .select({
          id: projects.id,
          name: projects.name,
          portfolio: projects.portfolio,
          status: projects.status,
          closureReason: projects.closureReason,
          closureRequestedBy: projects.closureRequestedBy,
          closureRequestStatus: projects.closureRequestStatus,
          requesterName: users.name,
        })
        .from(projects)
        .leftJoin(users, eq(users.id, projects.closureRequestedBy))
        .where(eq(projects.closureRequestStatus, "pending"));
    }),

  /**
   * Analyst: list their own submissions.
   */
  mySubmissions: protectedProcedure
    .query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) return { projects: [], deliverables: [] };

      const myProjects = await db
        .select()
        .from(projects)
        .where(eq(projects.submittedBy, ctx.user.id))
        .orderBy(desc(projects.createdAt));

      const myDeliverables = await db
        .select({
          id: projectDeliverables.id,
          name: projectDeliverables.name,
          projectId: projectDeliverables.projectId,
          projectName: projects.name,
          priority: projectDeliverables.priority,
          status: projectDeliverables.status,
          deadline: projectDeliverables.deadline,
          notes: projectDeliverables.notes,
          assignedUserId: projectDeliverables.assignedUserId,
          approvalStatus: projectDeliverables.approvalStatus,
          rejectionReason: projectDeliverables.rejectionReason,
          createdAt: projectDeliverables.createdAt,
        })
        .from(projectDeliverables)
        .leftJoin(projects, eq(projects.id, projectDeliverables.projectId))
        .where(eq(projectDeliverables.submittedBy, ctx.user.id))
        .orderBy(desc(projectDeliverables.createdAt));

      return { projects: myProjects, deliverables: myDeliverables };
    }),

  /** Submit a status change or deletion request */
  submitChangeRequest: protectedProcedure
    .input(z.object({
      requestType: z.enum(["status_change", "deletion"]),
      targetType: z.enum(["project", "deliverable"]),
      targetId: z.number(),
      proposedStatus: z.string().optional(),
      reason: z.string().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.insert(changeRequests).values({
        requestType: input.requestType,
        targetType: input.targetType,
        targetId: input.targetId,
        proposedStatus: input.proposedStatus ?? null,
        reason: input.reason ?? null,
        status: "pending",
        requestedBy: ctx.user.id,
      });
      const targetLabel = input.targetType === "project" ? "project" : "task";
      const actionLabel = input.requestType === "status_change" ? `status change to "${input.proposedStatus}"` : "deletion";
      await notifyAdmins(
        `${input.requestType === "status_change" ? "Status Change" : "Deletion"} Request`,
        `${ctx.user.name} requested ${actionLabel} for a ${targetLabel}`,
      );
      return { success: true };
    }),

  /** List pending change requests (admin only) */
  listChangeRequests: adminProcedure
    .input(z.object({ status: z.enum(["pending", "approved", "rejected", "withdrawn"]).optional() }).optional())
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) return [];
      let rows;
      if (input?.status) {
        rows = await db.select().from(changeRequests).where(eq(changeRequests.status, input.status)).orderBy(desc(changeRequests.createdAt));
      } else {
        rows = await db.select().from(changeRequests).where(eq(changeRequests.status, "pending")).orderBy(desc(changeRequests.createdAt));
      }
      const enriched = await Promise.all(rows.map(async (r) => {
        const [userRow] = await db.select({ name: users.name }).from(users).where(eq(users.id, r.requestedBy)).limit(1);
        let targetName = "Unknown";
        if (r.targetType === "project") {
          const [p] = await db.select({ name: projects.name }).from(projects).where(eq(projects.id, r.targetId)).limit(1);
          targetName = p?.name ?? "Unknown";
        } else {
          const [d] = await db.select({ name: projectDeliverables.name }).from(projectDeliverables).where(eq(projectDeliverables.id, r.targetId)).limit(1);
          targetName = d?.name ?? "Unknown";
        }
        return { ...r, requesterName: userRow?.name ?? "Unknown", targetName };
      }));
      return enriched;
    }),

  /** Approve a change request (admin only) */
  approveChangeRequest: adminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [req] = await db.select().from(changeRequests).where(eq(changeRequests.id, input.id)).limit(1);
      if (!req) throw new TRPCError({ code: "NOT_FOUND" });
      if (req.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "Request is no longer pending" });
      // Execute the change
      if (req.requestType === "status_change") {
        if (req.targetType === "project") {
          // Get old status for timeline description
          const [oldProj] = await db.select({ status: projects.status, name: projects.name }).from(projects).where(eq(projects.id, req.targetId)).limit(1);
          await db.update(projects).set({ status: req.proposedStatus as any }).where(eq(projects.id, req.targetId));
          // Log to timeline ONLY after approval (Fix #7)
          await logProjectEvent({
            projectId: req.targetId,
            eventType: "status_changed",
            description: `Project status changed from "${oldProj?.status ?? "?"}" to "${req.proposedStatus}" (approved by manager)`,
            userId: ctx.user.id,
          });
        } else {
          // Deliverable status change — find the project for the timeline
          const [deliv] = await db.select({ projectId: projectDeliverables.projectId, status: projectDeliverables.status, name: projectDeliverables.name }).from(projectDeliverables).where(eq(projectDeliverables.id, req.targetId)).limit(1);
          await db.update(projectDeliverables).set({ status: req.proposedStatus as any }).where(eq(projectDeliverables.id, req.targetId));
          if (deliv) {
            await logProjectEvent({
              projectId: deliv.projectId,
              eventType: req.proposedStatus === "Completed" ? "deliverable_completed" : "status_changed",
              description: `Deliverable "${deliv.name}" status changed from "${deliv.status}" to "${req.proposedStatus}" (approved by manager)`,
              userId: ctx.user.id,
              deliverableId: req.targetId,
            });
          }
        }
      } else if (req.requestType === "deletion") {
        if (req.targetType === "project") {
          await db.delete(projects).where(eq(projects.id, req.targetId));
        } else {
          await db.delete(projectDeliverables).where(eq(projectDeliverables.id, req.targetId));
        }
      }
      await db.update(changeRequests).set({ status: "approved", reviewedBy: ctx.user.id }).where(eq(changeRequests.id, input.id));
      await notifyUser(req.requestedBy, "Request Approved", `Your ${req.requestType === "status_change" ? "status change" : "deletion"} request was approved.`);
      return { success: true };
    }),

  /** Reject a change request (admin only) */
  rejectChangeRequest: adminProcedure
    .input(z.object({ id: z.number(), reason: z.string().optional() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [req] = await db.select().from(changeRequests).where(eq(changeRequests.id, input.id)).limit(1);
      if (!req) throw new TRPCError({ code: "NOT_FOUND" });
      if (req.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "Request is no longer pending" });
      await db.update(changeRequests).set({ status: "rejected", rejectionReason: input.reason ?? null, reviewedBy: ctx.user.id }).where(eq(changeRequests.id, input.id));
      await notifyUser(req.requestedBy, "Request Rejected", `Your ${req.requestType === "status_change" ? "status change" : "deletion"} request was rejected${input.reason ? ": " + input.reason : ""}.`);
      return { success: true };
    }),

  /** Withdraw own pending request */
  withdrawChangeRequest: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [req] = await db.select().from(changeRequests).where(and(eq(changeRequests.id, input.id), eq(changeRequests.requestedBy, ctx.user.id))).limit(1);
      if (!req) throw new TRPCError({ code: "NOT_FOUND" });
      if (req.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "Can only withdraw pending requests" });
      await db.update(changeRequests).set({ status: "withdrawn" }).where(eq(changeRequests.id, input.id));
      return { success: true };
    }),

  /** List my own change requests */
  myChangeRequests: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) return [];
    const rows = await db.select().from(changeRequests).where(eq(changeRequests.requestedBy, ctx.user.id)).orderBy(desc(changeRequests.createdAt));
    const database = await getDb();
    if (!database) return rows;
    const enriched = await Promise.all(rows.map(async (r) => {
      let targetName = "Unknown";
      if (r.targetType === "project") {
        const [p] = await database.select({ name: projects.name }).from(projects).where(eq(projects.id, r.targetId)).limit(1);
        targetName = p?.name ?? "Unknown";
      } else {
        const [d] = await database.select({ name: projectDeliverables.name }).from(projectDeliverables).where(eq(projectDeliverables.id, r.targetId)).limit(1);
        targetName = d?.name ?? "Unknown";
      }
      return { ...r, targetName };
    }));
    return enriched;
  }),
});
