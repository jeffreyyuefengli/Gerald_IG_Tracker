import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { Loader2, Trash2, Clock, Briefcase, Coffee, RepeatIcon, CalendarClock, Users } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Deliverable {
  id: number;
  name: string;
  projectName?: string;
  status?: string;
}

interface ScheduleBlock {
  id: number;
  deliverableId?: number | null;
  blockType?: string;
  activityType?: string | null;
  activityNote?: string | null;
  date: string;
  startTime: string;
  endTime: string;
  note?: string | null;
  meetingProjectId?: number | null;
  meetingDeliverableId?: number | null;
}

interface Project {
  id: number;
  name: string;
  deliverables?: Deliverable[];
}

interface Props {
  open: boolean;
  onClose: () => void;
  editBlock?: ScheduleBlock | null;
  deliverables: Deliverable[];
  projects?: Project[];
  prefilledDate?: string;
  prefilledTime?: string;
  prefilledDeliverableId?: number;
}

const FREQ_OPTIONS = [
  { value: "daily", label: "Daily (every workday)" },
  { value: "weekly", label: "Weekly" },
  { value: "biweekly", label: "Bi-weekly" },
  { value: "monthly", label: "Monthly (same day of month)" },
  { value: "custom", label: "Custom (pick specific days)" },
] as const;

const DAYS = [
  { value: 1, label: "Mon" }, { value: 2, label: "Tue" }, { value: 3, label: "Wed" },
  { value: 4, label: "Thu" }, { value: 5, label: "Fri" },
] as const;

const OTHER_ACTIVITY_TYPES = [
  { value: "compliance_training", label: "Compliance Training" },
  { value: "skill_development", label: "Skill Development / Learning" },
  { value: "hr_admin", label: "HR / Admin" },
  { value: "internal_meetings", label: "Internal Meetings (non-project)" },
  { value: "pto_sick", label: "PTO / Sick Leave" },
  { value: "other", label: "Other" },
] as const;

type BlockType = "project" | "routine" | "other" | "meeting";

// ─── Component ────────────────────────────────────────────────────────────────

