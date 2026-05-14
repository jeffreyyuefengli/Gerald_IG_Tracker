import { createConnection } from "mysql2/promise";
import { config } from "dotenv";
config();

const url = process.env.DATABASE_URL;
if (!url) { console.error("No DATABASE_URL"); process.exit(1); }

const conn = await createConnection(url);

// 1. Check all users
const [users] = await conn.execute("SELECT id, name, email, role FROM users ORDER BY id");
console.log("\n=== USERS ===");
console.table(users);

// 2. Check actual column names in projects table
const [cols] = await conn.execute("SHOW COLUMNS FROM projects");
console.log("\n=== PROJECTS TABLE COLUMNS ===");
cols.forEach(c => console.log(`  ${c.Field} (${c.Type}) ${c.Null === 'YES' ? 'nullable' : 'NOT NULL'}`));

// 3. Check projects with leadUserId set (backtick-quote reserved words)
const [projects] = await conn.execute(
  "SELECT id, name, `leadUserId`, `lead` FROM projects WHERE `leadUserId` IS NOT NULL LIMIT 20"
);
console.log("\n=== PROJECTS WITH leadUserId SET ===");
console.table(projects);

// 4. Check project_assignees
const [assignees] = await conn.execute(
  "SELECT pa.projectId, pa.userId, u.name, p.name as projectName FROM project_assignees pa JOIN users u ON pa.userId = u.id JOIN projects p ON pa.projectId = p.id LIMIT 20"
);
console.log("\n=== PROJECT ASSIGNEES ===");
console.table(assignees);

// 5. Simulate getProjectsByUser for Chantel
const chantelId = 2; // from users table above
const [leadProjects] = await conn.execute(
  "SELECT id, name, `leadUserId`, `lead` FROM projects WHERE `leadUserId` = ?", [chantelId]
);
console.log(`\n=== PROJECTS WHERE Chantel (id=${chantelId}) IS LEAD ===`);
console.table(leadProjects);

const [assigneeProjects] = await conn.execute(
  "SELECT p.id, p.name FROM projects p JOIN project_assignees pa ON p.id = pa.projectId WHERE pa.userId = ?", [chantelId]
);
console.log(`\n=== PROJECTS WHERE Chantel (id=${chantelId}) IS ASSIGNEE ===`);
console.table(assigneeProjects);

await conn.end();
