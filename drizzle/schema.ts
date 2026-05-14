import { boolean, int, mysqlEnum, mysqlTable, text, timestamp, varchar, decimal } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }).unique(),
  password: varchar("password", { length: 255 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
  /** Encrypted personal OpenAI API key — optional, falls back to system key */
  openaiApiKey: varchar("openaiApiKey", { length: 512 }),
  /** User's preferred timezone (IANA tz name, e.g. 'America/New_York') */
  timezone: varchar("timezone", { length: 64 }).default("UTC"),
});

export const deliverables = mysqlTable("deliverables", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  submissionDate: timestamp("submissionDate").notNull(),
  name: text("name").notNull(),
  status: mysqlEnum("status", ["In Progress", "Completed", "Blocked"]).notNull(),
  deadline: timestamp("deadline"),
  hoursSpent: decimal("hoursSpent", { precision: 5, scale: 1 }).notNull(),
  notes: text("notes"),
  submittedAt: timestamp("submittedAt").defaultNow().notNull(),
});

/**
 * Projects represent work items / deals tracked across the team.
 * Each project maps to a row in the Senior Management Action Map.
 */
export const projects = mysqlTable("projects", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 512 }).notNull(),
  portfolio: mysqlEnum("portfolio", ["Marampa", "Soremi", "Investment/STF", "Gerald Other"]).notNull(),
  category: varchar("category", { length: 255 }),
  commodity: varchar("commodity", { length: 255 }),
  status: mysqlEnum("status", ["Active", "Hold", "Closed"]).default("Active").notNull(),
  startDate: varchar("startDate", { length: 20 }),
  endDate: varchar("endDate", { length: 20 }),
  strategicConsideration: varchar("strategicConsideration", { length: 255 }),
  /** Who requested / originated this work */
  fromField: varchar("fromField", { length: 255 }),
  /** Who the output/deliverable is for */
  toField: varchar("toField", { length: 255 }),
  /** Nature/type of work */
  typeField: varchar("typeField", { length: 255 }),
  lead: varchar("lead", { length: 255 }),
  /** Priority level of the project */
  priority: mysqlEnum("priority", ["Critical", "High", "Medium", "Low"]).default("Medium").notNull(),
  /** FK to users.id — the primary person responsible for this project */
  leadUserId: int("leadUserId"),
  /** Free-form notes from the "Past week" column */
  pastWeekNotes: text("pastWeekNotes"),
  /** Free-form notes from the "Next week" column */
  nextWeekNotes: text("nextWeekNotes"),
  /** Additional context or description */
  description: text("description"),
  /** Approval workflow: approved | pending | rejected */
  approvalStatus: mysqlEnum("approvalStatus", ["approved", "pending", "rejected"]).default("approved").notNull(),
  /** Reason for rejection (set by manager when rejecting) */
  rejectionReason: text("rejectionReason"),
  /** User who submitted for approval */
  submittedBy: int("submittedBy"),
  /** Closure request: pending | approved | rejected | null */
  closureRequestStatus: mysqlEnum("closureRequestStatus", ["pending", "approved", "rejected"]),
  /** User who requested closure */
  closureRequestedBy: int("closureRequestedBy"),
  /** Reason analyst gave for closure request */
  closureReason: text("closureReason"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  createdBy: int("createdBy"),
});

/**
 * Links users (analysts) to projects they are assigned to.
 */
export const projectAssignees = mysqlTable("project_assignees", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  userId: int("userId").notNull(),
  role: varchar("role", { length: 64 }).default("member"),
});

/**
 * Individual deliverable tasks within a project.
 * Can be assigned to a specific analyst.
 */