export function ScheduleBlockModal({
  open,
  onClose,
  editBlock,
  deliverables,
  projects = [],
  prefilledDate,
  prefilledTime,
  prefilledDeliverableId,
}: Props) {
  const [blockType, setBlockType] = useState<BlockType>("project");
  const [deliverableId, setDeliverableId] = useState<string>("");
  const [activityType, setActivityType] = useState<string>("");
  const [activityNote, setActivityNote] = useState("");
  const [meetingProjectId, setMeetingProjectId] = useState<string>("");
  const [meetingDeliverableId, setMeetingDeliverableId] = useState<string>("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [note, setNote] = useState("");
  // Recurrence state
  const [makeRecurring, setMakeRecurring] = useState(false);
  const [recurFrequency, setRecurFrequency] = useState<string>("weekly");
  const [recurCustomDays, setRecurCustomDays] = useState<number[]>([1]);
  const [recurEndDate, setRecurEndDate] = useState("");

  const utils = trpc.useUtils();

  useEffect(() => {
    if (!open) return;
    if (editBlock) {
      // Map legacy 'non_project' to 'other' for display
      const bt = editBlock.blockType === "non_project" ? "other" : ((editBlock.blockType as BlockType) ?? "project");
      setBlockType(bt);
      setDeliverableId(editBlock.deliverableId ? String(editBlock.deliverableId) : "");
      setActivityType(editBlock.activityType ?? "");
      setActivityNote(editBlock.activityNote ?? "");
      setDate(editBlock.date);
      setStartTime(editBlock.startTime);
      setEndTime(editBlock.endTime);
      setNote(editBlock.note ?? "");
      setMeetingProjectId(editBlock.meetingProjectId ? String(editBlock.meetingProjectId) : "");
      setMeetingDeliverableId(editBlock.meetingDeliverableId ? String(editBlock.meetingDeliverableId) : "");
    } else {
      setBlockType("project");
      setDeliverableId(prefilledDeliverableId ? String(prefilledDeliverableId) : "");
      setActivityType("");
      setActivityNote("");
      setDate(prefilledDate ?? new Date().toISOString().slice(0, 10));
      const st = prefilledTime ?? "09:00";
      setStartTime(st);
      const [h, m] = st.split(":").map(Number);
      const endH = Math.min(h + 1, 18);
      setEndTime(`${String(endH).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
      setNote("");
      setMakeRecurring(false);
      setRecurFrequency("weekly");
      setRecurCustomDays([1]);
      setRecurEndDate("");
      setMeetingProjectId("");
      setMeetingDeliverableId("");
    }
  }, [editBlock, prefilledDate, prefilledTime, prefilledDeliverableId, open]);

  const createRecurring = trpc.recurringTasks.create.useMutation({
    onSuccess: () => {
      utils.recurringTasks.list.invalidate();
      utils.recurringTasks.expand.invalidate();
      toast.success("Recurring task created — it will appear on your schedule automatically");
      onClose();
    },
    onError: (err) => toast.error(err.message),
  });

  const createBlock = trpc.schedule.create.useMutation({
    onSuccess: () => {
      utils.schedule.list.invalidate();
      utils.projects.myTasks.invalidate();
      toast.success("Time block added");
      onClose();
    },
    onError: (err) => toast.error(err.message),
  });

  const updateBlock = trpc.schedule.update.useMutation({
    onSuccess: () => {
      utils.schedule.list.invalidate();
      utils.projects.myTasks.invalidate();
      toast.success("Time block updated");
      onClose();
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteBlock = trpc.schedule.delete.useMutation({
    onSuccess: () => {
      utils.schedule.list.invalidate();
      utils.projects.myTasks.invalidate();
      toast.success("Time block deleted");
      onClose();
    },
    onError: (err) => toast.error(err.message),
  });

  function toggleRecurDay(day: number) {
    setRecurCustomDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (endTime <= startTime) {
      toast.error("End time must be after start time");
      return;
    }

    // If creating a recurring task, use the recurringTasks.create procedure instead
    if (!editBlock && makeRecurring) {
      if (recurFrequency === "custom" && recurCustomDays.length === 0) {
        toast.error("Select at least one day for custom frequency");
        return;
      }
      const name = blockType === "project"
        ? (deliverables.find((d) => String(d.id) === deliverableId)?.name ?? "Project Task")
        : blockType === "routine"
          ? (note || "Routine Activity")
          : (activityType || "Other Activity");
      createRecurring.mutate({
        name,
        blockType: blockType as "project" | "routine" | "other",
        deliverableId: blockType === "project" && deliverableId ? Number(deliverableId) : null,
        activityType: blockType === "other" ? (activityType as any) || null : null,
        activityNote: blockType === "other" && activityType === "other" ? activityNote || null : null,
        startTime,
        endTime,
        frequency: recurFrequency as any,
        customDays: recurFrequency === "custom" ? recurCustomDays : undefined,
        startDate: date,
        endDate: recurEndDate || null,
      });
      return;
    }

    if (editBlock) {
      updateBlock.mutate({
        id: editBlock.id,
        deliverableId: blockType === "project" && deliverableId ? Number(deliverableId) : null,
        activityType: blockType === "other" ? (activityType as any) || undefined : undefined,
        activityNote: blockType === "other" ? activityNote || null : null,
        date,
        startTime,
        endTime,
        note: note || null,
        meetingProjectId: blockType === "meeting" ? (meetingProjectId ? Number(meetingProjectId) : null) : undefined,
        meetingDeliverableId: blockType === "meeting" ? (meetingDeliverableId ? Number(meetingDeliverableId) : null) : undefined,
      });
      return;
    }

    if (blockType === "project") {
      if (!deliverableId) {
        toast.error("Please select a deliverable");
        return;
      }
      createBlock.mutate({
        blockType: "project",
        deliverableId: Number(deliverableId),
        date,
        startTime,
        endTime,
        note: note || undefined,
      });
    } else if (blockType === "routine") {
      createBlock.mutate({
        blockType: "routine",
        date,
        startTime,
        endTime,
        note: note || undefined,
      });
    } else if (blockType === "meeting") {
      createBlock.mutate({
        blockType: "meeting",
        date,
        startTime,
        endTime,
        note: note || undefined,
        meetingProjectId: meetingProjectId ? Number(meetingProjectId) : undefined,
        meetingDeliverableId: meetingDeliverableId ? Number(meetingDeliverableId) : undefined,
      });
    } else {
      if (!activityType) {
        toast.error("Please select an activity type");
        return;
      }
      createBlock.mutate({
        blockType: "other",
        activityType: activityType as any,
        activityNote: activityNote || undefined,
        date,
        startTime,
        endTime,
        note: note || undefined,
      });
    }
  }

  const isPending = createBlock.isPending || updateBlock.isPending || createRecurring.isPending;
  const availableDeliverables = deliverables.filter((d) => d.status !== "Completed");

  // Color accent per block type
  const accentClass = blockType === "project"
    ? "bg-[#1F3864] hover:bg-[#162b50]"
    : blockType === "routine"
      ? "bg-teal-600 hover:bg-teal-700"
      : blockType === "meeting"
        ? "bg-purple-600 hover:bg-purple-700"
        : "bg-slate-600 hover:bg-slate-700";

  const activeBtnClass = (type: BlockType) =>
    blockType === type
      ? type === "project"
        ? "bg-[#1F3864] text-white border-[#1F3864]"
        : type === "routine"
          ? "bg-teal-600 text-white border-teal-600"
          : type === "meeting"
            ? "bg-purple-600 text-white border-purple-600"
            : "bg-slate-600 text-white border-slate-600"
      : "bg-white text-gray-600 border-gray-200 hover:border-gray-300";

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#1F3864]">
            <Clock className="w-5 h-5" />
            {editBlock ? "Edit Time Block" : "Schedule Time"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Block type toggle — four options */}
          {!editBlock && (
            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setBlockType("project")}
                className={`flex flex-col items-center justify-center gap-1 px-2 py-2.5 rounded-lg border text-xs font-medium transition-colors ${activeBtnClass("project")}`}
              >
                <Briefcase className="w-4 h-4" />
                Projects
              </button>
              <button
                type="button"
                onClick={() => setBlockType("routine")}
                className={`flex flex-col items-center justify-center gap-1 px-2 py-2.5 rounded-lg border text-xs font-medium transition-colors ${activeBtnClass("routine")}`}
              >
                <CalendarClock className="w-4 h-4" />
                Routine
              </button>
              <button
                type="button"
                onClick={() => setBlockType("meeting")}
                className={`flex flex-col items-center justify-center gap-1 px-2 py-2.5 rounded-lg border text-xs font-medium transition-colors ${activeBtnClass("meeting")}`}
              >
                <Users className="w-4 h-4" />
                Meetings
              </button>
              <button
                type="button"
                onClick={() => setBlockType("other")}
                className={`flex flex-col items-center justify-center gap-1 px-2 py-2.5 rounded-lg border text-xs font-medium transition-colors ${activeBtnClass("other")}`}
              >
                <Coffee className="w-4 h-4" />
                Other
              </button>
            </div>
          )}

          {/* Category description */}
          {!editBlock && (
            <p className="text-xs text-muted-foreground -mt-1">
              {blockType === "project" && "Work tied to a specific project deliverable."}
              {blockType === "routine" && "Productive recurring activities — committees, standups, reporting."}
              {blockType === "meeting" && "Meetings — optionally tag to a project for time allocation."}
              {blockType === "other" && "Non-productive time — training, HR, admin, PTO, etc."}
            </p>
          )}

          {/* Project block: deliverable selector */}
          {blockType === "project" && (
            <div>
              <label className="text-xs font-medium text-muted-foreground uppercase">Deliverable</label>
              <Select value={deliverableId} onValueChange={setDeliverableId}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select a deliverable..." />
                </SelectTrigger>
                <SelectContent>
                  {availableDeliverables.map((d) => (
                    <SelectItem key={d.id} value={String(d.id)}>
                      <div className="flex flex-col">
                        <span>{d.name}</span>
                        {d.projectName && (
                          <span className="text-xs text-muted-foreground">{d.projectName}</span>
                        )}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Meeting block: optional project + deliverable pickers */}
          {blockType === "meeting" && (
            <div className="space-y-2">
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase">Tag to Project (optional)</label>
                <Select
                  value={meetingProjectId || "none"}
                  onValueChange={(v) => {
                    setMeetingProjectId(v === "none" ? "" : v);
                    setMeetingDeliverableId("");
                  }}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="No project (general meeting)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No project (general meeting)</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {meetingProjectId && (() => {
                const proj = projects.find((p) => String(p.id) === meetingProjectId);
                const delivs = proj?.deliverables ?? [];
                return delivs.length > 0 ? (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground uppercase">Tag to Deliverable (optional)</label>
                    <Select
                      value={meetingDeliverableId || "none"}
                      onValueChange={(v) => setMeetingDeliverableId(v === "none" ? "" : v)}
                    >
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder="No specific deliverable" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No specific deliverable</SelectItem>
                        {delivs.map((d) => (
                          <SelectItem key={d.id} value={String(d.id)}>{d.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null;
              })()}
            </div>
          )}

          {/* Other block: activity type + description */}
          {blockType === "other" && (
            <>
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase">Activity Type</label>
                <Select value={activityType} onValueChange={setActivityType}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select activity type..." />
                  </SelectTrigger>
                  <SelectContent>
                    {OTHER_ACTIVITY_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {activityType === "other" && (
                <div>
                  <label className="text-xs font-medium text-muted-foreground uppercase">Description</label>
                  <Input
                    value={activityNote}
                    onChange={(e) => setActivityNote(e.target.value)}
                    placeholder="Describe the activity..."
                    className="mt-1"
                    maxLength={200}
                  />
                </div>
              )}
            </>
          )}

          {/* Date */}
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase">Date</label>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1"
              required
            />
          </div>

          {/* Time range */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground uppercase">Start Time</label>
              <Input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1"
                min="06:00"
                max="22:00"
                step="1800"
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground uppercase">End Time</label>
              <Input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="mt-1"
                min="06:00"
                max="22:00"
                step="1800"
                required
              />
            </div>
          </div>

          {/* Note */}
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase">
              {blockType === "routine" ? "Activity name / note" : "Note (optional)"}
            </label>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={blockType === "routine" ? "e.g. Investment Committee, Weekly Standup..." : "What will you work on?"}
              className="mt-1 min-h-[60px]"
              maxLength={500}
            />
          </div>

          {/* Make recurring toggle (only when creating) */}
          {!editBlock && (
            <div className="flex items-center justify-between rounded-lg border px-3 py-2.5 bg-muted/30">
              <div className="flex items-center gap-2">
                <RepeatIcon className="w-4 h-4 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">Make recurring</p>
                  <p className="text-xs text-muted-foreground">Auto-populate this block every week</p>
                </div>
              </div>
              <Switch checked={makeRecurring} onCheckedChange={setMakeRecurring} />
            </div>
          )}

          {/* Recurrence options */}
          {!editBlock && makeRecurring && (
            <div className="space-y-3 rounded-lg border px-3 py-3 bg-muted/20">
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase">Frequency</label>
                <Select value={recurFrequency} onValueChange={setRecurFrequency}>
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FREQ_OPTIONS.map((f) => (
                      <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {recurFrequency === "custom" && (
                <div>
                  <label className="text-xs font-medium text-muted-foreground uppercase">Days of Week</label>
                  <div className="flex gap-1.5 mt-1">
                    {DAYS.map((d) => (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() => toggleRecurDay(d.value)}
                        className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
                          recurCustomDays.includes(d.value)
                            ? "bg-[#1F3864] text-white border-[#1F3864]"
                            : "bg-white text-gray-600 border-gray-200 hover:border-gray-400"
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase">End Date (optional)</label>
                <Input type="date" value={recurEndDate} onChange={(e) => setRecurEndDate(e.target.value)} className="mt-1" />
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between pt-2">
            {editBlock ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-red-500 hover:text-red-700 hover:bg-red-50"
                onClick={() => deleteBlock.mutate({ id: editBlock.id })}
                disabled={deleteBlock.isPending}
              >
                <Trash2 className="w-4 h-4 mr-1" />
                Delete
              </Button>
            ) : (
              <div />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} className={accentClass}>
                {isPending && <Loader2 className="w-4 h-4 animate-spin mr-1" />}
                {editBlock ? "Update" : makeRecurring ? "Create Recurring" : "Add Block"}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
