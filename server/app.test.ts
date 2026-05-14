import { describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import { COOKIE_NAME } from "../shared/const";
import type { TrpcContext } from "./_core/context";
import { createHash } from "crypto";

function hashPassword(password: string): string {
  return createHash("sha256").update(password).digest("hex");
}

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function createMockContext(user: AuthenticatedUser | null = null): { ctx: TrpcContext; cookies: Record<string, any> } {
  const cookies: Record<string, any> = {};

  const ctx: TrpcContext = {
    user,
    req: {
      protocol: "https",
      headers: {},
    } as TrpcContext["req"],
    res: {
      clearCookie: (name: string, options: Record<string, unknown>) => {
        cookies[name] = { cleared: true, options };
      },
      cookie: (name: string, value: string, options: Record<string, unknown>) => {
        cookies[name] = { value, options };
      },
    } as any,
  };

  return { ctx, cookies };
}

function createTestUser(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: 1,
    openId: "gerald-jeff-li",
    email: "jli@gerald.com",
    name: "Jeff Li",
    loginMethod: "email",
    role: "admin",
    password: hashPassword("Jeff2026!"),
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
    ...overrides,
  };
}

describe("auth.me", () => {
  it("returns null when no user is authenticated", async () => {
    const { ctx } = createMockContext(null);
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.me();
    expect(result).toBeNull();
  });

  it("returns user data when authenticated", async () => {
    const user = createTestUser();
    const { ctx } = createMockContext(user);
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.me();
    expect(result).not.toBeNull();
    expect(result?.name).toBe("Jeff Li");
    expect(result?.role).toBe("admin");
  });
});

describe("auth.logout", () => {
  it("clears the session cookie and reports success", async () => {
    const user = createTestUser();
    const { ctx, cookies } = createMockContext(user);
    const caller = appRouter.createCaller(ctx);

    const result = await caller.auth.logout();

    expect(result).toEqual({ success: true });
    expect(cookies[COOKIE_NAME]).toBeDefined();
    expect(cookies[COOKIE_NAME].cleared).toBe(true);
  });
});

describe("auth.changePassword", () => {
  it("rejects when not authenticated", async () => {
    const { ctx } = createMockContext(null);
    const caller = appRouter.createCaller(ctx);

    await expect(
      caller.auth.changePassword({ currentPassword: "old", newPassword: "newpass123" })
    ).rejects.toThrow();
  });
});

describe("deliverables.submit", () => {
  it("rejects when not authenticated", async () => {
    const { ctx } = createMockContext(null);
    const caller = appRouter.createCaller(ctx);

    await expect(
      caller.deliverables.submit({
        submissionDate: "2026-05-05",
        items: [{ name: "Test", status: "In Progress", deadline: null, hoursSpent: 2, notes: null }],
      })
    ).rejects.toThrow();
  });

  it("validates input - requires at least one item", async () => {
    const user = createTestUser({ role: "user", id: 2 });
    const { ctx } = createMockContext(user);
    const caller = appRouter.createCaller(ctx);

    await expect(
      caller.deliverables.submit({
        submissionDate: "2026-05-05",
        items: [],
      })
    ).rejects.toThrow();
  });

  it("validates input - requires deliverable name", async () => {
    const user = createTestUser({ role: "user", id: 2 });
    const { ctx } = createMockContext(user);
    const caller = appRouter.createCaller(ctx);

    await expect(
      caller.deliverables.submit({
        submissionDate: "2026-05-05",
        items: [{ name: "", status: "In Progress", deadline: null, hoursSpent: 2, notes: null }],
      })
    ).rejects.toThrow();
  });

  it("validates status enum values", async () => {
    const user = createTestUser({ role: "user", id: 2 });
    const { ctx } = createMockContext(user);
    const caller = appRouter.createCaller(ctx);

    await expect(
      caller.deliverables.submit({
        submissionDate: "2026-05-05",
        items: [{ name: "Test", status: "Invalid" as any, deadline: null, hoursSpent: 2, notes: null }],
      })
    ).rejects.toThrow();
  });
});

describe("deliverables.myHistory", () => {
  it("rejects when not authenticated", async () => {
    const { ctx } = createMockContext(null);
    const caller = appRouter.createCaller(ctx);

    await expect(caller.deliverables.myHistory()).rejects.toThrow();
  });
});

describe("manager routes", () => {
  it("rejects non-admin users from allDeliverables", async () => {
    const user = createTestUser({ role: "user", id: 2 });
    const { ctx } = createMockContext(user);
    const caller = appRouter.createCaller(ctx);

    await expect(caller.manager.allDeliverables()).rejects.toThrow();
  });

  it("rejects non-admin users from stats", async () => {
    const user = createTestUser({ role: "user", id: 2 });
    const { ctx } = createMockContext(user);
    const caller = appRouter.createCaller(ctx);

    await expect(caller.manager.stats()).rejects.toThrow();
  });

  it("rejects non-admin users from analysts list", async () => {
    const user = createTestUser({ role: "user", id: 2 });
    const { ctx } = createMockContext(user);
    const caller = appRouter.createCaller(ctx);

    await expect(caller.manager.analysts()).rejects.toThrow();
  });

  it("rejects unauthenticated users from manager routes", async () => {
    const { ctx } = createMockContext(null);
    const caller = appRouter.createCaller(ctx);

    await expect(caller.manager.allDeliverables()).rejects.toThrow();
    await expect(caller.manager.stats()).rejects.toThrow();
    await expect(caller.manager.analysts()).rejects.toThrow();
  });
});

describe("password hashing", () => {
  it("produces consistent hashes", () => {
    const hash1 = hashPassword("Jeff2026!");
    const hash2 = hashPassword("Jeff2026!");
    expect(hash1).toBe(hash2);
  });

  it("produces different hashes for different passwords", () => {
    const hash1 = hashPassword("Jeff2026!");
    const hash2 = hashPassword("Chantel2026!");
    expect(hash1).not.toBe(hash2);
  });
});
