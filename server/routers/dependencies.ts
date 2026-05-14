import { z } from "zod";
import { eq, and } from "drizzle-orm";
import { protectedProcedure, adminProcedure, router } from "../_core/trpc";
import { deliverableDependencies, projectDeliverables } from "../../drizzle/schema";
import * as db from "../db";
import { TRPCError } from "@trpc/server";

export const dependenciesRouter = router({
  /** Get dependencies for a deliverable */
  getForDeliverable: protectedProcedure
    .input(z.object({ deliverableId: z.number().positive() }))
    .query(async ({ input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) return [];
      const deps = await dbConn
        .select()
        .from(deliverableDependencies)
        .where(eq(deliverableDependencies.deliverableId, input.deliverableId));

      // Enrich with predecessor info
      const allDeliverables = await dbConn.select().from(projectDeliverables);
      const delivMap = new Map(allDeliverables.map((d: any) => [d.id, d]));

      return deps.map((dep: any) => {
        const predecessor = delivMap.get(dep.dependsOnId);
        return {
          id: dep.id,
          dependsOnId: dep.dependsOnId,
          dependsOnName: predecessor?.name ?? "Unknown",
          dependsOnStatus: predecessor?.status ?? "Unknown",
          isBlocking: predecessor?.status !== "Completed",
        };
      });
    }),

  /** Get all dependencies for a project (for chain visualization) */
  getForProject: protectedProcedure
    .input(z.object({ projectId: z.number().positive() }))
    .query(async ({ input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) return { deliverables: [], dependencies: [] };

      const deliverables = await dbConn
        .select()
        .from(projectDeliverables)
        .where(eq(projectDeliverables.projectId, input.projectId));

      const delivIds = deliverables.map((d: any) => d.id);
      if (delivIds.length === 0) return { deliverables: [], dependencies: [] };

      const allDeps = await dbConn.select().from(deliverableDependencies);
      const projectDeps = allDeps.filter(
        (dep: any) => delivIds.includes(dep.deliverableId) || delivIds.includes(dep.dependsOnId)
      );

      return {
        deliverables: deliverables.map((d: any) => ({
          id: d.id,
          name: d.name,
          status: d.status,
        })),
        dependencies: projectDeps.map((dep: any) => ({
          id: dep.id,
          deliverableId: dep.deliverableId,
          dependsOnId: dep.dependsOnId,
        })),
      };
    }),

  /** Add a dependency */
  add: protectedProcedure
    .input(
      z.object({
        deliverableId: z.number().positive(),
        dependsOnId: z.number().positive(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      if (input.deliverableId === input.dependsOnId) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Cannot depend on itself" });
      }
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      // Check no circular dependency
      const allDeps = await dbConn.select().from(deliverableDependencies);
      const visited = new Set<number>();
      function hasCycle(id: number): boolean {
        if (id === input.deliverableId) return true;
        if (visited.has(id)) return false;
        visited.add(id);
        const predecessors = allDeps.filter((d: any) => d.deliverableId === id);
        return predecessors.some((d: any) => hasCycle(d.dependsOnId));
      }
      if (hasCycle(input.dependsOnId)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Circular dependency detected" });
      }

      // Check not duplicate
      const existing = await dbConn
        .select()
        .from(deliverableDependencies)
        .where(
          and(
            eq(deliverableDependencies.deliverableId, input.deliverableId),
            eq(deliverableDependencies.dependsOnId, input.dependsOnId)
          )
        );
      if (existing.length > 0) {
        throw new TRPCError({ code: "CONFLICT", message: "Dependency already exists" });
      }

      await dbConn.insert(deliverableDependencies).values({
        deliverableId: input.deliverableId,
        dependsOnId: input.dependsOnId,
      });
      return { success: true };
    }),

  /** Remove a dependency */
  remove: protectedProcedure
    .input(z.object({ id: z.number().positive() }))
    .mutation(async ({ input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await dbConn.delete(deliverableDependencies).where(eq(deliverableDependencies.id, input.id));
      return { success: true };
    }),
});
