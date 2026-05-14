import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { Loader2, RepeatIcon, Briefcase, Coffee, CalendarClock } from "lucide-react";
import { toast } from "sonner";

// ─── Constants ────────────────────────────────────────────────────────────────

const OTHER_ACTIVITY_TYPES = [
  { value: "compliance_training", label: "Compliance Training" },
  { value: "skill_development", label: "Skill Development / Learning" },
  { value: "hr_admin", label: "HR / Admin" },
  { value: "internal_meetings", label: "Internal Meetings (non-project)" },
  { value: "pto_sick", label: "PTO / Sick Leave" },
  { value: "other", label: "Other" },
] as const;

const FREQ_OPTIONS = [
  { value: "daily", label: "Daily (every workday)" },
  { value: "weekly", label: "Weekly" },
  { value: "biweekly", label: "Bi-weekly" },
  { value: "monthly", label: "Monthly (same day of month)" },
  { value: "custom", label: "Custom (pick specific days)" },
];

const DAYS = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 0, label: "Sun" },
];

type BlockType = "project" | "routine" | "other";

// ─── Component ────────────────────────────────────────────────────────────────

interface Props {
  open: boolean;
  onClose: () => void;
  editTask?: any | null;
}

export function RecurringTaskModal({ open, onClose, editTask }: Props) {
  const [name, setName] = useState("");
  const [blockType, setBlockType] = useState<BlockType>("routine");
  const [activityType, setActivityType] = useState("");
  const [activityNote, setActivityNote] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [frequency, setFrequency] = useState("weekly");
  const [customDays, setCustomDays] = useState<number[]>([1]);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState("");

  const utils = trpc.useUtils();

  useEffect(() => {
    if (!open) return;
    if (editTask) {
      setName(editTask.name ?? "");
      // Map legacy 'non_project' → 'other'
      const bt: BlockType = editTask.blockType === "non_project" ? "other" : (editTask.blockType ?? "routine");
      setBlockType(bt);
      setActivityType(editTask.activityType ?? "");
      setActivityNote(editTask.activityNote ?? "");
      setStartTime(editTask.startTime ?? "09:00");
      setEndTime(editTask.endTime ?? "10:00");
      setFrequency(editTask.frequency ?? "weekly");
      setCustomDays(editTask.customDays ? JSON.parse(editTask.customDays) : [1]);
      setStartDate(editTask.startDate ?? new Date().toISOString().slice(0, 10));
      setEndDate(editTask.endDate ?? "");
    } else {
      setName("");
      setBlockType("routine");
      setActivityType("");
      setActivityNote("");
      setStartTime("09:00");
      setEndTime("10:00");
      setFrequency("weekly");
      setCustomDays([1]);
      setStartDate(new Date().toISOString().slice(0, 10));
      setEndDate("");
    }
  }, [editTask, open]);

  const create = trpc.recurringTasks.create.useMutation({
    onSuccess: () => {
      utils.recurringTasks.list.invalidate();
      utils.recurringTasks.expand.invalidate();
      toast.success("Routine task created");
      onClose();
    },
    onError: (e) => toast.error(e.message),
  });

  const update = trpc.recurringTasks.update.useMutation({
    onSuccess: () => {
      utils.recurringTasks.list.invalidate();
      utils.recurringTasks.expand.invalidate();
      toast.success("Routine task updated");
      onClose();
    },
    onError: (e) => toast.error(e.message),
  });

  function toggleDay(day: number) {
    setCustomDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) { toast.error("Name is required"); return; }
    if (endTime <= startTime) { toast.error("End time must be after start time"); return; }
    if (frequency === "custom" && customDays.length === 0) {
      toast.error("Select at least one day for custom frequency");
      return;
    }

    const payload = {
      name: name.trim(),
      blockType,
      activityType: blockType === "other" ? (activityType as any) || null : null,
      activityNote: blockType === "other" && activityType === "other" ? activityNote || null : null,
      startTime,
      endTime,
      frequency: frequency as any,
      customDays: frequency === "custom" ? customDays : undefined,
      startDate,
      endDate: endDate || null,
    };

    if (editTask) {
      update.mutate({ id: editTask.id, ...payload });
    } else {
      create.mutate(payload);
    }
  }

  const isPending = create.isPending || update.isPending;

  const activeBtnClass = (type: BlockType) =>
    blockType === type
      ? type === "project"
        ? "bg-[#1F3864] text-white border-[#1F3864]"
        : type === "routine"
          ? "bg-teal-600 text-white border-teal-600"
          : "bg-slate-600 text-white border-slate-600"
      : "bg-white text-gray-600 border-gray-200 hover:border-gray-300";

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#1F3864]">
            <RepeatIcon className="w-5 h-5" />
            {editTask ? "Edit Routine Task" : "New Routine Task"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Name */}
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase">Task Name</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Investment Committee"
              className="mt-1"
              maxLength={200}
              required
            />
          </div>

          {/* Block type toggle — three options */}
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase">Category</label>
            <div className="grid grid-cols-3 gap-2 mt-1">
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
                onClick={() => setBlockType("other")}
                className={`flex flex-col items-center justify-center gap-1 px-2 py-2.5 rounded-lg border text-xs font-medium transition-colors ${activeBtnClass("other")}`}
              >
                <Coffee className="w-4 h-4" />
                Other
              </button>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {blockType === "project" && "Work tied to a specific project deliverable."}
              {blockType === "routine" && "Productive recurring activities — committees, standups, reporting."}
              {blockType === "other" && "Non-productive time — training, HR, admin, PTO, etc."}
            </p>
          </div>

          {/* Other: activity type */}
          {blockType === "other" && (
            <>
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase">Activity Category</label>
                <Select value={activityType} onValueChange={setActivityType}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select category..." />
                  </SelectTrigger>
                  <SelectContent>
                    {OTHER_ACTIVITY_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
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

          {/* Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground uppercase">Start Time</label>
              <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="mt-1" step="1800" required />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground uppercase">End Time</label>
              <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="mt-1" step="1800" required />
            </div>
          </div>

          {/* Frequency */}
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase">Frequency</label>
            <Select value={frequency} onValueChange={setFrequency}>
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

          {/* Custom days picker */}
          {frequency === "custom" && (
            <div>
              <label className="text-xs font-medium text-muted-foreground uppercase">Days of Week</label>
              <div className="flex gap-1.5 mt-1 flex-wrap">
                {DAYS.map((d) => (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() => toggleDay(d.value)}
                    className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
                      customDays.includes(d.value)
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

          {/* Date range */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground uppercase">Starts On</label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="mt-1" required />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground uppercase">Ends On (optional)</label>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="mt-1" />
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={isPending} className="bg-[#1F3864] hover:bg-[#162b50]">
              {isPending && <Loader2 className="w-4 h-4 animate-spin mr-1" />}
              {editTask ? "Update" : "Create"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
