/**
 * Backfill leadUserId for all projects that have a text `lead` field
 * but no `leadUserId` set yet.
 *
 * Mapping rules (case-insensitive, partial match):
 *   "chantel" → id 2 (Chantel Hu)
 *   "greta"   → id 3 (Greta Ivezaj)
 *   "oliver"  → id 4 (Oliver Bentley)
 *   "jeff"    → id 1 (Jeff Li)
 */
import { createConnection } from "mysql2/promise";
import { config } from "dotenv";
config();

const url = process.env.DATABASE_URL;
if (!url) { console.error("No DATABASE_URL"); process.exit(1); }

const conn = await createConnection(url);

// Fetch all projects with a text lead but no leadUserId
const [rows] = await conn.execute(
  "SELECT id, name, `lead`, `leadUserId` FROM projects WHERE `lead` IS NOT NULL AND `lead` != ''"
);

console.log(`Found ${rows.length} projects with a text lead field`);

// Name → user ID mapping
const nameMap = [
  { pattern: /chantel/i, userId: 2, displayName: "Chantel Hu" },
  { pattern: /greta/i,   userId: 3, displayName: "Greta Ivezaj" },
  { pattern: /oliver/i,  userId: 4, displayName: "Oliver Bentley" },
  { pattern: /jeff/i,    userId: 1, displayName: "Jeff Li" },
];

let updated = 0;
let skipped = 0;

for (const row of rows) {
  const leadText = row.lead ?? "";
  let matched = null;

  // Find the first name that appears in the lead text
  for (const entry of nameMap) {
    if (entry.pattern.test(leadText)) {
      matched = entry;
      break;
    }
  }

  if (!matched) {
    console.log(`  SKIP  [id=${row.id}] "${row.name}" — lead="${leadText}" (no match)`);
    skipped++;
    continue;
  }

  // If leadUserId already set to the same value, skip
  if (row.leadUserId === matched.userId) {
    skipped++;
    continue;
  }

  await conn.execute(
    "UPDATE projects SET `leadUserId` = ? WHERE id = ?",
    [matched.userId, row.id]
  );
  console.log(`  SET   [id=${row.id}] "${row.name}" — lead="${leadText}" → userId=${matched.userId} (${matched.displayName})`);
  updated++;
}

console.log(`\nDone. Updated: ${updated}, Skipped/unmatched: ${skipped}`);

// Verify
const [check] = await conn.execute(
  "SELECT `leadUserId`, COUNT(*) as cnt FROM projects GROUP BY `leadUserId`"
);
console.log("\nleadUserId distribution after backfill:");
console.table(check);

await conn.end();
