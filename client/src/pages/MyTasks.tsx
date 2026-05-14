import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import {
  AlertCircle, CheckCircle2, Circle, Clock, FolderOpen, LayoutGrid, List, Loader2, Paperclip, XCircle, TrendingUp, Briefcase, RefreshCw, MoreHorizontal,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { DeliverableDetailModal, type DeliverableInfo } from "@/components/DeliverableDetailModal";
import { PriorityBadge, PRIORITY_ORDER } from "@/components/PriorityBadge";

/** Get Monday and Friday of the current week as YYYY-MM-DD strings */
function getCurrentWeekRange(): { startDate: string; endDate: string } {
  const today = new Date();
  const dow = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1));
  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);
  const fmt = (d: Date) => d.toISOString().split("T")[0];
  return { startDate: fmt(monday), endDate: fmt(friday) };
}
const WEEK_RANGE = getCurrentWeekRange();

type DayBar = { label: string; projectHours: number; routineHours: number; otherHours: number; totalHours: number };

function WorkloadBarChart({ days }: { days: DayBar[] }) {
  const maxHours = Math.max(8, ...days.map(d => d.totalHours));
  return (
    <div className="flex items-end gap-1.5 h-20 w-full">
      {days.map(day => {
        const total = day.projectHours + day.routineHours + day.otherHours;
        const barPct = Math.min((total / maxHours) * 100, 100);
        const projShare = total > 0 ? (day.projectHours / total) * 100 : 0;
        const routShare = total > 0 ? (day.routineHours / total) * 100 : 0;
        const othShare = total > 0 ? (day.otherHours / total) * 100 : 0;
        return (
          <div key={day.label} className="flex-1 flex flex-col items-center gap-0.5">
            <div className="w-full flex flex-col justify-end" style={{ height: 64 }}>
              <div
                title={`${day.label}: ${total.toFixed(1)}h (project ${day.projectHours}h, routine ${day.routineHours}h, other ${day.otherHours}h)`}
                className="w-full rounded-sm overflow-hidden flex flex-col-reverse"
                style={{ height: `${Math.max(barPct, total > 0 ? 4 : 0)}%` }}
              >
                <div className="w-full bg-[#1F3864]" style={{ height: `${projShare}%` }} />
                <div className="w-full bg-teal-400" style={{ height: `${routShare}%` }} />
                <div className="w-full bg-gray-300" style={{ height: `${othShare}%` }} />
              </div>
            </div>
            <span className="text-[10px] text-muted-foreground">{day.label}</span>
          </div>
        );
      })}
    </div>
  );
}

const STATUS_ICONS: Record<string, React.ReactNode> = {
  "Not Started": <Circle className="h-4 w-4 text-gray-400" />,
  "In Progress": <Clock className="h-4 w-4 text-blue-500" />,
  "Completed": <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
  "Blocked": <XCircle className="h-4 w-4 text-red-500" />,
};

const STATUS_COLORS: Record<string, string> = {
  "Not Started": "bg-gray-50 text-gray-600 border-gray-200",
  "In Progress": "bg-blue-50 text-blue-700 border-blue-200",
  "Completed": "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Blocked": "bg-red-50 text-red-700 border-red-200",
};

function useViewPreference(key: string, defaultView: "card" | "list"): [string, (v: "card" | "list") => void] {
  const stored = typeof window !== "undefined" ? (localStorage.getItem(key) as "card" | "list" | null) : null;
  const [view, setViewState] = useState<"card" | "list">(stored ?? defaultView);
  const setView = (v: "card" | "list") => {
    localStorage.setItem(key, v);
    setViewState(v);
  };
  return [view, setView];
}

