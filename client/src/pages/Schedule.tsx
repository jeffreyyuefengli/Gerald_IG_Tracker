import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Loader2, Plus, Upload, Flag } from "lucide-react";
import { ScheduleBlockModal } from "@/components/ScheduleBlockModal";
import { ImportMeetingsModal } from "@/components/ImportMeetingsModal";
import { RepeatIcon } from "lucide-react";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getWeekDates(date: Date): { start: Date; end: Date; days: Date[] } {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday
  const start = new Date(d.setDate(diff));
  start.setHours(0, 0, 0, 0);
  const days: Date[] = [];
  for (let i = 0; i < 5; i++) {
    const dd = new Date(start);
    dd.setDate(start.getDate() + i);
    days.push(dd);
  }
  const end = new Date(days[4]);
  return { start, end, days };
}

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function formatDayHeader(d: Date): string {
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

const HOURS_START = 8;
const HOURS_END = 18;
const SLOT_HEIGHT = 48; // px per 30-min slot
const TOTAL_SLOTS = (HOURS_END - HOURS_START) * 2;

function timeToSlot(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h - HOURS_START) * 2 + Math.floor(m / 30);
}

function slotToTime(slot: number): string {
  const h = HOURS_START + Math.floor(slot / 2);
  const m = (slot % 2) * 30;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function formatTimeLabel(hour: number): string {
  const ampm = hour >= 12 ? "PM" : "AM";
  const h = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
  return `${h} ${ampm}`;
}

// Color palette for projects
const PROJECT_COLORS = [
  { bg: "bg-blue-100 border-blue-300", text: "text-blue-800" },
  { bg: "bg-emerald-100 border-emerald-300", text: "text-emerald-800" },
  { bg: "bg-purple-100 border-purple-300", text: "text-purple-800" },
  { bg: "bg-amber-100 border-amber-300", text: "text-amber-800" },
  { bg: "bg-rose-100 border-rose-300", text: "text-rose-800" },
  { bg: "bg-cyan-100 border-cyan-300", text: "text-cyan-800" },
  { bg: "bg-indigo-100 border-indigo-300", text: "text-indigo-800" },
  { bg: "bg-orange-100 border-orange-300", text: "text-orange-800" },
];

const ACTIVITY_LABELS: Record<string, string> = {
  compliance_training: "Compliance Training",
  skill_development: "Skill Development",
  hr_admin: "HR / Admin",
  internal_meetings: "Internal Meetings",
  pto_sick: "PTO / Sick Leave",
  other: "Other",
};

function formatActivityLabel(type: string | null | undefined): string {
  if (!type) return "Non-Project";
  return ACTIVITY_LABELS[type] ?? type;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function Schedule() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selectedUserId, setSelectedUserId] = useState<number | undefined>(undefined);
  const [modalOpen, setModalOpen] = useState(false);
  const [editBlock, setEditBlock] = useState<any>(null);
  const [prefilledDate, setPrefilledDate] = useState<string | undefined>();
  const [prefilledTime, setPrefilledTime] = useState<string | undefined>();
  const [importModalOpen, setImportModalOpen] = useState(false);

  // Filter toggles
  const [showTasks, setShowTasks] = useState(true);
  const [showMeetings, setShowMeetings] = useState(true);
  const [showRoutine, setShowRoutine] = useState(true);
  const [showOther, setShowOther] = useState(true);
  const [showDeadlines, setShowDeadlines] = useState(true);

  // Projects list for Import Meetings tagging
  const { data: projectsList = [] } = trpc.projects.list.useQuery();

  const week = useMemo(() => getWeekDates(currentDate), [currentDate.toISOString().slice(0, 10)]);

  const { data: analysts = [] } = trpc.manager.analysts.useQuery(undefined, {
    enabled: isAdmin,
  });

  const targetUserId = selectedUserId ?? (isAdmin ? undefined : undefined);

  const { data: blocks = [], isLoading } = trpc.schedule.list.useQuery(
    {
      userId: targetUserId,
      startDate: formatDate(week.start),
      endDate: formatDate(week.end),
    },
    { enabled: true }
  );

  const { data: myTasks } = trpc.projects.myTasks.useQuery();
  const deliverables = myTasks?.deliverables ?? [];

  // Deliverable deadlines for the current week
  const { data: deadlineBlocks = [] } = trpc.schedule.deadlines.useQuery(
    {
      userId: targetUserId,
      startDate: formatDate(week.start),
      endDate: formatDate(week.end),
    },
    { enabled: true }
  );

  // Recurring task instances for the current week
  const { data: recurringInstances = [] } = trpc.recurringTasks.expand.useQuery(
    {
      startDate: formatDate(week.start),
      endDate: formatDate(week.end),
      userId: targetUserId,
    },
    { enabled: true }
  );

  // Merge real blocks + recurring virtual blocks, deduplicating by date+time
  const allBlocks = useMemo(() => {
    const realKeys = new Set(blocks.map((b) => `${b.date}:${b.startTime}`));
    const filteredRecurring = recurringInstances.filter(
      (r) => !realKeys.has(`${r.date}:${r.startTime}`)
    );
    const merged = [
      ...blocks,
      ...filteredRecurring.map((r) => ({
        ...r,
        deliverableName: r.name,
        projectName: null as string | null,
        projectId: null as number | null,
        portfolio: null as string | null,
      })),
    ];
    // Apply filter toggles
    return merged.filter(b => {
      if (b.blockType === "project") return showTasks;
      if (b.blockType === "meeting") return showMeetings;
      if (b.blockType === "routine") return showRoutine;
      return showOther; // other / non_project
    });
  }, [blocks, recurringInstances, showTasks, showMeetings, showRoutine, showOther]);

  // Build project color map (only for project blocks)
  const projectColorMap = useMemo(() => {
    const map = new Map<number, (typeof PROJECT_COLORS)[0]>();
    const projectIds = Array.from(new Set(
      allBlocks.filter((b) => b.blockType === "project" && b.projectId != null).map((b) => b.projectId as number)
    ));
    projectIds.forEach((pid, i) => {
      map.set(pid, PROJECT_COLORS[i % PROJECT_COLORS.length]);
    });
    return map;
  }, [allBlocks]);

  function prevWeek() {
    const d = new Date(currentDate);
    d.setDate(d.getDate() - 7);
    setCurrentDate(d);
  }

  function nextWeek() {
    const d = new Date(currentDate);
    d.setDate(d.getDate() + 7);
    setCurrentDate(d);
  }

  function goToday() {
    setCurrentDate(new Date());
  }

  function handleSlotClick(date: Date, slotIndex: number) {
    setPrefilledDate(formatDate(date));
    setPrefilledTime(slotToTime(slotIndex));
    setEditBlock(null);
    setModalOpen(true);
  }

  // State for recurring instance action menu
  const [recurringActionBlock, setRecurringActionBlock] = useState<any>(null);

  function handleBlockClick(block: any) {
    if ((block as any).isRecurring) {
      // For recurring virtual blocks, show skip/override options
      setRecurringActionBlock(block);
      return;
    }
    setEditBlock(block);
    setPrefilledDate(block.date);
    setPrefilledTime(block.startTime);
    setModalOpen(true);
  }

  function handleAddNew() {
    setEditBlock(null);
    setPrefilledDate(formatDate(week.days[0]));
    setPrefilledTime("09:00");
    setModalOpen(true);
  }

  const isToday = (d: Date) => formatDate(d) === formatDate(new Date());

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Weekly Schedule</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Plan your time across deliverables
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Select
              value={selectedUserId ? String(selectedUserId) : "all"}
              onValueChange={(v) => setSelectedUserId(v === "all" ? undefined : Number(v))}
            >
              <SelectTrigger className="w-[180px] h-8 text-sm">
                <SelectValue placeholder="All analysts" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">My Schedule</SelectItem>
                {analysts.map((a: any) => (
                  <SelectItem key={a.id} value={String(a.id)}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button size="sm" variant="outline" onClick={() => setImportModalOpen(true)} className="gap-1.5 text-purple-700 border-purple-200 hover:bg-purple-50">
            <Upload className="h-3.5 w-3.5" />
            Import Meetings
          </Button>
          <Button size="sm" variant="outline" onClick={handleAddNew} className="gap-1.5">
            <Plus className="h-3.5 w-3.5" />
            Add Block
          </Button>
        </div>
      </div>

      {/* Filter toggles */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-muted-foreground font-medium">Show:</span>
        {([
          { key: "tasks", label: "Tasks", color: "bg-blue-100 border-blue-300 text-blue-800", active: showTasks, toggle: () => setShowTasks(v => !v) },
          { key: "meetings", label: "Meetings", color: "bg-purple-100 border-purple-300 text-purple-800", active: showMeetings, toggle: () => setShowMeetings(v => !v) },
          { key: "routine", label: "Routine", color: "bg-teal-100 border-teal-300 text-teal-700", active: showRoutine, toggle: () => setShowRoutine(v => !v) },
          { key: "other", label: "Other", color: "bg-slate-100 border-slate-300 text-slate-600", active: showOther, toggle: () => setShowOther(v => !v) },
          { key: "deadlines", label: "Deadlines", color: "bg-orange-100 border-orange-300 text-orange-700", active: showDeadlines, toggle: () => setShowDeadlines(v => !v) },
        ] as const).map(f => (
          <button
            key={f.key}
            onClick={f.toggle}
            className={`px-2.5 py-0.5 rounded-full border text-xs font-medium transition-opacity ${
              f.active ? f.color : "bg-gray-50 border-gray-200 text-gray-400 opacity-60"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Week navigation */}
      <div className="flex items-center gap-2">
        <Button size="icon" variant="ghost" onClick={prevWeek} className="h-8 w-8">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button size="sm" variant="outline" onClick={goToday} className="gap-1.5 h-8">
          <CalendarIcon className="h-3.5 w-3.5" />
          Today
        </Button>
        <Button size="icon" variant="ghost" onClick={nextWeek} className="h-8 w-8">
          <ChevronRight className="h-4 w-4" />
        </Button>
        <span className="text-sm font-medium ml-2">
          {week.start.toLocaleDateString("en-US", { month: "long", day: "numeric" })} –{" "}
          {week.end.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
        </span>
      </div>

      {/* Calendar grid */}
      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="border rounded-lg overflow-hidden bg-card">
          {/* Day headers */}
          <div className="grid grid-cols-[60px_repeat(5,1fr)] border-b bg-muted/50">
            <div className="p-2" />
            {week.days.map((day) => (
              <div
                key={formatDate(day)}
                className={`p-2 text-center text-xs font-medium border-l ${
                  isToday(day) ? "bg-blue-50 text-blue-700 font-semibold" : "text-muted-foreground"
                }`}
              >
                {formatDayHeader(day)}
              </div>
            ))}
          </div>

          {/* Time grid */}
          <div className="grid grid-cols-[60px_repeat(5,1fr)] relative" style={{ height: TOTAL_SLOTS * SLOT_HEIGHT }}>
            {/* Time labels */}
            <div className="relative border-r">
              {Array.from({ length: HOURS_END - HOURS_START }, (_, i) => (
                <div
                  key={i}
                  className="absolute w-full text-right pr-2 text-[10px] text-muted-foreground -translate-y-1/2"
                  style={{ top: i * 2 * SLOT_HEIGHT }}
                >
                  {formatTimeLabel(HOURS_START + i)}
                </div>
              ))}
            </div>

            {/* Day columns */}
            {week.days.map((day, dayIdx) => {
              const dateStr = formatDate(day);
              const dayBlocks = allBlocks.filter((b) => b.date === dateStr);

              return (
                <div key={dateStr} className={`relative border-l ${isToday(day) ? "bg-blue-50/30" : ""}`}>
                  {/* Slot grid lines */}
                  {Array.from({ length: TOTAL_SLOTS }, (_, slotIdx) => (
                    <div
                      key={slotIdx}
                      className={`absolute w-full border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors ${
                        slotIdx % 2 === 0 ? "border-gray-200" : ""
                      }`}
                      style={{ top: slotIdx * SLOT_HEIGHT, height: SLOT_HEIGHT }}
                      onClick={() => handleSlotClick(day, slotIdx)}
                    />
                  ))}

                  {/* Deadline banners (shown at top of day column) */}
                  {showDeadlines && deadlineBlocks
                    .filter(d => d.deadline === dateStr)
                    .map(d => (
                      <div
                        key={`deadline-${d.id}`}
                        className="absolute left-1 right-1 rounded-md border border-orange-400 bg-orange-100 px-1.5 py-0.5 overflow-hidden z-10"
                        style={{ top: 2, height: 28 }}
                        title={`Deadline: ${d.name} (${d.projectName})`}
                      >
                        <div className="text-[10px] font-semibold text-orange-800 flex items-center gap-0.5 truncate">
                          <Flag className="w-2.5 h-2.5 shrink-0" />
                          {d.name}
                        </div>
                        <div className="text-[9px] text-orange-600 truncate">{d.projectName}</div>
                      </div>
                    ))
                  }

                  {/* Rendered blocks */}
                  {dayBlocks.map((block) => {
                    const startSlot = timeToSlot(block.startTime);
                    const endSlot = timeToSlot(block.endTime);
                    const top = startSlot * SLOT_HEIGHT;
                    const height = (endSlot - startSlot) * SLOT_HEIGHT;
                    const isRoutine = block.blockType === "routine";
                    const isMeeting = block.blockType === "meeting";
                    const isOther = block.blockType === "other" || block.blockType === "non_project";
                    const colors = isOther
                      ? { bg: "bg-slate-100 border-slate-300", text: "text-slate-600" }
                      : isMeeting
                        ? { bg: "bg-purple-100 border-purple-300", text: "text-purple-800" }
                        : isRoutine
                          ? { bg: "bg-teal-50 border-teal-300", text: "text-teal-700" }
                          : (block.projectId != null ? projectColorMap.get(block.projectId) : undefined) ?? PROJECT_COLORS[0];

                    return (
                      <div
                        key={block.id}
                        className={`absolute left-1 right-1 rounded-md border px-1.5 py-1 overflow-hidden cursor-pointer transition-shadow hover:shadow-md ${
                          (block as any).isRecurring
                            ? "border-dashed " + colors.bg
                            : colors.bg
                        }`}
                        style={{ top, height: Math.max(height, SLOT_HEIGHT / 2) }}
                        onClick={(e) => { e.stopPropagation(); handleBlockClick(block); }}
                      >
                        <div className={`text-[11px] font-semibold truncate flex items-center gap-0.5 ${colors.text}`}>
                          {(block as any).isRecurring && <RepeatIcon className="w-2.5 h-2.5 shrink-0 opacity-60" />}
                          {isOther ? formatActivityLabel(block.activityType) : isMeeting ? ((block as any).note || "Meeting") : isRoutine ? ((block as any).note || (block as any).name || "Routine") : (block.deliverableName ?? (block as any).name)}
                        </div>
                        {height >= SLOT_HEIGHT && (
                          <div className={`text-[10px] truncate ${colors.text} opacity-70`}>
                            {isMeeting
                              ? ((block as any).meetingProjectName ?? (block as any).projectName ?? "")
                              : (block.projectName ?? ((block as any).isRecurring ? "Recurring" : ""))}
                          </div>
                        )}
                        {height >= SLOT_HEIGHT * 1.5 && (
                          <div className="text-[10px] text-gray-500 mt-0.5">
                            {block.startTime} – {block.endTime}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Legend */}
      {blocks.length > 0 && (
        <div className="flex flex-wrap gap-3 text-xs">
          {Array.from(projectColorMap.entries()).map(([pid, colors]) => {
            const projName = blocks.find((b) => b.projectId === pid)?.projectName ?? "Unknown";
            return (
              <div key={pid} className="flex items-center gap-1.5">
                <div className={`w-3 h-3 rounded-sm border ${colors.bg}`} />
                <span className="text-muted-foreground">{projName}</span>
              </div>
            );
          })}
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm bg-teal-50 border border-teal-300" />
            <span className="text-muted-foreground">Routine</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm bg-purple-100 border border-purple-300" />
            <span className="text-muted-foreground">Meetings</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm bg-slate-100 border border-slate-300" />
            <span className="text-muted-foreground">Other</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm bg-orange-100 border border-orange-400" />
            <span className="text-muted-foreground">Deadlines</span>
          </div>
          <div className="flex items-center gap-1.5 ml-4">
            <div className="w-3 h-3 rounded-sm bg-gray-100 border border-gray-200" />
            <span className="text-muted-foreground">Unallocated</span>
          </div>
        </div>
      )}

      {/* Import Meetings Modal */}
      <ImportMeetingsModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        projects={projectsList.map((p: any) => ({ id: p.id, name: p.name }))}
      />

      {/* Modal */}
      <ScheduleBlockModal
        open={modalOpen}
        onClose={() => { setModalOpen(false); setEditBlock(null); }}
        editBlock={editBlock}
        deliverables={deliverables}
        projects={projectsList.map((p: any) => ({ id: p.id, name: p.name, deliverables: p.deliverables ?? [] }))}
        prefilledDate={prefilledDate}
        prefilledTime={prefilledTime}
      />

      {/* Recurring instance action dialog */}
      {recurringActionBlock && (
        <RecurringInstanceActionDialog
          block={recurringActionBlock}
          onClose={() => setRecurringActionBlock(null)}
        />
      )}
    </div>
  );
}

// ─── Recurring instance action dialog ────────────────────────────────────────

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

function RecurringInstanceActionDialog({ block, onClose }: { block: any; onClose: () => void }) {
  const utils = trpc.useUtils();
  const addException = trpc.recurringTasks.addException.useMutation({
    onSuccess: () => {
      utils.recurringTasks.expand.invalidate();
      toast.success("Occurrence updated");
      onClose();
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RepeatIcon className="w-4 h-4" />
            {block.name}
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          {block.date} &bull; {block.startTime} – {block.endTime}
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          This is a recurring block. What would you like to do with this occurrence?
        </p>
        <div className="flex flex-col gap-2 mt-2">
          <Button
            variant="outline"
            className="justify-start text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
            onClick={() =>
              addException.mutate({
                recurringTaskId: block.recurringTaskId,
                exceptionDate: block.date,
                type: "skip",
              })
            }
            disabled={addException.isPending}
          >
            Skip this occurrence
          </Button>
          <Button
            variant="outline"
            className="justify-start"
            onClick={() => {
              // Navigate to Routine Tasks to edit the rule
              window.location.href = "/routine-tasks";
            }}
          >
            Edit the recurring rule
          </Button>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
