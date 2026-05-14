import { eq, and, gte, lte, inArray, desc } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users, deliverables, InsertDeliverable, projectEvents, InsertProjectEvent, scheduleBlocks } from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod", "password"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      (values as any)[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getUserByEmail(email: string) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getUserById(id: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function updateUserPassword(userId: number, hashedPassword: string) {
  const db = await getDb();
  if (!db) return;

  await db.update(users).set({ password: hashedPassword }).where(eq(users.id, userId));
}

export async function createDeliverables(items: InsertDeliverable[]) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.insert(deliverables).values(items);
}

export async function getDeliverablesByUser(userId: number, startDate?: Date, endDate?: Date) {
  const db = await getDb();
  if (!db) return [];

  const conditions = [eq(deliverables.userId, userId)];
  if (startDate) conditions.push(gte(deliverables.submissionDate, startDate));
  if (endDate) conditions.push(lte(deliverables.submissionDate, endDate));

  return db.select().from(deliverables).where(and(...conditions)).orderBy(desc(deliverables.submittedAt));
}

export async function getAllDeliverables(filters?: {
  userIds?: number[];
  startDate?: Date;
  endDate?: Date;
  status?: string;
}) {
  const db = await getDb();
  if (!db) return [];

  const conditions: any[] = [];
  if (filters?.userIds && filters.userIds.length > 0) {
    conditions.push(inArray(deliverables.userId, filters.userIds));
  }
  if (filters?.startDate) conditions.push(gte(deliverables.submissionDate, filters.startDate));
  if (filters?.endDate) conditions.push(lte(deliverables.submissionDate, filters.endDate));
  if (filters?.status) conditions.push(eq(deliverables.status, filters.status as any));

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  return db.select().from(deliverables).where(where).orderBy(desc(deliverables.submittedAt));
}

export async function getAllAnalysts() {
  const db = await getDb();
  if (!db) return [];

  return db.select().from(users).where(eq(users.role, "user"));
}

export async function getAllUsers() {
  const db = await getDb();
  if (!db) return [];

  return db.select({ id: users.id, name: users.name, email: users.email, role: users.role }).from(users);
}

// ─── Project helpers ────────────────────────────────────────────────────────

import {
  projects, projectAssignees, projectDeliverables,
  InsertProject, InsertProjectDeliverable,
} from "../drizzle/schema";

export async function createProject(data: InsertProject) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(projects).values(data);
  return result[0].insertId as number;
}

export async function updateProject(id: number, data: Partial<InsertProject>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(projects).set(data).where(eq(projects.id, id));
}

export async function deleteProject(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(projectDeliverables).where(eq(projectDeliverables.projectId, id));
  await db.delete(projectAssignees).where(eq(projectAssignees.projectId, id));
  await db.delete(projects).where(eq(projects.id, id));
}

export async function getAllProjects(filters?: { portfolio?: string; status?: string }) {
  const db = await getDb();
  if (!db) return [];

  const conditions: any[] = [];
  if (filters?.portfolio) conditions.push(eq(projects.portfolio, filters.portfolio as any));
  if (filters?.status) conditions.push(eq(projects.status, filters.status as any));

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  return db.select().from(projects).where(where).orderBy(desc(projects.createdAt));
}

export async function getProjectsByUser(userId: number) {
  const db = await getDb();
  if (!db) return [];

  // Collect project IDs where user is an assignee (team member)
  const assigneeRows = await db
    .select({ projectId: projectAssignees.projectId })
    .from(projectAssignees)
    .where(eq(projectAssignees.userId, userId));

  const assigneeProjectIds = assigneeRows.map(r => r.projectId);

  // Also get projects where user is the lead
  const leadRows = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.leadUserId, userId));

  const leadProjectIds = leadRows.map(r => r.id);

  // Union both sets
  const allIds = Array.from(new Set([...assigneeProjectIds, ...leadProjectIds]));
  if (allIds.length === 0) return [];

  return db.select().from(projects).where(inArray(projects.id, allIds)).orderBy(desc(projects.updatedAt));
}

