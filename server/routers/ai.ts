import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { users } from "../../drizzle/schema";
import { ENV } from "../_core/env";
import { adminProcedure, protectedProcedure, router } from "../_core/trpc";
import * as db from "../db";

/** Resolve the OpenAI API key for a user: personal key → system key */
async function resolveApiKey(userId: number): Promise<{ apiKey: string; baseUrl: string }> {
  const dbInstance = await db.getDb();
  if (dbInstance) {
    const rows = await dbInstance.select({ openaiApiKey: users.openaiApiKey }).from(users).where(eq(users.id, userId)).limit(1);
    const personalKey = rows[0]?.openaiApiKey;
    if (personalKey && personalKey.trim().length > 0) {
      return { apiKey: personalKey.trim(), baseUrl: "https://api.openai.com/v1" };
    }
  }
  return { apiKey: ENV.openaiApiKey, baseUrl: ENV.openaiBaseUrl };
}

async function callOpenAI(apiKey: string, baseUrl: string, messages: { role: string; content: string }[]): Promise<string> {
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages,
      temperature: 0.4,
      max_tokens: 1500,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: `OpenAI API error: ${response.status} ${err}` });
  }

  const data = await response.json() as { choices: { message: { content: string } }[] };
  return data.choices[0]?.message?.content ?? "";
}

