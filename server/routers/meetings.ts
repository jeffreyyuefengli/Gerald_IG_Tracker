import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import { invokeLLM } from "../_core/llm";
import * as db from "../db";
import ICAL from "ical.js";
import { logActivity } from "./activityLog";
import * as MsgReaderModule from "@kenjiuno/msgreader";
// Handle both CJS default export and ESM named export
const MsgReader: any = (MsgReaderModule as any).default ?? MsgReaderModule;

// ─── Shared result type ───────────────────────────────────────────────────────

interface ParsedMeeting {
  title: string;
  date: string;       // YYYY-MM-DD (local date from the meeting)
  startTime: string;  // HH:MM 24h
  endTime: string;    // HH:MM 24h
}

// ─── Timezone helpers ────────────────────────────────────────────────────────

/**
 * Convert a UTC Date to a local date/time in the given IANA timezone.
 * Returns { date: 'YYYY-MM-DD', time: 'HH:MM' }.
 */
function utcToLocal(d: Date, tz: string): { date: string; time: string } {
  try {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
    });
    const parts = fmt.formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
    const date = `${get("year")}-${get("month")}-${get("day")}`;
    const time = `${get("hour").replace("24", "00")}:${get("minute")}`;
    return { date, time };
  } catch {
    return {
      date: d.toISOString().slice(0, 10),
      time: `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`,
    };
  }
}

// ─── ICS Parsing ──────────────────────────────────────────────────────────────

function parseICS(icsContent: string, tz = "UTC"): ParsedMeeting[] {
  try {
    const jcalData = ICAL.parse(icsContent);
    const comp = new ICAL.Component(jcalData);
    const events = comp.getAllSubcomponents("vevent");

    return events.map((vevent: any) => {
      const event = new ICAL.Event(vevent);
      const startDate = event.startDate?.toJSDate();
      const endDate = event.endDate?.toJSDate();
      if (!startDate) return { title: "", date: "", startTime: "09:00", endTime: "10:00" };
      const s = utcToLocal(startDate, tz);
      const e2 = endDate ? utcToLocal(endDate, tz) : { date: s.date, time: "10:00" };
      return {
        title: event.summary || "Untitled Meeting",
        date: s.date,
        startTime: s.time,
        endTime: e2.time,
      };
    }).filter((e: any) => e.date);
  } catch (err) {
    console.error("[meetings] ICS parse error:", err);
    return [];
  }
}

// ─── MSG Parsing ──────────────────────────────────────────────────────────────

/**
 * Parse an Outlook .msg file (binary, base64-encoded) and extract meeting info.
 * The frontend sends the file as a base64 data URL or raw base64 string.
 */
function parseMSG(base64Content: string, tz = "UTC"): ParsedMeeting[] {
  try {
    // Strip data URL prefix if present (e.g. "data:application/octet-stream;base64,...")
    const b64 = base64Content.includes(",")
      ? base64Content.split(",")[1]
      : base64Content;

    const buffer = Buffer.from(b64, "base64");
    const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
    const reader = new MsgReader(arrayBuffer);
    const fileData = reader.getFileData();

    if (!fileData) {
      console.warn("[meetings] MSG reader returned no file data");
      return [];
    }

    const subject = fileData.subject || "Untitled Meeting";

    // apptStartWhole / apptEndWhole are RFC 2822 date strings like "Wed, 13 Oct 2021 09:30:00 GMT"
    // clipStart / clipEnd are UTC equivalents — prefer apptStartWhole for local-ish time
    const startRaw = fileData.apptStartWhole || fileData.clipStart;
    const endRaw   = fileData.apptEndWhole   || fileData.clipEnd;

    if (!startRaw) {
      // Not a calendar item — fall back to returning the body text for AI parsing
      console.warn("[meetings] MSG has no appointment start time — not a calendar item");
      return [];
    }

    const startDate = new Date(startRaw);
    const endDate   = endRaw ? new Date(endRaw) : new Date(startDate.getTime() + 60 * 60 * 1000);

    // Convert UTC times to user's local timezone
    const s = utcToLocal(startDate, tz);
    const e2 = utcToLocal(endDate, tz);
    return [{ title: subject, date: s.date, startTime: s.time, endTime: e2.time }];
  } catch (err) {
    console.error("[meetings] MSG parse error:", err);
    return [];
  }
}

/**
 * Extract text from a .msg file for AI fallback parsing.
 * Used when the .msg is a regular email (not a calendar invite) containing meeting details.
 */