export async function getProjectById(id: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  return result[0] ?? undefined;
}

export async function getProjectAssignees(projectId: number) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select({ id: projectAssignees.id, projectId: projectAssignees.projectId, userId: projectAssignees.userId, role: projectAssignees.role, name: users.name, email: users.email })
    .from(projectAssignees)
    .innerJoin(users, eq(projectAssignees.userId, users.id))
    .where(eq(projectAssignees.projectId, projectId));
}

export async function setProjectAssignees(projectId: number, userIds: number[]) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.delete(projectAssignees).where(eq(projectAssignees.projectId, projectId));
  if (userIds.length > 0) {
    await db.insert(projectAssignees).values(userIds.map(uid => ({ projectId, userId: uid, role: "member" })));
  }
}

export async function getProjectDeliverableById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select({
      id: projectDeliverables.id,
      projectId: projectDeliverables.projectId,
      name: projectDeliverables.name,
      status: projectDeliverables.status,
      deadline: projectDeliverables.deadline,
      startDate: projectDeliverables.startDate,
      assignedUserId: projectDeliverables.assignedUserId,
      hoursSpent: projectDeliverables.hoursSpent,
      notes: projectDeliverables.notes,
      priority: projectDeliverables.priority,
      createdAt: projectDeliverables.createdAt,
      updatedAt: projectDeliverables.updatedAt,
      assigneeName: users.name,
    })
    .from(projectDeliverables)
    .leftJoin(users, eq(projectDeliverables.assignedUserId, users.id))
    .where(eq(projectDeliverables.id, id))
    .limit(1);
  if (!result[0]) return undefined;
  // Also get project name
  const proj = await db.select({ name: projects.name }).from(projects).where(eq(projects.id, result[0].projectId)).limit(1);
  return { ...result[0], projectName: proj[0]?.name || "Unknown" };
}

export async function getProjectDeliverables(projectId: number) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select({
      id: projectDeliverables.id,
      projectId: projectDeliverables.projectId,
      name: projectDeliverables.name,
      status: projectDeliverables.status,
      deadline: projectDeliverables.deadline,
      assignedUserId: projectDeliverables.assignedUserId,
      hoursSpent: projectDeliverables.hoursSpent,
      notes: projectDeliverables.notes,
      sortOrder: projectDeliverables.sortOrder,
      createdAt: projectDeliverables.createdAt,
      updatedAt: projectDeliverables.updatedAt,
      assigneeName: users.name,
    })
    .from(projectDeliverables)
    .leftJoin(users, eq(projectDeliverables.assignedUserId, users.id))
    .where(eq(projectDeliverables.projectId, projectId))
    .orderBy(projectDeliverables.sortOrder);
}

export async function createProjectDeliverable(data: InsertProjectDeliverable) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(projectDeliverables).values(data);
  return result[0].insertId as number;
}

export async function updateProjectDeliverable(id: number, data: Partial<InsertProjectDeliverable>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(projectDeliverables).set(data).where(eq(projectDeliverables.id, id));
}

export async function deleteProjectDeliverable(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(projectDeliverables).where(eq(projectDeliverables.id, id));
}

export async function getProjectDeliverablesByUser(userId: number) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select({
      id: projectDeliverables.id,
      projectId: projectDeliverables.projectId,
      name: projectDeliverables.name,
      status: projectDeliverables.status,
      deadline: projectDeliverables.deadline,
      assignedUserId: projectDeliverables.assignedUserId,
      hoursSpent: projectDeliverables.hoursSpent,
      notes: projectDeliverables.notes,
      sortOrder: projectDeliverables.sortOrder,
      projectName: projects.name,
      portfolio: projects.portfolio,
    })
    .from(projectDeliverables)
    .innerJoin(projects, eq(projectDeliverables.projectId, projects.id))
    .where(eq(projectDeliverables.assignedUserId, userId))
    .orderBy(projectDeliverables.deadline);
}

