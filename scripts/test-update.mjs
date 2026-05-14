import { createConnection } from "mysql2/promise";
import { config } from "dotenv";
config();

const url = process.env.DATABASE_URL;
const conn = await createConnection(url);

// Get the first project
const [projects] = await conn.execute("SELECT id, name, `leadUserId` FROM projects LIMIT 1");
const project = projects[0];
console.log("Project before update:", project);

// Simulate what the update mutation does: set leadUserId = 2 (Chantel)
await conn.execute("UPDATE projects SET `leadUserId` = ? WHERE id = ?", [2, project.id]);
console.log("Updated leadUserId to 2 (Chantel) for project id:", project.id);

// Verify
const [after] = await conn.execute("SELECT id, name, `leadUserId`, `lead` FROM projects WHERE id = ?", [project.id]);
console.log("Project after update:", after[0]);

// Now test the getProjectsByUser query
const chantelId = 2;
const [leadProjects] = await conn.execute(
  "SELECT id, name, `leadUserId` FROM projects WHERE `leadUserId` = ?", [chantelId]
);
console.log(`\nProjects where Chantel (id=${chantelId}) is lead:`, leadProjects);

// Reset
await conn.execute("UPDATE projects SET `leadUserId` = NULL WHERE id = ?", [project.id]);
console.log("\nReset leadUserId back to NULL");

await conn.end();