export const projectDeliverables = mysqlTable("project_deliverables", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  name: text("name").notNull(),
  status: mysqlEnum("status", ["Not Started", "In Progress", "Completed", "Blocked"]).default("Not Started").notNull(),
  deadline: varchar("deadline", { length: 20 }),
  /** Date the analyst started working on this deliverable */
  startDate: varchar("startDate", { length: 20 }),
  assignedUserId: int("assignedUserId"),
  hoursSpent: decimal("hoursSpent", { precision: 5, scale: 1 }).default("0"),
  /** AI-estimated hours for this deliverable (set by manager via LLM) */
  aiEstimatedHours: decimal("aiEstimatedHours", { precision: 5, scale: 1 }),
  notes: text("notes"),
  /** Priority level of the deliverable (set by manager/lead only) */
  priority: mysqlEnum("priority", ["Critical", "High", "Medium", "Low"]).default("Medium").notNull(),
  sortOrder: int("sortOrder").default(0),
  /** Approval workflow: approved | pending | rejected */
  approvalStatus: mysqlEnum("approvalStatus", ["approved", "pending", "rejected"]).default("approved").notNull(),
  /** Reason for rejection (set by manager when rejecting) */
  rejectionReason: text("rejectionReason"),
  /** User who submitted for approval */
  submittedBy: int("submittedBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

/**
 * Audit log of events on a project — used to power the timeline view.
 */
export const projectEvents = mysqlTable("project_events", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  /** Type of event for icon/color selection */
  eventType: mysqlEnum("eventType", [
    "project_initiated",
    "deliverable_added",
    "status_changed",
    "deliverable_completed",
    "deliverable_deleted",
    "note_added",
    "project_updated",
    "assignee_added",
  ]).notNull(),
  /** Human-readable description of the event */
  description: text("description").notNull(),
  /** User who triggered the event (nullable for system events) */
  userId: int("userId"),
  /** Optional reference to a project deliverable */
  deliverableId: int("deliverableId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

/**
 * File attachments uploaded as proof/evidence for project deliverables.
 */
export const deliverableAttachments = mysqlTable("deliverable_attachments", {
  id: int("id").autoincrement().primaryKey(),
  deliverableId: int("deliverableId").notNull(),
  uploadedByUserId: int("uploadedByUserId").notNull(),
  filename: varchar("filename", { length: 512 }).notNull(),
  mimeType: varchar("mimeType", { length: 255 }).notNull(),
  fileKey: varchar("fileKey", { length: 1024 }).notNull(),
  fileSize: int("fileSize").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

/**
 * Comments / review thread on a project deliverable.
 */
export const deliverableComments = mysqlTable("deliverable_comments", {
  id: int("id").autoincrement().primaryKey(),
  deliverableId: int("deliverableId").notNull(),
  userId: int("userId").notNull(),
  text: text("text").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

/**
 * In-app notifications for users.
 */
export const notifications = mysqlTable("notifications", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  type: varchar("type", { length: 64 }).notNull(),
  title: varchar("title", { length: 512 }).notNull(),
  message: text("message"),
  /** Reference to the deliverable this notification is about */
  deliverableId: int("deliverableId"),
  isRead: int("isRead").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Deliverable = typeof deliverables.$inferSelect;
export type InsertDeliverable = typeof deliverables.$inferInsert;
export type Project = typeof projects.$inferSelect;
export type InsertProject = typeof projects.$inferInsert;
export type ProjectAssignee = typeof projectAssignees.$inferSelect;
export type ProjectDeliverable = typeof projectDeliverables.$inferSelect;
export type InsertProjectDeliverable = typeof projectDeliverables.$inferInsert;
export type ProjectEvent = typeof projectEvents.$inferSelect;
export type InsertProjectEvent = typeof projectEvents.$inferInsert;
export type DeliverableComment = typeof deliverableComments.$inferSelect;
export type InsertDeliverableComment = typeof deliverableComments.$inferInsert;
/**
 * Schedule time blocks — analysts allocate time to deliverables on specific days.
 */
export const scheduleBlocks = mysqlTable("schedule_blocks", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  /** Null for non-project activity blocks */
  deliverableId: int("deliverableId"),
  /** 'project' = linked to a deliverable; 'routine' = recurring productive activity; 'other' = admin/overhead */
  blockType: varchar("blockType", { length: 20 }).notNull().default("project"),
  /**
   * For 'other' blocks: compliance_training | skill_development | hr_admin |
   * internal_meetings | pto_sick | other
   */
  activityType: varchar("activityType", { length: 50 }),
  /** Free-text description (used when activityType = 'other') */
  activityNote: text("activityNote"),
  /** Date of the block in YYYY-MM-DD format */
  date: varchar("date", { length: 10 }).notNull(),
  /** Start time in HH:MM 24h format */
  startTime: varchar("startTime", { length: 5 }).notNull(),
  /** End time in HH:MM 24h format */
  endTime: varchar("endTime", { length: 5 }).notNull(),
  note: text("note"),
  /** For 'meeting' blocks: optional project tag so meeting hours count toward a project */
  meetingProjectId: int("meetingProjectId"),
  /** For 'meeting' blocks: optional deliverable tag so meeting hours appear on deliverable detail */
  meetingDeliverableId: int("meetingDeliverableId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = typeof notifications.$inferInsert;
export type ScheduleBlock = typeof scheduleBlocks.$inferSelect;
export type InsertScheduleBlock = typeof scheduleBlocks.$inferInsert;

/**
 * Recurring task rules — defines a repeating schedule block pattern.
 * frequency: daily | weekly | biweekly | monthly | custom
 * customDays: JSON array of day numbers (0=Sun,1=Mon,...6=Sat) used when frequency='custom'
 */
export const recurringTasks = mysqlTable("recurring_tasks", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  blockType: varchar("blockType", { length: 20 }).notNull().default("routine"),
  deliverableId: int("deliverableId"),
  activityType: varchar("activityType", { length: 50 }),
  activityNote: text("activityNote"),
  startTime: varchar("startTime", { length: 5 }).notNull(),
  endTime: varchar("endTime", { length: 5 }).notNull(),
  /** daily | weekly | biweekly | monthly | custom */
  frequency: varchar("frequency", { length: 20 }).notNull(),
  /** JSON array of day numbers for custom frequency, e.g. [1,3] = Mon+Wed */
  customDays: text("customDays"),
  /** YYYY-MM-DD — when the recurrence starts */
  startDate: varchar("startDate", { length: 10 }).notNull(),
  /** YYYY-MM-DD — optional end date for the recurrence */
  endDate: varchar("endDate", { length: 10 }),
  isPaused: boolean("isPaused").notNull().default(false),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

/**
 * Exceptions to a recurring task rule — skip or override a single occurrence.
 * type: 'skip' = don't show this date; 'override' = show with different time/note
 */
export const recurringTaskExceptions = mysqlTable("recurring_task_exceptions", {
  id: int("id").autoincrement().primaryKey(),
  recurringTaskId: int("recurringTaskId").notNull(),
  /** YYYY-MM-DD of the occurrence being modified */
  exceptionDate: varchar("exceptionDate", { length: 10 }).notNull(),
  /** 'skip' = hide this occurrence; 'override' = show with different values */
  type: varchar("type", { length: 10 }).notNull().default("skip"),
  overrideStartTime: varchar("overrideStartTime", { length: 5 }),
  overrideEndTime: varchar("overrideEndTime", { length: 5 }),
  overrideNote: text("overrideNote"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type RecurringTask = typeof recurringTasks.$inferSelect;
export type InsertRecurringTask = typeof recurringTasks.$inferInsert;
export type RecurringTaskException = typeof recurringTaskExceptions.$inferSelect;
export type InsertRecurringTaskException = typeof recurringTaskExceptions.$inferInsert;

/**
 * Append-only project notes — each entry is a new timestamped note.
 * Replaces the overwrite-style pastWeekNotes / nextWeekNotes fields.
 */
export const projectNotes = mysqlTable("project_notes", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  userId: int("userId").notNull(),
  text: text("text").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ProjectNote = typeof projectNotes.$inferSelect;
export type InsertProjectNote = typeof projectNotes.$inferInsert;

/**
 * Task dependencies — a deliverable can depend on another deliverable.
 */
export const deliverableDependencies = mysqlTable("deliverable_dependencies", {
  id: int("id").autoincrement().primaryKey(),
  deliverableId: int("deliverableId").notNull(),
  dependsOnId: int("dependsOnId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type DeliverableDependency = typeof deliverableDependencies.$inferSelect;

/**
 * Deliverable templates — reusable sets of deliverables for quick project setup.
 */
export const deliverableTemplates = mysqlTable("deliverable_templates", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  createdByUserId: int("createdByUserId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const deliverableTemplateItems = mysqlTable("deliverable_template_items", {
  id: int("id").autoincrement().primaryKey(),
  templateId: int("templateId").notNull(),
  name: varchar("name", { length: 512 }).notNull(),
  /** Default estimated hours */
  estimatedHours: decimal("estimatedHours", { precision: 5, scale: 1 }).default("0"),
  /** Relative deadline in days from start date (e.g. 3 = Day 3) */
  relativeDays: int("relativeDays").default(7),
  sortOrder: int("sortOrder").default(0),
});

export type DeliverableTemplate = typeof deliverableTemplates.$inferSelect;
export type DeliverableTemplateItem = typeof deliverableTemplateItems.$inferSelect;

/**
 * Activity log / audit trail — tracks all user actions.
 */
export const activityLog = mysqlTable("activity_log", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  action: varchar("action", { length: 100 }).notNull(),
  entityType: varchar("entityType", { length: 50 }),
  entityId: int("entityId"),
  entityName: varchar("entityName", { length: 512 }),
  details: text("details"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ActivityLogEntry = typeof activityLog.$inferSelect;

/**
 * Weekly digest reports — auto-generated every Monday.
 */
export const weeklyDigests = mysqlTable("weekly_digests", {
  id: int("id").autoincrement().primaryKey(),
  weekStartDate: varchar("weekStartDate", { length: 10 }).notNull(),
  weekEndDate: varchar("weekEndDate", { length: 10 }).notNull(),
  htmlContent: text("htmlContent").notNull(),
  aiCommentary: text("aiCommentary"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type WeeklyDigest = typeof weeklyDigests.$inferSelect;

/**
 * Goals / KPI tracking — quarterly targets per analyst.
 */
export const goals = mysqlTable("goals", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  title: varchar("title", { length: 512 }).notNull(),
  /** Type of metric: deliverables_on_time | utilization | response_time | custom */
  metricType: varchar("metricType", { length: 50 }).notNull(),
  /** Target value (e.g. 15 deliverables, 80 for 80%, 2 for 2 hours) */
  targetValue: decimal("targetValue", { precision: 8, scale: 2 }).notNull(),
  /** Current computed value */
  currentValue: decimal("currentValue", { precision: 8, scale: 2 }).default("0"),
  /** Unit label for display (e.g. 'deliverables', '%', 'hours') */
  unit: varchar("unit", { length: 30 }).default(""),
  /** Quarter identifier, e.g. '2026-Q2' */
  quarter: varchar("quarter", { length: 10 }).notNull(),
  /** on_track | at_risk | off_track */
  status: varchar("status", { length: 20 }).default("on_track"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Goal = typeof goals.$inferSelect;

/**
 * Personal scratchpad / notes per deliverable — rich-text content.
 */
export const deliverableScratchpads = mysqlTable("deliverable_scratchpads", {
  id: int("id").autoincrement().primaryKey(),
  deliverableId: int("deliverableId").notNull(),
  userId: int("userId").notNull(),
  content: text("content"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type DeliverableScratchpad = typeof deliverableScratchpads.$inferSelect;

/**
 * Saved filter views for the My Tasks page.
 */
export const savedViews = mysqlTable("saved_views", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  /** JSON-encoded filter config: { statusFilter, portfolio, priority, duePeriod, search } */
  filterConfig: text("filterConfig").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type SavedView = typeof savedViews.$inferSelect;

/**
 * Weekly reflection entries — analyst submits Friday, visible to analyst + manager.
 */
export const weeklyReflections = mysqlTable("weekly_reflections", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  /** YYYY-MM-DD of the Friday this reflection covers */
  weekEndDate: varchar("weekEndDate", { length: 10 }).notNull(),
  wentWell: text("wentWell"),
  blocked: text("blocked"),
  needFromManager: text("needFromManager"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type WeeklyReflection = typeof weeklyReflections.$inferSelect;

/**
 * AI-generated sub-tasks for a deliverable (task breakdown).
 */
export const deliverableSubtasks = mysqlTable("deliverable_subtasks", {
  id: int("id").autoincrement().primaryKey(),
  deliverableId: int("deliverableId").notNull(),
  name: varchar("name", { length: 512 }).notNull(),
  estimatedHours: decimal("estimatedHours", { precision: 5, scale: 1 }).default("0"),
  isCompleted: boolean("isCompleted").notNull().default(false),
  sortOrder: int("sortOrder").default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type DeliverableSubtask = typeof deliverableSubtasks.$inferSelect;

/**
 * Done-for-today summaries — auto-generated end-of-day reports.
 */
export const dailySummaries = mysqlTable("daily_summaries", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  /** YYYY-MM-DD */
  date: varchar("date", { length: 10 }).notNull(),
  summary: text("summary").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type DailySummary = typeof dailySummaries.$inferSelect;

/** Change requests: analysts propose status changes or deletions, managers approve/reject */
export const changeRequests = mysqlTable("change_requests", {
  id: int("id").autoincrement().primaryKey(),
  /** "status_change" | "deletion" */
  requestType: mysqlEnum("requestType", ["status_change", "deletion"]).notNull(),
  /** "project" | "deliverable" */
  targetType: mysqlEnum("targetType", ["project", "deliverable"]).notNull(),
  targetId: int("targetId").notNull(),
  /** For status_change: the proposed new status */
  proposedStatus: varchar("proposedStatus", { length: 50 }),
  /** Reason/justification from the analyst */
  reason: text("reason"),
  /** pending | approved | rejected | withdrawn */
  status: mysqlEnum("status", ["pending", "approved", "rejected", "withdrawn"]).default("pending").notNull(),
  /** Manager's rejection reason */
  rejectionReason: text("rejectionReason"),
  requestedBy: int("requestedBy").notNull(),
  reviewedBy: int("reviewedBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type InsertChangeRequest = typeof changeRequests.$inferInsert;
