import { useState, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { Loader2, Upload, FileText, Image, Mail, Check, Globe } from "lucide-react";
import { toast } from "sonner";

// ─── Common IANA timezones ─────────────────────────────────────────────────────

const TIMEZONES = [
  { value: "UTC",                  label: "UTC (Coordinated Universal Time)" },
  { value: "America/New_York",     label: "Eastern Time (New York)" },
  { value: "America/Chicago",      label: "Central Time (Chicago)" },
  { value: "America/Denver",       label: "Mountain Time (Denver)" },
  { value: "America/Los_Angeles",  label: "Pacific Time (Los Angeles)" },
  { value: "America/Toronto",      label: "Eastern Time (Toronto)" },
  { value: "America/Vancouver",    label: "Pacific Time (Vancouver)" },
  { value: "America/Sao_Paulo",    label: "Brasilia Time (São Paulo)" },
  { value: "Europe/London",        label: "GMT/BST (London)" },
  { value: "Europe/Paris",         label: "Central European Time (Paris)" },
  { value: "Europe/Berlin",        label: "Central European Time (Berlin)" },
  { value: "Europe/Moscow",        label: "Moscow Time" },
  { value: "Africa/Freetown",      label: "GMT (Freetown, Sierra Leone)" },
  { value: "Africa/Lagos",         label: "West Africa Time (Lagos)" },
  { value: "Africa/Johannesburg",  label: "South Africa Time (Johannesburg)" },
  { value: "Asia/Dubai",           label: "Gulf Standard Time (Dubai)" },
  { value: "Asia/Kolkata",         label: "India Standard Time (Mumbai)" },
  { value: "Asia/Singapore",       label: "Singapore Time" },
  { value: "Asia/Tokyo",           label: "Japan Standard Time (Tokyo)" },
  { value: "Asia/Shanghai",        label: "China Standard Time (Shanghai)" },
  { value: "Australia/Sydney",     label: "Australian Eastern Time (Sydney)" },
];

function detectBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface Project {
  id: number;
  name: string;
  deliverables?: Deliverable[];
}

interface Deliverable {
  id: number;
  name: string;
}

interface ParsedMeeting {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  selected: boolean;
  projectId: number | null;
  deliverableId: number | null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  projects: Project[];
}

// ─── Component ────────────────────────────────────────────────────────────────

export function ImportMeetingsModal({ open, onClose, projects }: Props) {
  const [step, setStep] = useState<"upload" | "preview">("upload");
  const [meetings, setMeetings] = useState<ParsedMeeting[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [timezone, setTimezone] = useState<string>(() => {
    const detected = detectBrowserTimezone();
    // If detected tz is in our list, use it; otherwise fall back to UTC
    return TIMEZONES.some((t) => t.value === detected) ? detected : "UTC";
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const utils = trpc.useUtils();

  // Fetch deliverables for all projects so we can populate the deliverable picker
  const { data: allProjectDeliverables } = trpc.projects.list.useQuery(undefined, {
    enabled: open,
    select: (data) =>
      data.map((p: any) => ({
        id: p.id,
        name: p.name,
        deliverables: (p.deliverables ?? []) as Deliverable[],
      })),
  });

  const parseMeetings = trpc.meetings.parse.useMutation({
    onSuccess: (data) => {
      const parsed = data.meetings.map((m) => ({
        ...m,
        selected: true,
        projectId: null as number | null,
        deliverableId: null as number | null,
      }));
      setMeetings(parsed);
      setStep("preview");
      setIsParsing(false);
    },
    onError: (err) => {
      toast.error(`Failed to parse: ${err.message}`);
      setIsParsing(false);
    },
  });

  const importMeetings = trpc.meetings.import.useMutation({
    onSuccess: (data) => {
      toast.success(`${data.imported} meeting(s) imported to your schedule`);
      utils.schedule.list.invalidate();
      handleClose();
    },
    onError: (err) => toast.error(err.message),
  });

  function handleClose() {
    setStep("upload");
    setMeetings([]);
    setIsParsing(false);
    onClose();
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsParsing(true);
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext === "ics") {
      const text = await file.text();
      parseMeetings.mutate({ type: "ics", content: text, timezone });
    } else if (["png", "jpg", "jpeg", "gif", "webp"].includes(ext || "")) {
      const reader = new FileReader();
      reader.onload = () => {
        parseMeetings.mutate({ type: "image", content: reader.result as string, timezone });
      };
      reader.readAsDataURL(file);
    } else if (ext === "msg") {
      const reader = new FileReader();
      reader.onload = () => {
        parseMeetings.mutate({ type: "msg", content: reader.result as string, timezone });
      };
      reader.readAsDataURL(file);
    } else if (["eml", "txt"].includes(ext || "")) {
      const text = await file.text();
      parseMeetings.mutate({ type: "email", content: text, timezone });
    } else {
      toast.error("Unsupported file type. Please upload .ics, image, .eml, or .msg file.");
      setIsParsing(false);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function toggleMeeting(idx: number) {
    setMeetings((prev) => prev.map((m, i) => (i === idx ? { ...m, selected: !m.selected } : m)));
  }

  function setMeetingProject(idx: number, projectId: string) {
    setMeetings((prev) =>
      prev.map((m, i) =>
        i === idx
          ? { ...m, projectId: projectId && projectId !== "none" ? Number(projectId) : null, deliverableId: null }
          : m
      )
    );
  }

  function setMeetingDeliverable(idx: number, deliverableId: string) {
    setMeetings((prev) =>
      prev.map((m, i) =>
        i === idx
          ? { ...m, deliverableId: deliverableId && deliverableId !== "none" ? Number(deliverableId) : null }
          : m
      )
    );
  }

  function handleImport() {
    const selected = meetings
      .filter((m) => m.selected)
      .map((m) => ({
        title: m.title,
        date: m.date,
        startTime: m.startTime,
        endTime: m.endTime,
        projectId: m.projectId,
        deliverableId: m.deliverableId,
      }));
    if (selected.length === 0) {
      toast.error("Select at least one meeting to import");
      return;
    }
    importMeetings.mutate({ meetings: selected });
  }

  // Get deliverables for a given project from the enriched project list
  function getDeliverables(projectId: number): Deliverable[] {
    const proj = allProjectDeliverables?.find((p) => p.id === projectId);
    return proj?.deliverables ?? [];
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-purple-700">
            <Globe className="w-5 h-5" />
            Import Meetings
          </DialogTitle>
        </DialogHeader>

        {step === "upload" && (
          <div className="space-y-4 py-4">
            <p className="text-sm text-muted-foreground">
              Upload a calendar file to automatically add meetings to your schedule.
            </p>

            {/* Timezone selector */}
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Your Timezone</Label>
              <Select value={timezone} onValueChange={setTimezone}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {TIMEZONES.map((tz) => (
                    <SelectItem key={tz.value} value={tz.value} className="text-xs">
                      {tz.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[10px] text-muted-foreground">
                Used to convert .ics and .msg UTC times to your local time.
              </p>
            </div>

            <div
              className="border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:border-purple-400 hover:bg-purple-50/50 transition-colors"
              onClick={() => fileInputRef.current?.click()}
            >
              {isParsing ? (
                <div className="flex flex-col items-center gap-2">
                  <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
                  <p className="text-sm font-medium">Parsing meetings...</p>
                  <p className="text-xs text-muted-foreground">This may take a moment for images</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <Upload className="w-8 h-8 text-purple-600" />
                  <p className="text-sm font-medium">Click to upload</p>
                  <p className="text-xs text-muted-foreground">
                    Supported: .ics, images (calendar screenshot), .eml/.msg
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border p-3 bg-muted/30">
                <FileText className="w-5 h-5 mx-auto mb-1 text-blue-600" />
                <p className="text-xs font-medium">.ics File</p>
                <p className="text-[10px] text-muted-foreground">Outlook/Google export</p>
              </div>
              <div className="rounded-lg border p-3 bg-muted/30">
                <Image className="w-5 h-5 mx-auto mb-1 text-green-600" />
                <p className="text-xs font-medium">Screenshot</p>
                <p className="text-[10px] text-muted-foreground">AI-parsed from image</p>
              </div>
              <div className="rounded-lg border p-3 bg-muted/30">
                <Mail className="w-5 h-5 mx-auto mb-1 text-orange-600" />
                <p className="text-xs font-medium">.eml / .msg</p>
                <p className="text-[10px] text-muted-foreground">Meeting invite email</p>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".ics,.eml,.msg,.txt,.png,.jpg,.jpeg,.gif,.webp"
              className="hidden"
              onChange={handleFileUpload}
            />
          </div>
        )}

        {step === "preview" && (
          <div className="flex-1 overflow-auto space-y-3 py-2">
            <p className="text-sm text-muted-foreground">
              {meetings.length} meeting(s) detected. Select which to import and optionally tag to a project/deliverable.
            </p>

            <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
              {meetings.map((meeting, idx) => {
                const deliverables = meeting.projectId ? getDeliverables(meeting.projectId) : [];
                return (
                  <div
                    key={idx}
                    className={`rounded-lg border p-3 transition-colors ${
                      meeting.selected ? "border-purple-300 bg-purple-50/50" : "border-gray-200 opacity-60"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleMeeting(idx)}
                        className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center flex-shrink-0 ${
                          meeting.selected ? "bg-purple-600 border-purple-600 text-white" : "border-gray-300"
                        }`}
                      >
                        {meeting.selected && <Check className="w-3 h-3" />}
                      </button>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <p className="text-sm font-medium truncate">{meeting.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {meeting.date} &middot; {meeting.startTime} – {meeting.endTime}
                        </p>
                        {meeting.selected && (
                          <>
                            {/* Project picker */}
                            <Select
                              value={meeting.projectId ? String(meeting.projectId) : "none"}
                              onValueChange={(v) => setMeetingProject(idx, v)}
                            >
                              <SelectTrigger className="h-7 text-xs">
                                <SelectValue placeholder="Tag to project (optional)" />
                              </SelectTrigger>
                              <SelectContent className="z-[200] max-h-60">
                                <SelectItem value="none">No project (general meeting)</SelectItem>
                                {projects.map((p) => (
                                  <SelectItem key={p.id} value={String(p.id)}>
                                    {p.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {/* Deliverable picker — only shown when a project is selected */}
                            {meeting.projectId && deliverables.length > 0 && (
                              <Select
                                value={meeting.deliverableId ? String(meeting.deliverableId) : "none"}
                                onValueChange={(v) => setMeetingDeliverable(idx, v)}
                              >
                                <SelectTrigger className="h-7 text-xs">
                                  <SelectValue placeholder="Tag to deliverable (optional)" />
                                </SelectTrigger>
                                <SelectContent className="z-[200] max-h-60">
                                  <SelectItem value="none">No specific deliverable</SelectItem>
                                  {deliverables.map((d) => (
                                    <SelectItem key={d.id} value={String(d.id)}>
                                      {d.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-3 border-t">
              <Button variant="outline" size="sm" onClick={() => setStep("upload")}>
                Back
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={handleClose}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  className="bg-purple-600 hover:bg-purple-700"
                  onClick={handleImport}
                  disabled={importMeetings.isPending || meetings.filter((m) => m.selected).length === 0}
                >
                  {importMeetings.isPending && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
                  Import {meetings.filter((m) => m.selected).length} Meeting(s)
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