export const aiRouter = router({
  /** AI Insights: analyst sees their own workload; manager sees full team */
  insights: protectedProcedure.mutation(async ({ ctx }) => {
    const { apiKey, baseUrl } = await resolveApiKey(ctx.user.id);
    if (!apiKey) throw new TRPCError({ code: "BAD_REQUEST", message: "No OpenAI API key configured. Please add one in Settings." });

    const now = new Date();
    const isAdmin = ctx.user.role === "admin";

    if (isAdmin) {
      // Manager: full team view
      const analysts = await db.getAllAnalysts();
      const allDeliverables = await db.getAllDeliverables();
      const allProjects = await db.getAllProjects();

      const analystSummaries = analysts.map(analyst => {
        const delivs = allDeliverables.filter(d => d.userId === analyst.id);
        const overdue = delivs.filter(d => d.deadline && d.status !== "Completed" && new Date(d.deadline) < now);
        const completed = delivs.filter(d => d.status === "Completed");
        const inProgress = delivs.filter(d => d.status === "In Progress");
        const blocked = delivs.filter(d => d.status === "Blocked");
        const totalHours = delivs.reduce((s, d) => s + parseFloat(d.hoursSpent), 0);
        const leadProjects = allProjects.filter(p => p.leadUserId === analyst.id);
        return `${analyst.name}: ${delivs.length} deliverables total (${completed.length} completed, ${inProgress.length} in progress, ${blocked.length} blocked, ${overdue.length} overdue). Total hours: ${totalHours.toFixed(1)}h. Leads ${leadProjects.length} project(s).`;
      });

      const overdueAll = allDeliverables.filter(d => d.deadline && d.status !== "Completed" && new Date(d.deadline) < now);
      const blockedAll = allDeliverables.filter(d => d.status === "Blocked");

      const prompt = `You are an investment team performance analyst. Analyze the following team workload data and provide a concise, actionable insights report.

Team Data (as of ${now.toLocaleDateString()}):
${analystSummaries.join("\n")}

Total overdue items across team: ${overdueAll.length}
Total blocked items: ${blockedAll.length}
Active projects: ${allProjects.filter(p => p.status === "Active").length}

Please provide:
1. **Overall Team Health** (2-3 sentences on team status)
2. **What's On Track** (bullet points)
3. **At Risk / Needs Attention** (bullet points with specific names)
4. **Overloaded / Capacity Concerns** (if any)
5. **Suggested Priority Adjustments** (2-3 actionable recommendations)

Keep it concise and focused on what Jeff (the manager) needs to act on.`;

      const result = await callOpenAI(apiKey, baseUrl, [
        { role: "system", content: "You are a concise, data-driven investment team performance analyst. Provide structured, actionable insights." },
        { role: "user", content: prompt },
      ]);
      return { insights: result, scope: "team" as const };

    } else {
      // Analyst: own workload only
      const delivs = await db.getDeliverablesByUser(ctx.user.id);
      type Deliv = (typeof delivs)[0];
      const overdue = delivs.filter((d: Deliv) => d.deadline && d.status !== "Completed" && new Date(d.deadline) < now);
      const completed = delivs.filter((d: Deliv) => d.status === "Completed");
      const inProgress = delivs.filter((d: Deliv) => d.status === "In Progress");
      const blocked = delivs.filter((d: Deliv) => d.status === "Blocked");
      const totalHours = delivs.reduce((s: number, d: Deliv) => s + parseFloat(d.hoursSpent), 0);

      const deliverableList = delivs.slice(-20).map((d: { name: string; status: string; deadline: Date | null; hoursSpent: string; submittedAt: Date }) => {
        const deadlineStr = d.deadline ? new Date(d.deadline).toLocaleDateString() : "no deadline";
        const overdueFlag = d.deadline && d.status !== "Completed" && new Date(d.deadline) < now ? " [OVERDUE]" : "";
        return `- ${d.name}: ${d.status}, deadline ${deadlineStr}, ${d.hoursSpent}h${overdueFlag}`;
      }).join("\n");

      const prompt = `You are an investment analyst's personal productivity coach. Analyze the following workload data and provide a concise, actionable insights report.

Analyst: ${ctx.user.name}
Data as of: ${now.toLocaleDateString()}
Total deliverables: ${delivs.length} (${completed.length} completed, ${inProgress.length} in progress, ${blocked.length} blocked, ${overdue.length} overdue)
Total hours logged: ${totalHours.toFixed(1)}h

Recent deliverables:
${deliverableList || "No deliverables logged yet."}

Please provide:
1. **Your Workload Status** (1-2 sentences)
2. **What's On Track** (bullet points)
3. **Needs Attention** (overdue or blocked items with suggested actions)
4. **Upcoming Deadlines** (next 7 days if any)
5. **One Productivity Tip** based on the data

Keep it brief, personal, and actionable.`;

      const result = await callOpenAI(apiKey, baseUrl, [
        { role: "system", content: "You are a concise, supportive productivity coach for an investment analyst. Be direct and helpful." },
        { role: "user", content: prompt },
      ]);
      return { insights: result, scope: "personal" as const };
    }
  }),

  /** AI Performance Report: manager only, structured per-analyst analysis */
  performanceReport: adminProcedure.mutation(async ({ ctx }) => {
    const { apiKey, baseUrl } = await resolveApiKey(ctx.user.id);
    if (!apiKey) throw new TRPCError({ code: "BAD_REQUEST", message: "No OpenAI API key configured. Please add one in Settings." });

    const now = new Date();
    const analysts = await db.getAllAnalysts();
    const allDeliverables = await db.getAllDeliverables();
    const allProjects = await db.getAllProjects();

    const analystData = analysts.map(analyst => {
      const delivs = allDeliverables.filter(d => d.userId === analyst.id);
      const completed = delivs.filter(d => d.status === "Completed");
      const overdue = delivs.filter(d => d.deadline && d.status !== "Completed" && new Date(d.deadline) < now);
      const blocked = delivs.filter(d => d.status === "Blocked");
      const onTime = completed.filter(d => !d.deadline || new Date(d.submittedAt) <= new Date(d.deadline));
      const totalHours = delivs.reduce((s, d) => s + parseFloat(d.hoursSpent), 0);
      const avgHoursPerDeliverable = delivs.length > 0 ? (totalHours / delivs.length).toFixed(1) : "0";
      const completionRate = delivs.length > 0 ? Math.round((completed.length / delivs.length) * 100) : 0;
      const onTimeRate = completed.length > 0 ? Math.round((onTime.length / completed.length) * 100) : 0;
      const leadProjects = allProjects.filter(p => p.leadUserId === analyst.id);
      const activeLeadProjects = leadProjects.filter(p => p.status === "Active");

      // Weekly trend (last 8 weeks)
      const weeklyData: string[] = [];
      for (let i = 7; i >= 0; i--) {
        const weekEnd = new Date(now);
        weekEnd.setDate(weekEnd.getDate() - (i * 7));
        const weekStart = new Date(weekEnd);
        weekStart.setDate(weekStart.getDate() - 7);
        const weekItems = delivs.filter((d: { submissionDate: Date; hoursSpent: string }) => {
          const subDate = new Date(d.submissionDate);
          return subDate >= weekStart && subDate <= weekEnd;
        });
        const weekHours = weekItems.reduce((s: number, d: { hoursSpent: string }) => s + parseFloat(d.hoursSpent), 0);
        weeklyData.push(`W${8 - i}: ${weekItems.length} deliverables, ${weekHours.toFixed(1)}h`);
      }

      return `
=== ${analyst.name} ===
Total deliverables: ${delivs.length} | Completed: ${completed.length} (${completionRate}%) | Overdue: ${overdue.length} | Blocked: ${blocked.length}
On-time completion rate: ${onTimeRate}%
Total hours logged: ${totalHours.toFixed(1)}h | Avg hours/deliverable: ${avgHoursPerDeliverable}h
Active project leads: ${activeLeadProjects.length} (total: ${leadProjects.length})
Weekly activity trend (last 8 weeks): ${weeklyData.join(", ")}`;
    }).join("\n");

    const prompt = `You are a senior investment team manager reviewing analyst performance. Generate a structured, professional performance report based on the following data.

Report Date: ${now.toLocaleDateString()}
Team Size: ${analysts.length} analysts

${analystData}

For EACH analyst, provide:
1. **Overall Performance Rating** (Excellent / Good / Needs Improvement) with 1-sentence justification
2. **Productivity Trends** (2-3 sentences on workload patterns and output volume)
3. **Deadline Adherence** (on-time rate analysis, patterns in overdue items)
4. **Workload Capacity** (are they under/over-utilized? any signs of burnout or slack?)
5. **Strengths** (1-2 specific strengths based on data)
6. **Areas for Improvement** (1-2 specific, actionable suggestions)

Then provide a **Team Summary** section with:
- Overall team health assessment
- Recommended workload rebalancing (if any)
- Top 2-3 management actions for the next month

Be direct, data-driven, and constructive. This is for internal management use only.`;

    const result = await callOpenAI(apiKey, baseUrl, [
      { role: "system", content: "You are a senior investment team performance analyst generating a formal management report. Be professional, data-driven, and constructive." },
      { role: "user", content: prompt },
    ]);
    return { report: result };
  }),

  /** Save personal OpenAI API key for the current user */
  saveApiKey: protectedProcedure
    .input(z.object({ apiKey: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const dbInstance = await db.getDb();
      if (!dbInstance) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
      const keyToStore = input.apiKey.trim() || null;
      await dbInstance.update(users).set({ openaiApiKey: keyToStore }).where(eq(users.id, ctx.user.id));
      return { success: true };
    }),

  /** Get masked API key status for the current user */
  getApiKeyStatus: protectedProcedure.query(async ({ ctx }) => {
    const dbInstance = await db.getDb();
    if (!dbInstance) return { hasKey: false, masked: null };
    const rows = await dbInstance.select({ openaiApiKey: users.openaiApiKey }).from(users).where(eq(users.id, ctx.user.id)).limit(1);
    const key = rows[0]?.openaiApiKey;
    if (!key) return { hasKey: false, masked: null };
    const masked = `sk-...${key.slice(-4)}`;
    return { hasKey: true, masked };
  }),
});
