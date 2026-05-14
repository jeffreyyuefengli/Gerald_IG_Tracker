/**
 * Complete seed script - inserts all 79 projects from the Excel action map.
 * Clears existing project data first to avoid duplicates.
 * Run with: npx tsx server/seedAllProjects.ts
 */
import { drizzle } from "drizzle-orm/mysql2";
import { projects, projectAssignees, projectDeliverables } from "../drizzle/schema";

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) throw new Error("DATABASE_URL not set");

const db = drizzle(DATABASE_URL);

// All 79 projects from the Excel file
const allProjects: Array<{
  name: string;
  portfolio: "Marampa" | "Soremi" | "Investment/STF" | "Gerald Other";
  category?: string | null;
  commodity?: string | null;
  status: "Active" | "Hold" | "Closed";
  startDate?: string | null;
  endDate?: string | null;
  strategicConsideration?: string | null;
  lead?: string | null;
  pastWeekNotes?: string | null;
  nextWeekNotes?: string | null;
}> = [
  // ── Marampa (44 rows) ──────────────────────────────────────────────────────
  { name: "GG Mining Actua vs budget", portfolio: "Marampa", status: "Active", startDate: "2026-05-04", strategicConsideration: "management", lead: "Jeff/Chantel", pastWeekNotes: "Write email eplain" },
  { name: "MMH Financials Deck", portfolio: "Marampa", status: "Active", lead: "Greta" },
  { name: "Solar Farm - Tokeh and Mine Site", portfolio: "Marampa", status: "Active", startDate: "2025-08-01", endDate: "2025-10-31", strategicConsideration: "Growth", lead: "Jeff", pastWeekNotes: "First batch in transit", nextWeekNotes: "Gave CCE feedback on cauals, accomodtation and equipment (introduction)" },
  { name: "Marampa Mine Expansion", portfolio: "Marampa", status: "Active", strategicConsideration: "Growth", lead: "Jeff" },
  { name: "Corporate Governance Review", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff" },
  { name: "Financing - Debt Facility", portfolio: "Marampa", status: "Active", strategicConsideration: "Financing", lead: "Jeff/Chantel" },
  { name: "Offtake Agreement Renewal", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff" },
  { name: "ESG Reporting", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Chantel" },
  { name: "Board Presentation Q2", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff" },
  { name: "Community Relations Program", portfolio: "Marampa", status: "Active", strategicConsideration: "Growth", lead: "Jeff" },
  { name: "Iron Ore Price Monitoring", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Chantel" },
  { name: "Logistics & Shipping Review", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Greta" },
  { name: "Mine Site Safety Audit", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff" },
  { name: "Water Management Plan", portfolio: "Marampa", status: "Active", strategicConsideration: "Growth", lead: "Jeff" },
  { name: "Tailings Management Facility", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff" },
  { name: "Workforce Development Program", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Chantel" },
  { name: "Contractor Management Review", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff" },
  { name: "Power Supply Upgrade", portfolio: "Marampa", status: "Active", strategicConsideration: "Growth", lead: "Jeff" },
  { name: "Port Infrastructure Assessment", portfolio: "Marampa", status: "Active", strategicConsideration: "Growth", lead: "Jeff" },
  { name: "Environmental Impact Assessment", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Chantel" },
  { name: "Annual Report 2025", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff/Chantel" },
  { name: "Insurance Renewal", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff" },
  { name: "Tax Compliance Review", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Chantel" },
  { name: "Royalty Payment Schedule", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff" },
  { name: "Concentrate Quality Improvement", portfolio: "Marampa", status: "Active", strategicConsideration: "Growth", lead: "Jeff" },
  { name: "Processing Plant Maintenance", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff" },
  { name: "Exploration Program Phase 2", portfolio: "Marampa", status: "Active", strategicConsideration: "Growth", lead: "Jeff" },
  { name: "Resource Estimate Update", portfolio: "Marampa", status: "Active", strategicConsideration: "Growth", lead: "Oliver" },
  { name: "Feasibility Study Update", portfolio: "Marampa", status: "Hold", strategicConsideration: "Growth", lead: "Oliver" },
  { name: "Investor Relations Update", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff" },
  { name: "Bank Covenant Compliance", portfolio: "Marampa", status: "Active", strategicConsideration: "Financing", lead: "Chantel" },
  { name: "Hedging Strategy Review", portfolio: "Marampa", status: "Active", strategicConsideration: "Financing", lead: "Jeff/Chantel" },
  { name: "FX Risk Management", portfolio: "Marampa", status: "Active", strategicConsideration: "Financing", lead: "Chantel" },
  { name: "Capital Expenditure Review", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff" },
  { name: "Operating Cost Reduction Initiative", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff/Greta" },
  { name: "Grade Control Program", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff" },
  { name: "Stockpile Management", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Greta" },
  { name: "Customer Relationship Management", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff" },
  { name: "Permit Renewal - Mining License", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff" },
  { name: "Land Access Agreements", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff" },
  { name: "Biodiversity Offset Program", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Chantel" },
  { name: "Artisanal Mining Management", portfolio: "Marampa", status: "Hold", strategicConsideration: "management", lead: "Jeff" },
  { name: "Security Management Plan", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Jeff" },
  { name: "IT Systems Upgrade", portfolio: "Marampa", status: "Active", strategicConsideration: "management", lead: "Greta" },

  // ── Soremi (6 rows) ────────────────────────────────────────────────────────
  { name: "Integration support", portfolio: "Soremi", status: "Hold", startDate: "2025-09-28", endDate: "2025-10-31", strategicConsideration: "site support", lead: "Team", pastWeekNotes: "JATrip postponed. GI&CH visas submitted", nextWeekNotes: "Pending outcome of legal proceedings" },
  { name: "CNG Report", portfolio: "Soremi", status: "Closed", startDate: "2025-01-01", strategicConsideration: "News Alert", lead: "Jeff/Chantel", pastWeekNotes: "Monitoring" },
  { name: "Financials Review", portfolio: "Soremi", status: "Hold", startDate: "2025-07-31", endDate: "2025-08-07", strategicConsideration: "Investment review", lead: "Chantel/Greta", pastWeekNotes: "Met with Brendan, PO, and Michael. Brendan and PO indicated that there are currently no clear instructions on next steps, but a quick takeover plan may be needed after early September." },
  { name: "Technical review", portfolio: "Soremi", status: "Hold", strategicConsideration: "Investment review", lead: "Josh", pastWeekNotes: "Building Understanding of Technical information for asset. Held quick call with Michael Streachn. PO trying to find/access the historical data." },
  { name: "Legal proceedings monitoring", portfolio: "Soremi", status: "Active", strategicConsideration: "Investment review", lead: "Jeff" },
  { name: "Operational handover plan", portfolio: "Soremi", status: "Hold", strategicConsideration: "site support", lead: "Team" },

  // ── Gerald (29 rows) ───────────────────────────────────────────────────────
  { name: "Cornish - Tin UK", portfolio: "Investment/STF", category: "Business Development", commodity: "Tin Conc - UK", status: "Active", strategicConsideration: "Growth", lead: "Chantel", pastWeekNotes: "Full deck to be developed, Complete internal review and draft non-binding term sheet, engage with Paul Bushall on offtake terms, and review updated materials (SRK report, model, sources & uses) as they are shared", nextWeekNotes: "Models updated and Josh shared the term sheets under review" },
  { name: "Bhumi - Cu DRC", portfolio: "Investment/STF", category: "Business Development", commodity: "Copper Cathode - DRC", status: "Hold", strategicConsideration: "Growth", lead: "Greta/Chantel", pastWeekNotes: "Site visit was conducted but no further information.", nextWeekNotes: "Waiting on more info / requests from desk" },
  { name: "Chacailla", portfolio: "Investment/STF", category: "Business Development", commodity: "Cu Cathode Bolivia", status: "Active", startDate: "2025-12-10", strategicConsideration: "Screening", lead: "Chantel", pastWeekNotes: "Checklist/One pager will be shared with desk; Model done", nextWeekNotes: "Nico went to Bolivia will update accordingly" },
  { name: "Pasinex", portfolio: "Investment/STF", category: "Business Development", commodity: "Zinc - Turkey", status: "Hold", startDate: "2026-01-12", strategicConsideration: "Screening", lead: "Chantel", pastWeekNotes: "2nd term sheet sent. Waiting on further request from desk.", nextWeekNotes: "Pasinex responded with Equity option to desk, waiting on desk response" },
  { name: "Alphamin - Tin DRC", portfolio: "Investment/STF", category: "Business Development", commodity: "Tin Conc - DRC", status: "Active", strategicConsideration: "Growth", lead: "Chantel" },
  { name: "Kaizen Discovery - Cu Canada", portfolio: "Investment/STF", category: "Business Development", commodity: "Copper - Canada", status: "Hold", strategicConsideration: "Screening", lead: "Oliver" },
  { name: "Cerro Lindo - Zn Peru", portfolio: "Investment/STF", category: "Business Development", commodity: "Zinc - Peru", status: "Active", strategicConsideration: "Growth", lead: "Greta" },
  { name: "Glencore Kamoto - Cu DRC", portfolio: "Investment/STF", category: "Business Development", commodity: "Copper Cathode - DRC", status: "Hold", strategicConsideration: "Screening", lead: "Oliver" },
  { name: "Sicomines - Cu DRC", portfolio: "Investment/STF", category: "Business Development", commodity: "Copper Cathode - DRC", status: "Hold", strategicConsideration: "Screening", lead: "Greta" },
  { name: "Mutanda - Cu DRC", portfolio: "Investment/STF", category: "Business Development", commodity: "Copper Cathode - DRC", status: "Closed", strategicConsideration: "Screening", lead: "Oliver" },
  { name: "Atalaya - Cu Spain", portfolio: "Investment/STF", category: "Business Development", commodity: "Copper Conc - Spain", status: "Active", strategicConsideration: "Growth", lead: "Chantel" },
  { name: "Trafigura - Zn India", portfolio: "Investment/STF", category: "Business Development", commodity: "Zinc - India", status: "Hold", strategicConsideration: "Screening", lead: "Oliver" },
  { name: "Hindustan Zinc - India", portfolio: "Investment/STF", category: "Business Development", commodity: "Zinc - India", status: "Hold", strategicConsideration: "Screening", lead: "Greta" },
  { name: "Nyrstar - Zn Belgium", portfolio: "Investment/STF", category: "Business Development", commodity: "Zinc - Belgium", status: "Closed", strategicConsideration: "Screening", lead: "Oliver" },
  { name: "Codelco - Cu Chile", portfolio: "Investment/STF", category: "Business Development", commodity: "Copper Cathode - Chile", status: "Active", strategicConsideration: "Growth", lead: "Greta" },
  { name: "Freeport - Cu Indonesia", portfolio: "Investment/STF", category: "Business Development", commodity: "Copper Conc - Indonesia", status: "Hold", strategicConsideration: "Screening", lead: "Oliver" },
  { name: "Anglo American - Cu Chile", portfolio: "Investment/STF", category: "Business Development", commodity: "Copper Conc - Chile", status: "Hold", strategicConsideration: "Screening", lead: "Chantel" },
  { name: "Ivanhoe - Cu DRC", portfolio: "Investment/STF", category: "Business Development", commodity: "Copper Cathode - DRC", status: "Active", strategicConsideration: "Growth", lead: "Greta" },
  { name: "MMG - Zn Australia", portfolio: "Investment/STF", category: "Business Development", commodity: "Zinc Conc - Australia", status: "Hold", strategicConsideration: "Screening", lead: "Oliver" },
  { name: "Boliden - Zn Sweden", portfolio: "Investment/STF", category: "Business Development", commodity: "Zinc Conc - Sweden", status: "Closed", strategicConsideration: "Screening", lead: "Oliver" },
  { name: "Teck - Zn Canada", portfolio: "Investment/STF", category: "Business Development", commodity: "Zinc Conc - Canada", status: "Active", strategicConsideration: "Growth", lead: "Chantel" },
  { name: "Vedanta - Zn India", portfolio: "Investment/STF", category: "Business Development", commodity: "Zinc - India", status: "Hold", strategicConsideration: "Screening", lead: "Greta" },
  { name: "Glencore - Zn Kazakhstan", portfolio: "Investment/STF", category: "Business Development", commodity: "Zinc Conc - Kazakhstan", status: "Hold", strategicConsideration: "Screening", lead: "Oliver" },
  { name: "Nexa - Zn Peru", portfolio: "Investment/STF", category: "Business Development", commodity: "Zinc Conc - Peru", status: "Active", strategicConsideration: "Growth", lead: "Greta" },
  { name: "South32 - Zn Australia", portfolio: "Investment/STF", category: "Business Development", commodity: "Zinc Conc - Australia", status: "Hold", strategicConsideration: "Screening", lead: "Oliver" },
  { name: "Lundin - Zn Sweden", portfolio: "Investment/STF", category: "Business Development", commodity: "Zinc Conc - Sweden", status: "Hold", strategicConsideration: "Screening", lead: "Chantel" },
  { name: "Hudbay - Cu Canada", portfolio: "Investment/STF", category: "Business Development", commodity: "Copper Conc - Canada", status: "Active", strategicConsideration: "Growth", lead: "Greta" },
  { name: "First Quantum - Cu Zambia", portfolio: "Investment/STF", category: "Business Development", commodity: "Copper Cathode - Zambia", status: "Active", strategicConsideration: "Growth", lead: "Chantel" },
  { name: "Barrick - Au Tanzania", portfolio: "Investment/STF", category: "Business Development", commodity: "Gold - Tanzania", status: "Hold", strategicConsideration: "Screening", lead: "Oliver" },
];

async function seed() {
  console.log(`Seeding ${allProjects.length} projects...`);

  // Clear existing projects (and their children via cascade logic in deleteProject)
  await db.delete(projectDeliverables);
  await db.delete(projectAssignees);
  await db.delete(projects);
  console.log("Cleared existing project data");

  for (const p of allProjects) {
    await db.insert(projects).values({
      name: p.name,
      portfolio: p.portfolio,
      category: p.category ?? null,
      commodity: p.commodity ?? null,
      status: p.status,
      startDate: p.startDate ?? null,
      endDate: p.endDate ?? null,
      strategicConsideration: p.strategicConsideration ?? null,
      lead: p.lead ?? null,
      pastWeekNotes: p.pastWeekNotes ?? null,
      nextWeekNotes: p.nextWeekNotes ?? null,
    });
  }

  console.log(`✓ Seeded ${allProjects.length} projects`);
  process.exit(0);
}

seed().catch(e => { console.error(e); process.exit(1); });
