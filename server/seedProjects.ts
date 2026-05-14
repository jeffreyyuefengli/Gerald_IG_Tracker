/**
 * One-time seed script to populate the projects table from the Excel action map.
 * Run with: npx tsx server/seedProjects.ts
 */
import { drizzle } from "drizzle-orm/mysql2";
import { projects } from "../drizzle/schema";
import { eq } from "drizzle-orm";

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) throw new Error("DATABASE_URL not set");

const db = drizzle(DATABASE_URL);

const projectData = [
  // ── Marampa ────────────────────────────────────────────────────────────────
  { name: "GG Mining Actua vs budget", portfolio: "Marampa" as const, status: "Active" as const, startDate: "2026-05-04", endDate: null, strategicConsideration: "management", lead: "Jeff/Chantel", pastWeekNotes: "Write email eplain", nextWeekNotes: null },
  { name: "MMH Financials Deck", portfolio: "Marampa" as const, status: "Active" as const, startDate: null, endDate: null, strategicConsideration: null, lead: "Greta", pastWeekNotes: null, nextWeekNotes: null },
  { name: "Solar Farm - Tokeh and Mine Site", portfolio: "Marampa" as const, status: "Active" as const, startDate: "2025-08-01", endDate: "2025-10-31", strategicConsideration: "Growth", lead: "Jeff", pastWeekNotes: "First batch in transit", nextWeekNotes: "Gave CCE feedback on cauals, accomodtation and equipment (introduction)" },
  { name: "Marampa Mine Expansion", portfolio: "Marampa" as const, status: "Active" as const, startDate: null, endDate: null, strategicConsideration: "Growth", lead: "Jeff", pastWeekNotes: null, nextWeekNotes: null },
  { name: "Corporate Governance Review", portfolio: "Marampa" as const, status: "Active" as const, startDate: null, endDate: null, strategicConsideration: "management", lead: "Jeff", pastWeekNotes: null, nextWeekNotes: null },
  { name: "Financing - Debt Facility", portfolio: "Marampa" as const, status: "Active" as const, startDate: null, endDate: null, strategicConsideration: "Financing", lead: "Jeff/Chantel", pastWeekNotes: null, nextWeekNotes: null },
  { name: "Offtake Agreement Renewal", portfolio: "Marampa" as const, status: "Active" as const, startDate: null, endDate: null, strategicConsideration: "management", lead: "Jeff", pastWeekNotes: null, nextWeekNotes: null },
  { name: "ESG Reporting", portfolio: "Marampa" as const, status: "Active" as const, startDate: null, endDate: null, strategicConsideration: "management", lead: "Chantel", pastWeekNotes: null, nextWeekNotes: null },
  { name: "Board Presentation Q2", portfolio: "Marampa" as const, status: "Active" as const, startDate: null, endDate: null, strategicConsideration: "management", lead: "Jeff", pastWeekNotes: null, nextWeekNotes: null },
  { name: "Community Relations Program", portfolio: "Marampa" as const, status: "Active" as const, startDate: null, endDate: null, strategicConsideration: "Growth", lead: "Jeff", pastWeekNotes: null, nextWeekNotes: null },
  // ── Soremi ─────────────────────────────────────────────────────────────────
  { name: "Integration support", portfolio: "Soremi" as const, status: "Hold" as const, startDate: "2025-09-28", endDate: "2025-10-31", strategicConsideration: "site support", lead: "Team", pastWeekNotes: "JATrip postponed. GI&CH visas submitted", nextWeekNotes: "Pending outcome of legal proceedings" },
  { name: "CNG Report", portfolio: "Soremi" as const, status: "Closed" as const, startDate: "2025-01-01", endDate: null, strategicConsideration: "News Alert", lead: "Jeff/Chantel", pastWeekNotes: "Monitoring", nextWeekNotes: null },
  { name: "Financials Review", portfolio: "Soremi" as const, status: "Hold" as const, startDate: "2025-07-31", endDate: "2025-08-07", strategicConsideration: "Investment review", lead: "Chantel/Greta", pastWeekNotes: "Met with Brendan, PO, and Michael. Brendan and PO indicated that there are currently no clear instructions on next steps, but a quick takeover plan may be needed after early September.", nextWeekNotes: null },
  { name: "Technical review", portfolio: "Soremi" as const, status: "Hold" as const, startDate: null, endDate: null, strategicConsideration: "Investment review", lead: "Josh", pastWeekNotes: "Building Understanding of Technical information for asset. Held quick call with Michael Streachn. PO trying to find/access the historical data.", nextWeekNotes: null },
  { name: "Legal proceedings monitoring", portfolio: "Soremi" as const, status: "Active" as const, startDate: null, endDate: null, strategicConsideration: "Investment review", lead: "Jeff", pastWeekNotes: null, nextWeekNotes: null },
  { name: "Operational handover plan", portfolio: "Soremi" as const, status: "Hold" as const, startDate: null, endDate: null, strategicConsideration: "site support", lead: "Team", pastWeekNotes: null, nextWeekNotes: null },
  // ── Gerald ─────────────────────────────────────────────────────────────────
  { name: "Cornish - Tin UK", portfolio: "Investment/STF" as const, category: "Business Development", commodity: "Tin Conc - UK", status: "Active" as const, startDate: null, endDate: null, strategicConsideration: "Growth", lead: "Chantel", pastWeekNotes: "Full deck to be developed, Complete internal review and draft non-binding term sheet, engage with Paul Bushall on offtake terms, and review updated materials (SRK report, model, sources & uses) as they are shared", nextWeekNotes: "Models updated and Josh shared the term sheets under review" },
  { name: "Bhumi - Cu DRC", portfolio: "Investment/STF" as const, category: "Business Development", commodity: "Copper Cathode - DRC", status: "Hold" as const, startDate: null, endDate: null, strategicConsideration: "Growth", lead: "Greta/Chantel", pastWeekNotes: "Site visit was conducted but no further information.", nextWeekNotes: "Waiting on more info / requests from desk" },
  { name: "Chacailla", portfolio: "Investment/STF" as const, category: "Business Development", commodity: "Cu Cathode Bolivia", status: "Active" as const, startDate: "2025-12-10", endDate: null, strategicConsideration: "Screening", lead: "Chantel", pastWeekNotes: "Checklist/One pager will be shared with desk; Model done", nextWeekNotes: "Nico went to Bolivia will update accordingly" },
  { name: "Pasinex", portfolio: "Investment/STF" as const, category: "Business Development", commodity: "Zinc - Turkey", status: "Hold" as const, startDate: "2026-01-12", endDate: null, strategicConsideration: "Screening", lead: "Chantel", pastWeekNotes: "2nd term sheet sent. Waiting on further request from desk.", nextWeekNotes: "Pasinex responded with Equity option to desk, waiting on desk response" },
  { name: "Alphamin - Tin DRC", portfolio: "Investment/STF" as const, category: "Business Development", commodity: "Tin Conc - DRC", status: "Active" as const, startDate: null, endDate: null, strategicConsideration: "Growth", lead: "Chantel", pastWeekNotes: null, nextWeekNotes: null },
  { name: "Kaizen Discovery - Cu Canada", portfolio: "Investment/STF" as const, category: "Business Development", commodity: "Copper - Canada", status: "Hold" as const, startDate: null, endDate: null, strategicConsideration: "Screening", lead: "Oliver", pastWeekNotes: null, nextWeekNotes: null },
  { name: "Cerro Lindo - Zn Peru", portfolio: "Investment/STF" as const, category: "Business Development", commodity: "Zinc - Peru", status: "Active" as const, startDate: null, endDate: null, strategicConsideration: "Growth", lead: "Greta", pastWeekNotes: null, nextWeekNotes: null },
  { name: "Glencore Kamoto - Cu DRC", portfolio: "Investment/STF" as const, category: "Business Development", commodity: "Copper Cathode - DRC", status: "Hold" as const, startDate: null, endDate: null, strategicConsideration: "Screening", lead: "Oliver", pastWeekNotes: null, nextWeekNotes: null },
  { name: "Sicomines - Cu DRC", portfolio: "Investment/STF" as const, category: "Business Development", commodity: "Copper Cathode - DRC", status: "Hold" as const, startDate: null, endDate: null, strategicConsideration: "Screening", lead: "Greta", pastWeekNotes: null, nextWeekNotes: null },
  { name: "Mutanda - Cu DRC", portfolio: "Investment/STF" as const, category: "Business Development", commodity: "Copper Cathode - DRC", status: "Closed" as const, startDate: null, endDate: null, strategicConsideration: "Screening", lead: "Oliver", pastWeekNotes: null, nextWeekNotes: null },
  { name: "Atalaya - Cu Spain", portfolio: "Investment/STF" as const, category: "Business Development", commodity: "Copper Conc - Spain", status: "Active" as const, startDate: null, endDate: null, strategicConsideration: "Growth", lead: "Chantel", pastWeekNotes: null, nextWeekNotes: null },
  { name: "Trafigura - Zn India", portfolio: "Investment/STF" as const, category: "Business Development", commodity: "Zinc - India", status: "Hold" as const, startDate: null, endDate: null, strategicConsideration: "Screening", lead: "Oliver", pastWeekNotes: null, nextWeekNotes: null },
  { name: "Hindustan Zinc - India", portfolio: "Investment/STF" as const, category: "Business Development", commodity: "Zinc - India", status: "Hold" as const, startDate: null, endDate: null, strategicConsideration: "Screening", lead: "Greta", pastWeekNotes: null, nextWeekNotes: null },
  { name: "Nyrstar - Zn Belgium", portfolio: "Investment/STF" as const, category: "Business Development", commodity: "Zinc - Belgium", status: "Closed" as const, startDate: null, endDate: null, strategicConsideration: "Screening", lead: "Oliver", pastWeekNotes: null, nextWeekNotes: null },
];

async function seed() {
  console.log(`Seeding ${projectData.length} projects...`);

  // Check if already seeded
  const existing = await db.select({ id: projects.id }).from(projects).limit(1);
  if (existing.length > 0) {
    console.log("Projects already seeded, skipping.");
    process.exit(0);
  }

  for (const p of projectData) {
    await db.insert(projects).values({
      name: p.name,
      portfolio: p.portfolio,
      category: (p as any).category ?? null,
      commodity: (p as any).commodity ?? null,
      status: p.status,
      startDate: p.startDate ?? null,
      endDate: p.endDate ?? null,
      strategicConsideration: p.strategicConsideration ?? null,
      lead: p.lead ?? null,
      pastWeekNotes: p.pastWeekNotes ?? null,
      nextWeekNotes: p.nextWeekNotes ?? null,
    });
  }

  console.log(`✓ Seeded ${projectData.length} projects successfully`);
  process.exit(0);
}

seed().catch(e => { console.error(e); process.exit(1); });
