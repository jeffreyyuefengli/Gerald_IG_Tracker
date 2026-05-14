import { z } from "zod";
import { adminProcedure, router } from "../_core/trpc";
import { invokeLLM } from "../_core/llm";
import * as db from "../db";
import { projectDeliverables, scheduleBlocks } from "../../drizzle/schema";
import { eq, and, gte, lte, sql } from "drizzle-orm";

// ─── AI Estimation ────────────────────────────────────────────────────────────

async function estimateHoursForDeliverable(deliverable: {
  name: string;
  notes: string | null;
  deadline: string | null;
  projectName: string;
  status: string;
}): Promise<number> {
  const result = await invokeLLM({
    messages: [
      {
        role: "system",
        content: `You are an expert project manager at an investment banking / finance firm (Gerald Group). You estimate the reasonable number of hours an analyst should spend on a deliverable based on its complexity, typical IB/finance analyst workload benchmarks, and deadline urgency. Consider:
- Simple tasks (data entry, formatting): 2-8 hours
- Medium tasks (analysis, model updates, research): 8-24 hours
- Complex tasks (full financial models, due diligence, presentations): 24-80 hours
- Very complex tasks (full deal execution support): 80-200 hours

Return ONLY a JSON object with your estimate.`,
      },
      {
        role: "user",
        content: `Estimate hours for this deliverable:
- Name: ${deliverable.name}
- Project: ${deliverable.projectName}
- Status: ${deliverable.status}
- Deadline: ${deliverable.deadline || "No deadline set"}
- Notes: ${deliverable.notes || "No additional notes"}

Provide your estimate in hours.`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "hours_estimate",
        strict: true,
        schema: {
          type: "object",
          properties: {
            estimatedHours: { type: "number", description: "Estimated hours needed" },
            reasoning: { type: "string", description: "Brief reasoning for the estimate" },
          },
          required: ["estimatedHours", "reasoning"],
          additionalProperties: false,
        },
      },
    },
  });

  const text = typeof result.choices[0]?.message?.content === "string"
    ? result.choices[0].message.content
    : "";
  try {
    const parsed = JSON.parse(text);
    return parsed.estimatedHours ?? 16;
  } catch {
    return 16; // Default fallback
  }
}

// ─── Router ───────────────────────────────────────────────────────────────────