export async function countProjects() {
  const db = await getDb();
  if (!db) return 0;
  const result = await db.select({ id: projects.id }).from(projects);
  return result.length;
}

// ─── Project Events (Timeline) ───────────────────────────────────────────────

export async function logProjectEvent(data: InsertProjectEvent): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.insert(projectEvents).values(data);
}

export async function getProjectTimeline(projectId: number) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select({
      id: projectEvents.id,
      projectId: projectEvents.projectId,
      eventType: projectEvents.eventType,
      description: projectEvents.description,
      userId: projectEvents.userId,
      deliverableId: projectEvents.deliverableId,
      createdAt: projectEvents.createdAt,
      userName: users.name,
    })
    .from(projectEvents)
    .leftJoin(users, eq(projectEvents.userId, users.id))
    .where(eq(projectEvents.projectId, projectId))
    .orderBy(projectEvents.createdAt);
}

// ─── Deliverable Attachment helpers ─────────────────────────────────────────

import { deliverableAttachments } from "../drizzle/schema";

export async function createAttachment(data: {
  deliverableId: number;
  uploadedByUserId: number;
  filename: string;
  mimeType: string;
  fileKey: string;
  fileSize: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(deliverableAttachments).values(data);
  return result[0].insertId as number;
}

export async function getAttachmentsByDeliverable(deliverableId: number) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select({
      id: deliverableAttachments.id,
      deliverableId: deliverableAttachments.deliverableId,
      uploadedByUserId: deliverableAttachments.uploadedByUserId,
      filename: deliverableAttachments.filename,
      mimeType: deliverableAttachments.mimeType,
      fileKey: deliverableAttachments.fileKey,
      fileSize: deliverableAttachments.fileSize,
      createdAt: deliverableAttachments.createdAt,
      uploaderName: users.name,
    })
    .from(deliverableAttachments)
    .leftJoin(users, eq(deliverableAttachments.uploadedByUserId, users.id))
    .where(eq(deliverableAttachments.deliverableId, deliverableId))
    .orderBy(deliverableAttachments.createdAt);
}

export async function getAttachmentById(id: number) {
  const db = await getDb();
  if (!db) return undefined;

  const rows = await db
    .select()
    .from(deliverableAttachments)
    .where(eq(deliverableAttachments.id, id))
    .limit(1);
  return rows[0];
}

export async function deleteAttachment(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(deliverableAttachments).where(eq(deliverableAttachments.id, id));
}

export async function getAttachmentCountsByDeliverables(deliverableIds: number[]): Promise<Record<number, number>> {
  if (deliverableIds.length === 0) return {};
  const db = await getDb();
  if (!db) return {};

  const rows = await db
    .select({
      deliverableId: deliverableAttachments.deliverableId,
      id: deliverableAttachments.id,
    })
    .from(deliverableAttachments)
    .where(inArray(deliverableAttachments.deliverableId, deliverableIds));

  const counts: Record<number, number> = {};
  for (const row of rows) {
    counts[row.deliverableId] = (counts[row.deliverableId] ?? 0) + 1;
  }
  return counts;
}

// ─── Comments ─────────────────────────────────────────────────────────────────
import { deliverableComments, notifications, InsertDeliverableComment, InsertNotification } from "../drizzle/schema";

export async function createComment(data: InsertDeliverableComment): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(deliverableComments).values(data);
  return result[0].insertId as number;
}

export async function getCommentsByDeliverable(deliverableId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(deliverableComments)
    .where(eq(deliverableComments.deliverableId, deliverableId))
    .orderBy(deliverableComments.createdAt);
}

// ─── Notifications ────────────────────────────────────────────────────────────

export async function createNotification(data: InsertNotification): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(notifications).values(data);
  return result[0].insertId as number;
}

export async function getNotificationsByUser(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt));
}

export async function getUnreadNotificationCount(userId: number): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const rows = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), eq(notifications.isRead, 0)));
  return rows.length;
}

