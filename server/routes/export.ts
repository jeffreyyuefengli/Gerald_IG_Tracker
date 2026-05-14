import { Express, Request, Response } from "express";
import { getDb } from "../db";
import {
  projects,
  projectAssignees,
  projectDeliverables,
  projectEvents,
  projectNotes,
  scheduleBlocks,
  deliverableComments,
  goals,
  users,
  recurringTasks,
} from "../../drizzle/schema";
import { eq } from "drizzle-orm";
import { sdk } from "../_core/sdk";
import ExcelJS from "exceljs";

// Auth middleware: session cookie or ?apiKey= query param
async function authenticateExport(req: Request, res: Response): Promise<any | null> {
  const db = await getDb();
  if (!db) { res.status(500).json({ error: "Database unavailable" }); return null; }

  // Try session cookie first via sdk
  try {
    const user = await sdk.authenticateRequest(req);
    if (user && user.role === "admin") return user;
  } catch {}

  // Try API key query param (matches user's password hash as a simple API key)
  const apiKey = req.query.apiKey as string;
  if (apiKey) {
    const [user] = await db.select().from(users).where(eq(users.password, apiKey)).limit(1);
    if (user && user.role === "admin") return user;
  }

  res.status(401).json({ error: "Unauthorized. Must be an admin user with valid session or apiKey." });
  return null;
}

async function getAllData() {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const [
    allProjects,
    allDeliverables,
    allAssignees,
    allEvents,
    allNotes,
    allScheduleBlocks,
    allComments,
    allGoals,
    allUsers,
    allRecurringTasks,
  ] = await Promise.all([
    db.select().from(projects),
    db.select().from(projectDeliverables),
    db.select().from(projectAssignees),
    db.select().from(projectEvents),
    db.select().from(projectNotes),
    db.select().from(scheduleBlocks),
    db.select().from(deliverableComments),
    db.select().from(goals),
    db.select({ id: users.id, name: users.name, email: users.email, role: users.role }).from(users),
    db.select().from(recurringTasks),
  ]);

  // Build user lookup
  const userMap = Object.fromEntries(allUsers.map(u => [u.id, u]));

  // Enrich deliverables with user names
  const enrichedDeliverables = allDeliverables.map(d => ({
    ...d,
    assigneeName: d.assignedUserId ? userMap[d.assignedUserId]?.name ?? "" : "",
    assigneeEmail: d.assignedUserId ? userMap[d.assignedUserId]?.email ?? "" : "",
  }));

  // Enrich schedule blocks
  const enrichedBlocks = allScheduleBlocks.map(b => ({
    ...b,
    userName: b.userId ? userMap[b.userId]?.name ?? "" : "",
  }));

  // Enrich comments
  const enrichedComments = allComments.map(c => ({
    ...c,
    userName: c.userId ? userMap[c.userId]?.name ?? "" : "",
  }));

  // Hours summary per analyst
  const hoursSummary = allUsers.filter(u => u.role === "user").map(u => {
    const userDeliverables = allDeliverables.filter(d => d.assignedUserId === u.id);
    const totalHours = userDeliverables.reduce((sum, d) => sum + parseFloat(String(d.hoursSpent || "0")), 0);
    const completedCount = userDeliverables.filter(d => d.status === "Completed").length;
    const totalCount = userDeliverables.length;
    const userBlocks = allScheduleBlocks.filter(b => b.userId === u.id);
    const projectBlocks = userBlocks.filter(b => b.blockType === "project" || !b.blockType);
    const nonProjectBlocks = userBlocks.filter(b => b.blockType === "non_project");
    return {
      analystName: u.name,
      analystEmail: u.email,
      totalDeliverables: totalCount,
      completedDeliverables: completedCount,
      completionRate: totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0,
      totalHoursLogged: totalHours,
      projectScheduleBlocks: projectBlocks.length,
      nonProjectScheduleBlocks: nonProjectBlocks.length,
    };
  });

  return {
    projects: allProjects,
    deliverables: enrichedDeliverables,
    assignees: allAssignees.map(a => ({
      ...a,
      userName: a.userId ? userMap[a.userId]?.name ?? "" : "",
    })),
    timelineEvents: allEvents,
    notes: allNotes.map(n => ({
      ...n,
      userName: n.userId ? userMap[n.userId]?.name ?? "" : "",
    })),
    scheduleBlocks: enrichedBlocks,
    comments: enrichedComments,
    goals: allGoals,
    users: allUsers,
    recurringTasks: allRecurringTasks,
    hoursSummary,
  };
}