function extractMSGText(base64Content: string): string {
  try {
    const b64 = base64Content.includes(",")
      ? base64Content.split(",")[1]
      : base64Content;

    const buffer = Buffer.from(b64, "base64");
    const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
    const reader = new MsgReader(arrayBuffer);
    const fileData = reader.getFileData();

    if (!fileData) return "";

    const parts: string[] = [];
    if (fileData.subject)    parts.push(`Subject: ${fileData.subject}`);
    if (fileData.senderName) parts.push(`From: ${fileData.senderName}`);
    if (fileData.body)       parts.push(`\n${fileData.body}`);

    return parts.join("\n");
  } catch (err) {
    console.error("[meetings] MSG text extraction error:", err);
    return "";
  }
}

// ─── LLM-based parsing (image/email) ─────────────────────────────────────────

async function parseMeetingsWithAI(
  content: string,
  type: "image" | "email"
): Promise<ParsedMeeting[]> {
  const systemPrompt = type === "image"
    ? `You are a meeting schedule parser. The user will provide a calendar screenshot (as a base64 image). Extract all meetings/events visible in the image. For each meeting, extract: title, date (YYYY-MM-DD), startTime (HH:MM 24h), endTime (HH:MM 24h). If you cannot determine the year, assume 2026. Return a JSON array.`
    : `You are a meeting schedule parser. The user will provide email content that contains meeting invitations or calendar events. Extract all meetings/events. For each meeting, extract: title, date (YYYY-MM-DD), startTime (HH:MM 24h), endTime (HH:MM 24h). If you cannot determine the year, assume 2026. Return a JSON array.`;

  const messages: any[] = [
    { role: "system", content: systemPrompt },
  ];

  if (type === "image") {
    messages.push({
      role: "user",
      content: [
        { type: "text", text: "Extract all meetings from this calendar image:" },
        { type: "image_url", image_url: { url: content, detail: "high" } },
      ],
    });
  } else {
    messages.push({
      role: "user",
      content: `Extract all meetings from this email content:\n\n${content}`,
    });
  }

  const result = await invokeLLM({
    messages,
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "meetings",
        strict: true,
        schema: {
          type: "object",
          properties: {
            meetings: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  date: { type: "string", description: "YYYY-MM-DD" },
                  startTime: { type: "string", description: "HH:MM 24h" },
                  endTime: { type: "string", description: "HH:MM 24h" },
                },
                required: ["title", "date", "startTime", "endTime"],
                additionalProperties: false,
              },
            },
          },
          required: ["meetings"],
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
    return parsed.meetings || [];
  } catch {
    return [];
  }
}

// ─── Router ───────────────────────────────────────────────────────────────────

export const meetingsRouter = router({
  /**
   * Parse meetings from uploaded file content.
   *
   * type:
   *   - "ics"   → plain-text iCalendar file, content = raw text
   *   - "msg"   → Outlook binary, content = base64 (data URL or raw base64)
   *   - "image" → calendar screenshot, content = base64 data URL
   *   - "email" → .eml or plain text email, content = raw text
   */
    parse: protectedProcedure
    .input(z.object({
      type: z.enum(["ics", "msg", "image", "email"]),
      content: z.string(),
      /** IANA timezone name for converting UTC times to local display times */
      timezone: z.string().optional().default("UTC"),
    }))
    .mutation(async ({ input }) => {
      const tz = input.timezone || "UTC";
      if (input.type === "ics") {
        return { meetings: parseICS(input.content, tz) };
      }
      if (input.type === "msg") {
        // First try structured extraction (works for calendar invites)
        const structured = parseMSG(input.content, tz);
        if (structured.length > 0) {
          return { meetings: structured };
        }
        // Fallback: extract text and send to AI
        const text = extractMSGText(input.content);
        if (text.trim()) {
          const meetings = await parseMeetingsWithAI(text, "email");
          return { meetings };
        }
        return { meetings: [] };
      }
      const meetings = await parseMeetingsWithAI(input.content, input.type);
      return { meetings };
    }),

  /** Import confirmed meetings as schedule blocks */
  import: protectedProcedure
    .input(z.object({
      meetings: z.array(z.object({
        title: z.string(),
        date: z.string(),
        startTime: z.string(),
        endTime: z.string(),
        projectId: z.number().nullable().optional(),
        deliverableId: z.number().nullable().optional(),
      })),
    }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.user.id;
      const created: number[] = [];

      for (const meeting of input.meetings) {
        const id = await db.createScheduleBlock({
          userId,
          blockType: "meeting",
          deliverableId: null,
          activityType: null,
          activityNote: null,
          date: meeting.date,
          startTime: meeting.startTime,
          endTime: meeting.endTime,
          note: meeting.title,
          meetingProjectId: meeting.projectId ?? null,
          meetingDeliverableId: meeting.deliverableId ?? null,
        });
        created.push(id);
      }

      await logActivity(ctx.user.id, "meetings_imported", "meeting", undefined, undefined, `Imported ${created.length} meeting(s)`);
      return { imported: created.length };
    }),
});
