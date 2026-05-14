import { drizzle } from "drizzle-orm/mysql2";
import { createConnection } from "mysql2/promise";
import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { projects } from "../drizzle/schema.ts";

config();

const url = process.env.DATABASE_URL!;
const conn = await createConnection(url);
const db = drizzle(conn);

// Get first project
const [project] = await db.select({ id: projects.id, name: projects.name, leadUserId: projects.leadUserId }).from(projects).limit(1);
console.log("Before:", project);

// Try to update via Drizzle
try {
  await db.update(projects).set({ leadUserId: 2 }).where(eq(projects.id, project.id));
  console.log("Drizzle update executed (no error)");
} catch (e: any) {
  console.error("Drizzle update FAILED:", e.message);
  console.error("SQL:", e.sql);
}

// Verify via raw SQL
const [rows] = await conn.execute("SELECT id, `leadUserId`, `lead` FROM projects WHERE id = ?", [project.id]);
console.log("After (raw SQL):", (rows as any[])[0]);

// Reset
await conn.execute("UPDATE projects SET `leadUserId` = NULL WHERE id = ?", [project.id]);
await conn.end();