async function generateExcel(data: Awaited<ReturnType<typeof getAllData>>): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Gerald Group Investment Team Management System";
  workbook.created = new Date();

  // Helper to add a sheet with auto-width columns
  function addSheet(name: string, rows: any[]) {
    if (rows.length === 0) {
      const ws = workbook.addWorksheet(name);
      ws.addRow(["No data"]);
      return;
    }
    const ws = workbook.addWorksheet(name);
    const headers = Object.keys(rows[0]);
    const headerRow = ws.addRow(headers);
    headerRow.font = { bold: true };
    headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F3864" } };
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };

    for (const row of rows) {
      ws.addRow(headers.map(h => {
        const val = (row as any)[h];
        if (val instanceof Date) return val.toISOString();
        if (val === null || val === undefined) return "";
        return val;
      }));
    }

    // Auto-fit columns
    ws.columns.forEach((col, i) => {
      let maxLen = headers[i].length;
      ws.getColumn(i + 1).eachCell({ includeEmpty: false }, cell => {
        const len = String(cell.value ?? "").length;
        if (len > maxLen) maxLen = len;
      });
      col.width = Math.min(maxLen + 2, 50);
    });
  }

  addSheet("Projects", data.projects.map(p => ({
    ID: p.id,
    Name: p.name,
    Portfolio: p.portfolio,
    Category: p.category,
    Commodity: p.commodity,
    Status: p.status,
    StartDate: p.startDate,
    EndDate: p.endDate,
    StrategicConsideration: p.strategicConsideration,
    Notes: p.strategicConsideration,
    CreatedAt: p.createdAt,
  })));

  addSheet("Deliverables", data.deliverables.map(d => ({
    ID: d.id,
    ProjectID: d.projectId,
    Name: d.name,
    Status: d.status,
    Priority: d.priority,
    Assignee: d.assigneeName,
    AssigneeEmail: d.assigneeEmail,
    Deadline: d.deadline,
    StartDate: d.startDate,
    HoursSpent: d.hoursSpent,

    Notes: d.notes,
    CreatedAt: d.createdAt,
    UpdatedAt: d.updatedAt,
  })));

  addSheet("Schedule Blocks", data.scheduleBlocks.map(b => ({
    ID: b.id,
    User: b.userName,
    Date: b.date,
    StartTime: b.startTime,
    EndTime: b.endTime,
    BlockType: b.blockType,
    ActivityType: b.activityType,
    DeliverableID: b.deliverableId,
    Note: b.note,
  })));

  addSheet("Hours Summary", data.hoursSummary);

  addSheet("Comments", data.comments.map(c => ({
    ID: c.id,
    DeliverableID: c.deliverableId,
    User: c.userName,
    Text: c.text,
    CreatedAt: c.createdAt,
  })));

  addSheet("Project Notes", data.notes.map(n => ({
    ID: n.id,
    ProjectID: n.projectId,
    User: n.userName,
    Content: n.text,
    CreatedAt: n.createdAt,
  })));

  addSheet("Timeline Events", data.timelineEvents.map(e => ({
    ID: e.id,
    ProjectID: e.projectId,
    EventType: e.eventType,
    Description: e.description,
    UserID: e.userId,
    DeliverableID: e.deliverableId,
    CreatedAt: e.createdAt,
  })));

  addSheet("Goals & KPIs", data.goals.map(g => ({
    ID: g.id,
    UserID: g.userId,
    Title: g.title,
    MetricType: g.metricType,
    TargetValue: g.targetValue,
    CurrentValue: g.currentValue,
    Unit: g.unit,
    Quarter: g.quarter,
    Status: g.status,
    CreatedAt: g.createdAt,
  })));

  addSheet("Recurring Tasks", data.recurringTasks.map(r => ({
    ID: r.id,
    UserID: r.userId,
    Name: r.name,
    BlockType: r.blockType,
    Frequency: r.frequency,
    StartTime: r.startTime,
    EndTime: r.endTime,
    ActivityType: r.activityType,
  })));

  addSheet("Team Members", data.users.map(u => ({
    ID: u.id,
    Name: u.name,
    Email: u.email,
    Role: u.role,
  })));

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function registerExportRoutes(app: Express) {
  // JSON API endpoint
  app.get("/api/export", async (req: Request, res: Response) => {
    const user = await authenticateExport(req, res);
    if (!user) return;

    try {
      const data = await getAllData();
      res.json({
        exportedAt: new Date().toISOString(),
        exportedBy: user.name,
        ...data,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Excel download endpoint
  app.get("/api/export/excel", async (req: Request, res: Response) => {
    const user = await authenticateExport(req, res);
    if (!user) return;

    try {
      const data = await getAllData();
      const buffer = await generateExcel(data);

      const filename = `Gerald_Group_Export_${new Date().toISOString().slice(0, 10)}.xlsx`;
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.send(buffer);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });
}