export default function MyTasks() {
  const [, setLocation] = useLocation();
  const [statusFilter, setStatusFilter] = useState("All");
  const [view, setView] = useViewPreference("myTasksView", "card");
  const [selectedDeliverable, setSelectedDeliverable] = useState<DeliverableInfo | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [logHours, setLogHours] = useState("");
  const [logNotes, setLogNotes] = useState("");
  const utils = trpc.useUtils();
  const { user } = useAuth();

  const { data, isLoading } = trpc.projects.myTasks.useQuery();

  // Personal workload for this week
  const { data: workload, isLoading: workloadLoading } = trpc.schedule.myWorkload.useQuery(WEEK_RANGE);

  // My Tasks = ONLY deliverables assigned to this user
  const deliverables = data?.deliverables ?? [];

  // Set of project IDs where current user is the lead (leads can set any status)
  const leadProjectIds = useMemo(() => {
    const ids = new Set<number>();
    (data?.assignedProjects ?? []).forEach((p: any) => {
      if (p.leadUserId === user?.id) ids.add(p.id);
    });
    return ids;
  }, [data?.assignedProjects, user?.id]);

  const canSetFinalStatus = (task: { projectId?: number }) =>
    user?.role === "admin" || (task.projectId !== undefined && leadProjectIds.has(task.projectId));

  // Stable array of deliverable IDs for attachment counts query
  const deliverableIds = useMemo(() => deliverables.map(d => d.id), [deliverables]);

  const { data: attachmentCounts = {} } = trpc.attachments.counts.useQuery(
    { deliverableIds },
    { enabled: deliverableIds.length > 0 }
  );

  const updateDeliverable = trpc.projects.updateDeliverable.useMutation({
    onSuccess: () => {
      utils.projects.myTasks.invalidate();
      toast.success("Updated");
    },
    onError: (e) => toast.error(e.message),
  });

  function handleLogTime(taskId: number, currentHours: number) {
    const addHours = parseFloat(logHours);
    if (isNaN(addHours) || addHours <= 0) {
      toast.error("Enter a valid number of hours");
      return;
    }
    updateDeliverable.mutate({
      id: taskId,
      hoursSpent: currentHours + addHours,
      notes: logNotes || undefined,
    });
    setExpandedId(null);
    setLogHours("");
    setLogNotes("");
  }

  const [sortByPriority, setSortByPriority] = useState(false);
  const [projectFilter, setProjectFilter] = useState("All");

  // Saved views
  type SavedView = { name: string; status: string; sort: boolean; project: string };
  const [savedViews, setSavedViews] = useState<SavedView[]>(() => {
    try { return JSON.parse(localStorage.getItem("myTasksSavedViews") ?? "[]"); } catch { return []; }
  });
  function saveCurrentView() {
    const name = prompt("Name this view:");
    if (!name) return;
    const newViews = [...savedViews, { name, status: statusFilter, sort: sortByPriority, project: projectFilter }];
    setSavedViews(newViews);
    localStorage.setItem("myTasksSavedViews", JSON.stringify(newViews));
    toast.success(`View "${name}" saved`);
  }
  function applyView(v: SavedView) {
    setStatusFilter(v.status);
    setSortByPriority(v.sort);
    setProjectFilter(v.project);
  }
  function deleteView(idx: number) {
    const newViews = savedViews.filter((_, i) => i !== idx);
    setSavedViews(newViews);
    localStorage.setItem("myTasksSavedViews", JSON.stringify(newViews));
  }

  const filtered = useMemo(() => {
    let f = deliverables.filter(t => statusFilter === "All" || t.status === statusFilter);
    if (projectFilter !== "All") f = f.filter(t => t.projectName === projectFilter);
    if (sortByPriority) {
      return [...f].sort((a, b) => {
        const pa = PRIORITY_ORDER[(a as any).priority as keyof typeof PRIORITY_ORDER] ?? 2;
        const pb = PRIORITY_ORDER[(b as any).priority as keyof typeof PRIORITY_ORDER] ?? 2;
        return pa - pb;
      });
    }
    return f;
  }, [deliverables, statusFilter, sortByPriority, projectFilter]);

  const projectNames = useMemo(() => {
    const names = Array.from(new Set(deliverables.map(d => d.projectName).filter(Boolean)));
    return ["All", ...names];
  }, [deliverables]);

  const now = new Date();

  // Group deliverables by project for card view
  const grouped = filtered.reduce<Record<string, { projectId: number; portfolio: string; tasks: typeof filtered }>>((acc, t) => {
    const key = t.projectName ?? "Unknown";
    if (!acc[key]) acc[key] = { projectId: t.projectId, portfolio: t.portfolio, tasks: [] };
    acc[key].tasks.push(t);
    return acc;
  }, {});

  const overdueCount = deliverables.filter(t =>
    t.deadline && new Date(t.deadline) < now && t.status !== "Completed"
  ).length;

  function openDetail(task: typeof deliverables[0]) {
    setSelectedDeliverable({
      id: task.id,
      name: task.name,
      status: task.status,
      deadline: task.deadline,
      startDate: (task as any).startDate ?? null,
      hoursSpent: task.hoursSpent,
      notes: task.notes,
      projectName: task.projectName,
    });
  }

  return (
    <div className="space-y-5">
      {/* Deliverable detail modal */}
      <DeliverableDetailModal
        open={!!selectedDeliverable}
        onClose={() => { setSelectedDeliverable(null); utils.projects.myTasks.invalidate(); }}
        deliverable={selectedDeliverable}
        canUpload={true}
        canEdit={true}
      />

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">My Tasks</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Your assigned deliverables
          </p>
        </div>
        <div className="flex items-center gap-2">
          {overdueCount > 0 && (
            <div className="flex items-center gap-1.5 text-sm text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-1.5">
              <AlertCircle className="h-4 w-4" />
              {overdueCount} overdue
            </div>
          )}
          {/* View toggle */}
          <div className="flex items-center border rounded-md overflow-hidden">
            <button
              onClick={() => setView("card")}
              title="Card view"
              className={`p-1.5 transition-colors ${view === "card" ? "bg-[#1F3864] text-white" : "bg-background text-muted-foreground hover:bg-muted"}`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              onClick={() => setView("list")}
              title="List view"
              className={`p-1.5 transition-colors ${view === "list" ? "bg-[#1F3864] text-white" : "bg-background text-muted-foreground hover:bg-muted"}`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ── MY WORKLOAD WIDGET ── */}
      <Card className="border bg-card">
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#1F3864]" />
              <span className="text-sm font-semibold">My Workload This Week</span>
            </div>
            {workloadLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
          </div>
          {workload && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Left: stat pills */}
              <div className="space-y-2">
                {/* Utilization ring-style indicator */}
                <div className="flex items-center gap-3">
                  <div className="relative w-12 h-12 shrink-0">
                    <svg viewBox="0 0 36 36" className="w-12 h-12 -rotate-90">
                      <circle cx="18" cy="18" r="15.9" fill="none" stroke="#e5e7eb" strokeWidth="3" />
                      <circle
                        cx="18" cy="18" r="15.9" fill="none"
                        stroke={workload.utilizationRate >= 85 ? "#ef4444" : workload.utilizationRate >= 60 ? "#1F3864" : "#6b7280"}
                        strokeWidth="3"
                        strokeDasharray={`${workload.utilizationRate} ${100 - workload.utilizationRate}`}
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-foreground">
                      {workload.utilizationRate}%
                    </span>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Utilization</div>
                    <div className="text-sm font-semibold">{workload.totalHours}h total</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="rounded-md bg-[#1F3864]/10 px-2 py-1.5">
                    <div className="text-xs text-[#1F3864] font-semibold">{workload.projectHours}h</div>
                    <div className="text-[10px] text-muted-foreground">Project</div>
                  </div>
                  <div className="rounded-md bg-teal-50 px-2 py-1.5">
                    <div className="text-xs text-teal-700 font-semibold">{workload.routineHours}h</div>
                    <div className="text-[10px] text-muted-foreground">Routine</div>
                  </div>
                  <div className="rounded-md bg-gray-100 px-2 py-1.5">
                    <div className="text-xs text-gray-600 font-semibold">{workload.otherHours}h</div>
                    <div className="text-[10px] text-muted-foreground">Other</div>
                  </div>
                </div>
                {/* Legend */}
                <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-[#1F3864] inline-block" /> Project</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-teal-400 inline-block" /> Routine</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-gray-300 inline-block" /> Other</span>
                </div>
              </div>
              {/* Right: bar chart */}
              <div>
                {workload.days.length > 0
                  ? <WorkloadBarChart days={workload.days} />
                  : <div className="flex items-center justify-center h-20 text-xs text-muted-foreground">No schedule blocks logged yet</div>
                }
              </div>
            </div>
          )}
          {!workload && !workloadLoading && (
            <div className="text-xs text-muted-foreground py-2">No schedule data for this week.</div>
          )}
        </CardContent>
      </Card>

      {/* Saved views */}
      {savedViews.length > 0 && (
        <div className="flex gap-1.5 flex-wrap items-center">
          <span className="text-[10px] text-muted-foreground font-medium uppercase">Views:</span>
          {savedViews.map((v, i) => (
            <div key={i} className="flex items-center gap-0.5">
              <button
                onClick={() => applyView(v)}
                className="px-2 py-0.5 rounded-full text-xs font-medium bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 transition-colors"
              >
                {v.name}
              </button>
              <button onClick={() => deleteView(i)} className="text-[10px] text-muted-foreground hover:text-red-500">×</button>
            </div>
          ))}
        </div>
      )}

      {/* Status filter chips */}
      <div className="flex gap-1.5 flex-wrap">
        <button
          onClick={() => setSortByPriority(v => !v)}
          className={`px-2.5 py-0.5 rounded-full text-xs font-medium border transition-colors ${
            sortByPriority
              ? "bg-orange-500 text-white border-orange-500"
              : "bg-background text-muted-foreground border-border hover:border-orange-400"
          }`}
        >
          {sortByPriority ? "⬆ Priority" : "Sort: Priority"}
        </button>
        {["All", "Not Started", "In Progress", "Blocked", "Completed"].map(s => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-2.5 py-0.5 rounded-full text-xs font-medium border transition-colors ${
              statusFilter === s
                ? "bg-[#1F3864] text-white border-[#1F3864]"
                : "bg-background text-muted-foreground border-border hover:border-[#1F3864]/50"
            }`}
          >
            {s}
          </button>
        ))}
        {projectNames.length > 2 && (
          <select
            value={projectFilter}
            onChange={e => setProjectFilter(e.target.value)}
            className="px-2 py-0.5 rounded-full text-xs font-medium border border-border bg-background text-muted-foreground"
          >
            {projectNames.map(p => <option key={p} value={p}>{p === "All" ? "All Projects" : p}</option>)}
          </select>
        )}
        <button
          onClick={saveCurrentView}
          className="px-2.5 py-0.5 rounded-full text-xs font-medium border border-dashed border-purple-300 text-purple-600 hover:bg-purple-50 transition-colors"
        >
          + Save View
        </button>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}

      {!isLoading && deliverables.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <FolderOpen className="h-10 w-10 text-muted-foreground mb-3" />
          <p className="text-muted-foreground text-sm">No deliverables assigned to you yet</p>
          <p className="text-xs text-muted-foreground mt-1">Ask your manager to assign you deliverables on a project</p>
        </div>
      )}

      {!isLoading && deliverables.length > 0 && filtered.length === 0 && (
        <div className="border rounded-lg p-6 text-center text-muted-foreground text-sm">
          No {statusFilter !== "All" ? statusFilter.toLowerCase() : ""} deliverables
        </div>
      )}

      {/* ── CARD VIEW ── */}
      {!isLoading && view === "card" && filtered.length > 0 && (
        <div className="space-y-4">
          {Object.entries(grouped).map(([projectName, group]) => (
            <div key={projectName}>
              <button
                className="flex items-center gap-2 mb-2 hover:text-[#1F3864] transition-colors"
                onClick={() => setLocation(`/projects/${group.projectId}`)}
              >
                <FolderOpen className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-semibold">{projectName}</span>
                <span className="text-xs text-muted-foreground">({group.portfolio})</span>
              </button>
              <div className="space-y-2 ml-6">
                {group.tasks.map(task => {
                  const isOverdue = task.deadline && new Date(task.deadline) < now && task.status !== "Completed";
                  const attachCount = attachmentCounts[task.id] ?? 0;
                  return (
                    <div
                      key={task.id}
                      className={`border rounded-lg p-3 bg-card ${isOverdue ? "border-red-200 bg-red-50/30" : ""}`}
                    >
                          <div className="flex items-start gap-3">
                        <div className="mt-0.5 shrink-0">{STATUS_ICONS[task.status]}</div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            {/* Clickable task name opens detail modal */}
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                className={`text-sm font-medium text-left hover:text-[#1F3864] hover:underline transition-colors ${task.status === "Completed" ? "line-through text-muted-foreground" : ""}`}
                                onClick={() => openDetail(task)}
                              >
                                {task.name}
                              </button>
                              {(task as any).priority && <PriorityBadge priority={(task as any).priority} />}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {/* Paperclip badge */}
                              {attachCount > 0 && (
                                <button
                                  className="flex items-center gap-0.5 text-xs text-gray-500 hover:text-[#1F3864] transition-colors"
                                  onClick={() => openDetail(task)}
                                  title={`${attachCount} attachment${attachCount !== 1 ? "s" : ""}`}
                                >
                                  <Paperclip className="h-3.5 w-3.5" />
                                  <span>{attachCount}</span>
                                </button>
                              )}
                              <Select
                                value={task.status}
                                onValueChange={(v) => updateDeliverable.mutate({ id: task.id, status: v as any })}
                              >
                                <SelectTrigger className={`h-6 text-[11px] px-2 py-0 border rounded-full w-auto ${STATUS_COLORS[task.status]}`}>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="Not Started">Not Started</SelectItem>
                                  <SelectItem value="In Progress">In Progress</SelectItem>
                                  <SelectItem value="Completed" disabled={!canSetFinalStatus(task)}>Completed</SelectItem>
                                  <SelectItem value="Blocked" disabled={!canSetFinalStatus(task)}>Blocked</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-3 mt-1 text-xs text-muted-foreground">
                            {task.deadline && (
                              <span className={isOverdue ? "text-red-600 font-medium" : ""}>
                                Due: {task.deadline}{isOverdue ? " ⚠ OVERDUE" : ""}
                              </span>
                            )}
                            {Number(task.hoursSpent ?? 0) > 0 && <span>{task.hoursSpent}h logged</span>}
                            <button
                              className="text-[#1F3864] hover:underline font-medium"
                              onClick={() => { setExpandedId(expandedId === task.id ? null : task.id); setLogHours(""); setLogNotes(""); }}
                            >
                              + Log Time
                            </button>
                          </div>
                          {/* Inline time logging */}
                          {expandedId === task.id && (
                            <div className="mt-2 flex items-center gap-2 bg-muted/50 rounded-md p-2">
                              <input
                                type="number"
                                min="0.25"
                                step="0.25"
                                placeholder="Hours"
                                value={logHours}
                                onChange={(e) => setLogHours(e.target.value)}
                                className="w-20 h-7 text-xs border rounded px-2"
                              />
                              <input
                                type="text"
                                placeholder="Notes (optional)"
                                value={logNotes}
                                onChange={(e) => setLogNotes(e.target.value)}
                                className="flex-1 h-7 text-xs border rounded px-2"
                              />
                              <button
                                onClick={() => handleLogTime(task.id, Number(task.hoursSpent ?? 0))}
                                className="h-7 px-3 text-xs bg-[#1F3864] text-white rounded hover:bg-[#1F3864]/90"
                              >
                                Save
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── LIST VIEW ── */}
      {!isLoading && view === "list" && filtered.length > 0 && (
        <div className="border rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/50 border-b">
                <th className="text-left px-4 py-2.5 font-medium text-muted-foreground text-xs uppercase tracking-wide">Task</th>
                <th className="text-left px-4 py-2.5 font-medium text-muted-foreground text-xs uppercase tracking-wide hidden sm:table-cell">Project</th>
                <th className="text-left px-4 py-2.5 font-medium text-muted-foreground text-xs uppercase tracking-wide">Status</th>
                <th className="text-left px-4 py-2.5 font-medium text-muted-foreground text-xs uppercase tracking-wide hidden md:table-cell">Due</th>
                <th className="text-left px-4 py-2.5 font-medium text-muted-foreground text-xs uppercase tracking-wide hidden lg:table-cell">Notes</th>
                <th className="text-left px-4 py-2.5 font-medium text-muted-foreground text-xs uppercase tracking-wide">Files</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map(task => {
                const isOverdue = task.deadline && new Date(task.deadline) < now && task.status !== "Completed";
                const attachCount = attachmentCounts[task.id] ?? 0;
                return (
                  <tr
                    key={task.id}
                    className={`hover:bg-muted/30 transition-colors ${isOverdue ? "bg-red-50/40" : ""}`}
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="shrink-0">{STATUS_ICONS[task.status]}</span>
                        <button
                          className={`font-medium text-left hover:text-[#1F3864] hover:underline transition-colors ${task.status === "Completed" ? "line-through text-muted-foreground" : ""}`}
                          onClick={() => openDetail(task)}
                        >
                          {task.name}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 hidden sm:table-cell">
                      <button
                        className="text-[#1F3864] hover:underline text-xs truncate max-w-[160px] block"
                        onClick={() => setLocation(`/projects/${task.projectId}`)}
                      >
                        {task.projectName}
                      </button>
                    </td>
                    <td className="px-4 py-2.5">
                      <Select
                        value={task.status}
                        onValueChange={(v) => updateDeliverable.mutate({ id: task.id, status: v as any })}
                      >
                        <SelectTrigger className={`h-6 text-[11px] px-2 py-0 border rounded-full w-auto ${STATUS_COLORS[task.status]}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Not Started">Not Started</SelectItem>
                          <SelectItem value="In Progress">In Progress</SelectItem>
                          <SelectItem value="Completed" disabled={!canSetFinalStatus(task)}>Completed</SelectItem>
                          <SelectItem value="Blocked" disabled={!canSetFinalStatus(task)}>Blocked</SelectItem>
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="px-4 py-2.5 hidden md:table-cell">
                      {task.deadline ? (
                        <span className={`text-xs ${isOverdue ? "text-red-600 font-medium" : "text-muted-foreground"}`}>
                          {task.deadline}{isOverdue ? " ⚠" : ""}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 hidden lg:table-cell">
                      <span className="text-xs text-muted-foreground italic truncate max-w-[200px] block">
                        {task.notes ?? "—"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        className="flex items-center gap-1 text-xs text-gray-500 hover:text-[#1F3864] transition-colors"
                        onClick={() => openDetail(task)}
                        title="View attachments"
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                        {attachCount > 0 ? (
                          <span className="font-medium text-[#1F3864]">{attachCount}</span>
                        ) : (
                          <span className="text-gray-300">0</span>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
