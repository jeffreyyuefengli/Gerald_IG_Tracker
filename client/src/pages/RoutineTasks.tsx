import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { trpc } from "@/lib/trpc";
import { Plus, Pause, Play, Pencil, Trash2, RepeatIcon, Clock, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { RecurringTaskModal } from "@/components/RecurringTaskModal";

// ─── Helpers ─────────────────────────────────────────────────────────────────

const FREQ_LABELS: Record<string, string> = {
  daily: "Daily (workdays)",
  weekly: "Weekly",
  biweekly: "Bi-weekly",
  monthly: "Monthly",
  custom: "Custom days",
};

const ACTIVITY_LABELS: Record<string, string> = {
  compliance_training: "Compliance Training",
  skill_development: "Skill Development",
  hr_admin: "HR / Admin",
  internal_meetings: "Internal Meetings",
  pto_sick: "PTO / Sick Leave",
  other: "Other",
};

function nextOccurrence(task: {
  frequency: string;
  startDate: string;
  customDays?: string | null;
  isPaused: boolean;
}): string {
  if (task.isPaused) return "Paused";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const customDays: number[] = task.customDays ? JSON.parse(task.customDays) : [];
  const anchor = new Date(task.startDate + "T00:00:00");

  for (let i = 0; i <= 60; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const dow = d.getDay();
    let fires = false;
    switch (task.frequency) {
      case "daily":
        fires = dow >= 1 && dow <= 5;
        break;
      case "weekly":
        fires = dow === anchor.getDay();
        break;
      case "biweekly": {
        if (dow === anchor.getDay()) {
          const diffWeeks = Math.round((d.getTime() - anchor.getTime()) / (7 * 86400000));
          fires = diffWeeks % 2 === 0;
        }
        break;
      }
      case "monthly":
        fires = d.getDate() === anchor.getDate();
        break;
      case "custom":
        fires = customDays.includes(dow);
        break;
    }
    if (fires) {
      return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    }
  }
  return "—";
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function RoutineTasks() {
  const [modalOpen, setModalOpen] = useState(false);
  const [editTask, setEditTask] = useState<any>(null);

  const { data: tasks = [], isLoading } = trpc.recurringTasks.list.useQuery();
  const utils = trpc.useUtils();

  const setPaused = trpc.recurringTasks.setPaused.useMutation({
    onSuccess: () => utils.recurringTasks.list.invalidate(),
    onError: (e) => toast.error(e.message),
  });

  const deleteTask = trpc.recurringTasks.delete.useMutation({
    onSuccess: () => {
      utils.recurringTasks.list.invalidate();
      toast.success("Recurring task deleted");
    },
    onError: (e) => toast.error(e.message),
  });

  function handleEdit(task: any) {
    setEditTask(task);
    setModalOpen(true);
  }

  function handleNew() {
    setEditTask(null);
    setModalOpen(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-foreground flex items-center gap-2">
            <RepeatIcon className="w-6 h-6 text-[#1F3864]" />
            Routine Tasks
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Recurring schedule blocks that auto-populate your weekly calendar
          </p>
        </div>
        <Button onClick={handleNew} className="bg-[#1F3864] hover:bg-[#162b50] gap-2">
          <Plus className="w-4 h-4" />
          New Routine Task
        </Button>
      </div>

      <RecurringTaskModal
        open={modalOpen}
        onClose={() => { setModalOpen(false); setEditTask(null); }}
        editTask={editTask}
      />

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : tasks.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <RepeatIcon className="w-10 h-10 text-muted-foreground mx-auto mb-3 opacity-40" />
            <p className="text-muted-foreground font-medium">No routine tasks yet</p>
            <p className="text-sm text-muted-foreground mt-1">
              Create recurring blocks for committees, standups, or daily habits — they'll appear automatically on your weekly schedule.
            </p>
            <Button onClick={handleNew} variant="outline" className="mt-4 gap-2">
              <Plus className="w-4 h-4" />
              Create your first routine task
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {tasks.map((task) => (
            <Card key={task.id} className={task.isPaused ? "opacity-60" : ""}>
              <CardContent className="py-4 px-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-foreground truncate">{task.name}</span>
                      {task.isPaused && (
                        <Badge variant="secondary" className="text-xs">Paused</Badge>
                      )}
                      <Badge
                        variant="outline"
                        className={
                          task.blockType === "project"
                            ? "text-blue-700 border-blue-200 bg-blue-50 text-xs"
                            : "text-slate-600 border-slate-200 bg-slate-50 text-xs"
                        }
                      >
                        {task.blockType === "project"
                          ? "Project Task"
                          : (task.activityType ? ACTIVITY_LABELS[task.activityType] ?? task.activityType : "Non-Project")}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-4 mt-2 text-sm text-muted-foreground flex-wrap">
                      <span className="flex items-center gap-1">
                        <RepeatIcon className="w-3.5 h-3.5" />
                        {FREQ_LABELS[task.frequency] ?? task.frequency}
                        {task.frequency === "custom" && task.customDays && (() => {
                          const days = JSON.parse(task.customDays);
                          const names = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
                          return ` (${days.map((d: number) => names[d]).join(", ")})`;
                        })()}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {task.startTime} – {task.endTime}
                      </span>
                      <span className="text-xs">
                        Next: <span className="font-medium text-foreground">{nextOccurrence(task)}</span>
                      </span>
                      {task.endDate && (
                        <span className="text-xs">Ends: {new Date(task.endDate).toLocaleDateString()}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      title={task.isPaused ? "Resume" : "Pause"}
                      onClick={() => setPaused.mutate({ id: task.id, isPaused: !task.isPaused })}
                      disabled={setPaused.isPending}
                    >
                      {task.isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      title="Edit"
                      onClick={() => handleEdit(task)}
                    >
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                      title="Delete"
                      onClick={() => {
                        if (confirm(`Delete "${task.name}"? This cannot be undone.`)) {
                          deleteTask.mutate({ id: task.id });
                        }
                      }}
                      disabled={deleteTask.isPending}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