export const aiEstimateRouter = router({
  /** Estimate hours for a single deliverable */
  estimateHours: adminProcedure
    .input(z.object({ deliverableId: z.number() }))
    .mutation(async ({ input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) throw new Error("Database not available");

      const [deliverable] = await dbConn
        .select()
        .from(projectDeliverables)
        .where(eq(projectDeliverables.id, input.deliverableId))
        .limit(1);

      if (!deliverable) throw new Error("Deliverable not found");

      // Get project name
      const projects = await db.getAllProjects();
      const project = projects.find((p: any) => p.id === deliverable.projectId);

      const estimate = await estimateHoursForDeliverable({
        name: deliverable.name as string,
        notes: deliverable.notes as string | null,
        deadline: deliverable.deadline as string | null,
        projectName: project?.name ?? "Unknown Project",
        status: deliverable.status,
      });

      // Save estimate to DB
      await dbConn
        .update(projectDeliverables)
        .set({ aiEstimatedHours: String(estimate) })
        .where(eq(projectDeliverables.id, input.deliverableId));

      return { deliverableId: input.deliverableId, estimatedHours: estimate };
    }),

  /** Bulk estimate hours for multiple deliverables */
  bulkEstimate: adminProcedure
    .input(z.object({ deliverableIds: z.array(z.number()) }))
    .mutation(async ({ input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) throw new Error("Database not available");

      const projects = await db.getAllProjects();
      const results: Array<{ deliverableId: number; estimatedHours: number }> = [];

      for (const id of input.deliverableIds) {
        const [deliverable] = await dbConn
          .select()
          .from(projectDeliverables)
          .where(eq(projectDeliverables.id, id))
          .limit(1);

        if (!deliverable) continue;

        const project = projects.find((p: any) => p.id === deliverable.projectId);

        const estimate = await estimateHoursForDeliverable({
          name: deliverable.name as string,
          notes: deliverable.notes as string | null,
          deadline: deliverable.deadline as string | null,
          projectName: project?.name ?? "Unknown Project",
          status: deliverable.status,
        });

        await dbConn
          .update(projectDeliverables)
          .set({ aiEstimatedHours: String(estimate) })
          .where(eq(projectDeliverables.id, id));

        results.push({ deliverableId: id, estimatedHours: estimate });
      }

      return { results };
    }),

  /** Get variance report data */
  varianceReport: adminProcedure
    .input(z.object({
      startDate: z.string().optional(),
      endDate: z.string().optional(),
    }))
    .query(async ({ input }) => {
      const dbConn = await db.getDb();
      if (!dbConn) throw new Error("Database not available");

      // Get all deliverables with AI estimates
      const allDeliverables = await dbConn
        .select()
        .from(projectDeliverables)
        .where(sql`${projectDeliverables.aiEstimatedHours} IS NOT NULL`);

      const projects = await db.getAllProjects();

      // For each deliverable, get actual hours from schedule blocks
      const report = await Promise.all(
        allDeliverables.map(async (d) => {
          const project = projects.find((p: any) => p.id === d.projectId);

          // Get schedule blocks for this deliverable (excluding meetings)
          let blockQuery = dbConn
            .select({ startTime: scheduleBlocks.startTime, endTime: scheduleBlocks.endTime })
            .from(scheduleBlocks)
            .where(
              and(
                eq(scheduleBlocks.deliverableId, d.id),
                eq(scheduleBlocks.blockType, "project")
              )
            );

          const blocks = await blockQuery;

          // Calculate actual hours from blocks
          let actualHoursFromBlocks = 0;
          for (const block of blocks) {
            const [sh, sm] = block.startTime.split(":").map(Number);
            const [eh, em] = block.endTime.split(":").map(Number);
            actualHoursFromBlocks += (eh * 60 + em - sh * 60 - sm) / 60;
          }

          // Use the larger of hoursSpent field or calculated from blocks
          const actualHours = Math.max(
            Number(d.hoursSpent) || 0,
            actualHoursFromBlocks
          );

          const estimatedHours = Number(d.aiEstimatedHours) || 0;
          const variance = actualHours - estimatedHours;
          const variancePercent = estimatedHours > 0
            ? ((actualHours - estimatedHours) / estimatedHours) * 100
            : 0;

          let efficiency: "green" | "amber" | "red" = "green";
          if (variancePercent >= 50) efficiency = "red";
          else if (variancePercent >= 20) efficiency = "amber";

          return {
            deliverableId: d.id,
            deliverableName: d.name,
            projectName: project?.name ?? "Unknown",
            assignedUserId: d.assignedUserId,
            estimatedHours,
            actualHours: Math.round(actualHours * 10) / 10,
            variance: Math.round(variance * 10) / 10,
            variancePercent: Math.round(variancePercent),
            efficiency,
            status: d.status,
          };
        })
      );

      // Get analyst names
      const analysts = await db.getAllAnalysts();
      const analystMap = new Map(analysts.map((a: any) => [a.id, a.name]));

      // Per-analyst summary
      const analystSummary = new Map<number, { name: string; totalEstimated: number; totalActual: number }>();
      for (const row of report) {
        if (!row.assignedUserId) continue;
        const existing = analystSummary.get(row.assignedUserId) || {
          name: analystMap.get(row.assignedUserId) || "Unknown",
          totalEstimated: 0,
          totalActual: 0,
        };
        existing.totalEstimated += row.estimatedHours;
        existing.totalActual += row.actualHours;
        analystSummary.set(row.assignedUserId, existing);
      }

      const summaryArray = Array.from(analystSummary.entries()).map(([userId, data]) => ({
        userId,
        name: data.name,
        totalEstimated: Math.round(data.totalEstimated * 10) / 10,
        totalActual: Math.round(data.totalActual * 10) / 10,
        variance: Math.round((data.totalActual - data.totalEstimated) * 10) / 10,
        efficiencyRate: data.totalEstimated > 0
          ? Math.round((data.totalEstimated / data.totalActual) * 100)
          : 100,
      }));

      // Team totals
      const teamEstimated = report.reduce((sum, r) => sum + r.estimatedHours, 0);
      const teamActual = report.reduce((sum, r) => sum + r.actualHours, 0);

      return {
        deliverables: report,
        analystSummary: summaryArray,
        teamTotals: {
          estimated: Math.round(teamEstimated * 10) / 10,
          actual: Math.round(teamActual * 10) / 10,
          efficiencyRate: teamActual > 0 ? Math.round((teamEstimated / teamActual) * 100) : 100,
        },
      };
    }),
});