export async function markNotificationRead(id: number, userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(notifications)
    .set({ isRead: 1 })
    .where(and(eq(notifications.id, id), eq(notifications.userId, userId)));
}

export async function markAllNotificationsRead(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(notifications)
    .set({ isRead: 1 })
    .where(eq(notifications.userId, userId));
}

// ─── Schedule Blocks ──────────────────────────────────────────────────────────

/** Get schedule blocks for a user within a date range */
export async function getScheduleBlocks(userId: number, startDate: string, endDate: string) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(scheduleBlocks)
    .where(
      and(
        eq(scheduleBlocks.userId, userId),
        gte(scheduleBlocks.date, startDate),
        lte(scheduleBlocks.date, endDate)
      )
    )
    .orderBy(scheduleBlocks.date, scheduleBlocks.startTime);
}

/** Create a schedule block */
export async function createScheduleBlock(data: {
  userId: number;
  deliverableId?: number | null;
  blockType?: string;
  activityType?: string | null;
  activityNote?: string | null;
  date: string;
  startTime: string;
  endTime: string;
  note?: string | null;
  meetingProjectId?: number | null;
  meetingDeliverableId?: number | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(scheduleBlocks).values(data);
  return result.insertId;
}

/** Update a schedule block */
export async function updateScheduleBlock(
  id: number,
  data: Partial<{ date: string; startTime: string; endTime: string; note: string | null; deliverableId: number | null; activityType: string | null; activityNote: string | null; meetingProjectId: number | null; meetingDeliverableId: number | null }>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(scheduleBlocks).set(data).where(eq(scheduleBlocks.id, id));
}

/** Delete a schedule block */
export async function deleteScheduleBlock(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(scheduleBlocks).where(eq(scheduleBlocks.id, id));
}

/** Get a single schedule block by ID */
export async function getScheduleBlockById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(scheduleBlocks).where(eq(scheduleBlocks.id, id)).limit(1);
  return rows[0] ?? null;
}

/** Sum meeting hours tagged to a specific deliverable (blockType='meeting') */
export async function sumMeetingHoursForDeliverable(deliverableId: number): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const blocks = await db
    .select({ startTime: scheduleBlocks.startTime, endTime: scheduleBlocks.endTime })
    .from(scheduleBlocks)
    .where(eq(scheduleBlocks.meetingDeliverableId, deliverableId));

  let totalMinutes = 0;
  for (const b of blocks) {
    const [sh, sm] = b.startTime.split(":").map(Number);
    const [eh, em] = b.endTime.split(":").map(Number);
    totalMinutes += (eh * 60 + em) - (sh * 60 + sm);
  }
  return Math.round((totalMinutes / 60) * 10) / 10;
}

/** Get user timezone preference */
export async function getUserTimezone(userId: number): Promise<string> {
  const db = await getDb();
  if (!db) return "UTC";
  const rows = await db.select({ timezone: users.timezone }).from(users).where(eq(users.id, userId)).limit(1);
  return rows[0]?.timezone ?? "UTC";
}

/** Set user timezone preference */
export async function setUserTimezone(userId: number, timezone: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.update(users).set({ timezone }).where(eq(users.id, userId));
}

/** Sum hours from all schedule blocks for a given deliverable */
export async function sumScheduleHoursForDeliverable(deliverableId: number): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const blocks = await db
    .select({ startTime: scheduleBlocks.startTime, endTime: scheduleBlocks.endTime })
    .from(scheduleBlocks)
    .where(eq(scheduleBlocks.deliverableId, deliverableId));

  let totalMinutes = 0;
  for (const b of blocks) {
    const [sh, sm] = b.startTime.split(":").map(Number);
    const [eh, em] = b.endTime.split(":").map(Number);
    totalMinutes += (eh * 60 + em) - (sh * 60 + sm);
  }
  return Math.round((totalMinutes / 60) * 10) / 10; // round to 1 decimal
}
