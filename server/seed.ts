import { getDb } from "./db";
import { users } from "../drizzle/schema";
import { eq } from "drizzle-orm";
import { createHash } from "crypto";

// Simple hash for passwords - using SHA-256
function hashPassword(password: string): string {
  return createHash("sha256").update(password).digest("hex");
}

const SEED_USERS = [
  {
    openId: "gerald-jeff-li",
    name: "Jeff Li",
    email: "jli@gerald.com",
    password: hashPassword("Jeff2026!"),
    role: "admin" as const,
    loginMethod: "email",
  },
  {
    openId: "gerald-chantel-hu",
    name: "Chantel Hu",
    email: "chu@gerald.com",
    password: hashPassword("Chantel2026!"),
    role: "user" as const,
    loginMethod: "email",
  },
  {
    openId: "gerald-greta-ivezaj",
    name: "Greta Ivezaj",
    email: "givezaj@gerald.com",
    password: hashPassword("Greta2026!"),
    role: "user" as const,
    loginMethod: "email",
  },
  {
    openId: "gerald-oliver-bentley",
    name: "Oliver Bentley",
    email: "obentley@gerald.com",
    password: hashPassword("Oliver2026!"),
    role: "user" as const,
    loginMethod: "email",
  },
  {
    openId: "gerald-fred-lotti",
    name: "Fred Lotti",
    email: "flotti@gerald.com",
    password: hashPassword("Fred2026!"),
    role: "admin" as const,
    loginMethod: "email",
  },
  {
    openId: "gerald-tony-chen",
    name: "Tony Chen",
    email: "tchen@gerald.com",
    password: hashPassword("Tony2026!"),
    role: "user" as const,
    loginMethod: "email",
  },
];

export async function seedUsers() {
  const db = await getDb();
  if (!db) {
    console.warn("[Seed] Database not available, skipping seed");
    return;
  }

  for (const userData of SEED_USERS) {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.email, userData.email))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(users).values({
        openId: userData.openId,
        name: userData.name,
        email: userData.email,
        password: userData.password,
        role: userData.role,
        loginMethod: userData.loginMethod,
        lastSignedIn: new Date(),
      });
      console.log(`[Seed] Created user: ${userData.name} (${userData.email})`);
    } else {
      console.log(`[Seed] User already exists: ${userData.name} (${userData.email})`);
    }
  }
}

export { hashPassword };
