/**
 * Fix duplicate Jeffrey Li / Jeff Li user.
 * 1. Find both users
 * 2. Reassign all FK references from the duplicate to the canonical user
 * 3. Delete the duplicate
 */
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { sql } from "drizzle-orm";

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) { console.error("DATABASE_URL not set"); process.exit(1); }

const conn = await mysql.createConnection(DATABASE_URL);
const db = drizzle(conn);

// 1. Find all Jeff/Jeffrey users
const [rows] = await conn.execute("SELECT id, name, email, role FROM users WHERE name LIKE '%Jeff%' OR email LIKE '%jli%'");
console.log("Found users:", rows);

if (rows.length < 2) {
  console.log("No duplicate found — nothing to do.");
  await conn.end();
  process.exit(0);
}

// Canonical = Jeff Li (jli@gerald.com, admin)
const canonical = rows.find(r => r.email === "jli@gerald.com") || rows.find(r => r.name === "Jeff Li");
const duplicate = rows.find(r => r.id !== canonical.id);

if (!canonical || !duplicate) {
  console.log("Could not identify canonical vs duplicate. Rows:", rows);
  await conn.end();
  process.exit(1);
}

console.log(`Canonical: id=${canonical.id} name="${canonical.name}" email="${canonical.email}"`);
console.log(`Duplicate: id=${duplicate.id} name="${duplicate.name}" email="${duplicate.email}"`);

const dupId = duplicate.id;
const canId = canonical.id;

// 2. Reassign FK references in all tables
const tables = [
  { table: "projects", col: "lead_user_id" },
  { table: "project_assignees", col: "user_id" },
  { table: "project_events", col: "user_id" },
  { table: "deliverables", col: "user_id" },
  { table: "project_deliverables", col: "assigned_user_id" },
  { table: "deliverable_attachments", col: "uploaded_by_user_id" },
  { table: "deliverable_comments", col: "user_id" },
  { table: "notifications", col: "user_id" },
  { table: "schedule_blocks", col: "user_id" },
  { table: "recurring_tasks", col: "user_id" },
  { table: "activity_log", col: "user_id" },
  { table: "goals", col: "user_id" },
  { table: "change_requests", col: "requested_by" },
  { table: "change_requests", col: "reviewed_by" },
  { table: "project_notes", col: "user_id" },
  { table: "saved_views", col: "user_id" },
  { table: "weekly_reflections", col: "user_id" },
  { table: "scratchpad_notes", col: "user_id" },
  { table: "focus_sessions", col: "user_id" },
];

for (const { table, col } of tables) {
  try {
    const [result] = await conn.execute(
      `UPDATE \`${table}\` SET \`${col}\` = ? WHERE \`${col}\` = ?`,
      [canId, dupId]
    );
    if (result.affectedRows > 0) {
      console.log(`  Updated ${result.affectedRows} rows in ${table}.${col}`);
    }
  } catch (e) {
    // Table or column may not exist — skip
    if (!e.message.includes("doesn't exist") && !e.message.includes("Unknown column")) {
      console.warn(`  Warning for ${table}.${col}: ${e.message}`);
    }
  }
}

// Also check project_submissions (approvals) if it exists
for (const { table, col } of [
  { table: "project_submissions", col: "submitted_by" },
  { table: "deliverable_submissions", col: "submitted_by" },
]) {
  try {
    const [result] = await conn.execute(
      `UPDATE \`${table}\` SET \`${col}\` = ? WHERE \`${col}\` = ?`,
      [canId, dupId]
    );
    if (result.affectedRows > 0) {
      console.log(`  Updated ${result.affectedRows} rows in ${table}.${col}`);
    }
  } catch (e) {
    // ignore missing tables
  }
}

// 3. Delete the duplicate
const [del] = await conn.execute("DELETE FROM users WHERE id = ?", [dupId]);
console.log(`Deleted duplicate user id=${dupId}: ${del.affectedRows} row(s) removed`);

await conn.end();
console.log("Done.");
