import { z } from "zod";
import { router, protectedProcedure } from "../_core/trpc";
import { TRPCError } from "@trpc/server";
import * as dbHelpers from "../db";
import { projectNotes, projects, projectEvents, users } from "../../drizzle/schema";
import { eq, desc } from "drizzle-orm";
import { logActivity } from "./activityLog";

// Use the raw drizzle client from db.ts
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

async function getDb() {
  const conn = await mysql.createConnection(process.env.DATABASE_URL!);
  return drizzle(conn);
}

export const projectNotesRouter = router({
  /** List all notes for a project, newest first */
  list: protectedProcedure
    .input(z.object({ projectId: z.number() }))
    .query(async ({ input }) => {
      const db = await getDb();
      const notes = await db
        .select({
          id: projectNotes.id,
          projectId: projectNotes.projectId,
          userId: projectNotes.userId,
          text: projectNotes.text,
          createdAt: projectNotes.createdAt,
        })
        .from(projectNotes)
        .where(eq(projectNotes.projectId, input.projectId))
        .orderBy(desc(projectNotes.createdAt));

      const userRows = await db.select({ id: users.id, name: users.name }).from(users);
      const userMap = Object.fromEntries(userRows.map((u: { id: number; name: string | null }) => [u.id, u.name ?? "Unknown"]));

      return notes.map((n: typeof notes[0]) => ({
        ...n,
        authorName: (userMap[n.userId] as string) ?? "Unknown",
      }));
    }),

  /** Add a new note — manager or project lead only */
  add: protectedProcedure
    .input(z.object({
      projectId: z.number(),
      text: z.string().min(1).max(5000),
    }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();

      const [project] = await db
        .select({ id: projects.id, leadUserId: projects.leadUserId, name: projects.name })
        .from(projects)
        .where(eq(projects.id, input.projectId))
        .limit(1);
      if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });

      const isAdmin = ctx.user.role === "admin";
      const isLead = project.leadUserId === ctx.user.id;
      if (!isAdmin && !isLead) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Only the manager or project lead can add notes" });
      }

      await db.insert(projectNotes).values({
        projectId: input.projectId,
        userId: ctx.user.id,
        text: input.text,
      });

      // Log a note_added timeline event
      await db.insert(projectEvents).values({
        projectId: input.projectId,
        eventType: "note_added",
        description: `Note added by ${ctx.user.name ?? "a team member"}`,
        userId: ctx.user.id,
      });

      await logActivity(ctx.user.id, "note_added", "project", input.projectId, project.name, input.text.slice(0, 100));

      // Project-wide notification: notify all project members except the author
      const projectMembers = await dbHelpers.getProjectAssignees(input.projectId);
      const allUsers = await dbHelpers.getAllUsers();
      const recipientIds = new Set<number>();
      if (project.leadUserId) recipientIds.add(project.leadUserId);
      projectMembers.forEach(m => recipientIds.add(m.userId));
      allUsers.filter(u => u.role === "admin").forEach(a => recipientIds.add(a.id));
      recipientIds.delete(ctx.user.id);

      const authorName = ctx.user.name ?? "Someone";
      for (const uid of Array.from(recipientIds)) {
        await dbHelpers.createNotification({
          userId: uid,
          type: "note",
          title: `${authorName} added a note on "${project.name}"`,
          message: input.text.slice(0, 200),
        });
      }

      return { success: true };
    }),

  /** Delete a note — manager only */
  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") {
        throw new TRPCError({ code: "FORBIDDEN", message: "Only the manager can delete notes" });
      }
      const db = await getDb();
      await db.delete(projectNotes).where(eq(projectNotes.id, input.id));
      return { success: true };
    }),
});
