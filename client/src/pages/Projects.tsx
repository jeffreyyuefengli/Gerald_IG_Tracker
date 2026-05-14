import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import {
  AlertCircle, ChevronRight, FolderOpen, LayoutGrid, List, Loader2, Plus, Search, ArrowUpDown,
} from "lucide-react";
import { useState } from "react";
import { useLocation } from "wouter";
import ProjectFormDialog from "@/components/ProjectFormDialog";
import { PriorityBadge, PRIORITY_ORDER } from "@/components/PriorityBadge";

const PORTFOLIOS = ["All", "Investment/STF", "Gerald Other", "Marampa", "Soremi"] as const;
const STATUSES   = ["All", "Active", "Hold", "Closed"] as const;
const PRIORITIES = ["All", "Critical", "High", "Medium", "Low"] as const;
const TYPES      = ["All", "Deal", "Capex", "Opex", "Ops", "Financials", "Corporate Governance", "Government Relations", "Public Relations", "Strategy"] as const;

function statusColor(status: string) {
  if (status === "Active") return "bg-emerald-100 text-emerald-800 border-emerald-200";
  if (status === "Hold") return "bg-amber-100 text-amber-800 border-amber-200";
  if (status === "Closed") return "bg-gray-100 text-gray-600 border-gray-200";
  return "bg-gray-100 text-gray-600";
}

function portfolioColor(portfolio: string) {
  if (portfolio === "Marampa") return "bg-blue-50 text-blue-700 border-blue-200";
  if (portfolio === "Soremi") return "bg-purple-50 text-purple-700 border-purple-200";
  if (portfolio === "Investment/STF") return "bg-teal-50 text-teal-700 border-teal-200";
  if (portfolio === "Gerald Other") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  return "";
}

function typeColor(type: string) {
  const map: Record<string, string> = {
    "Deal":                  "bg-indigo-50 text-indigo-700 border-indigo-200",
    "Capex":                 "bg-sky-50 text-sky-700 border-sky-200",
    "Opex":                  "bg-cyan-50 text-cyan-700 border-cyan-200",
    "Ops":                   "bg-orange-50 text-orange-700 border-orange-200",
    "Financials":            "bg-yellow-50 text-yellow-700 border-yellow-200",
    "Corporate Governance":  "bg-rose-50 text-rose-700 border-rose-200",
    "Government Relations":  "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200",
    "Public Relations":      "bg-pink-50 text-pink-700 border-pink-200",
    "Strategy":              "bg-violet-50 text-violet-700 border-violet-200",
  };
  return map[type] ?? "bg-gray-50 text-gray-600 border-gray-200";
}

function useViewPreference(key: string, defaultView: "card" | "list"): ["card" | "list", (v: "card" | "list") => void] {
  const stored = typeof window !== "undefined" ? (localStorage.getItem(key) as "card" | "list" | null) : null;
  const [view, setViewState] = useState<"card" | "list">(stored ?? defaultView);
  const setView = (v: "card" | "list") => {
    localStorage.setItem(key, v);
    setViewState(v);
  };
  return [view, setView];
}

export default function Projects() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [portfolio, setPortfolio] = useState<string>("All");
  const [status, setStatus] = useState<string>("All");
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [view, setView] = useViewPreference("projectsView", "card");
  const [priorityFilter, setPriorityFilter] = useState<string>("All");
  const [typeFilter, setTypeFilter] = useState<string>("All");
  const [sortByPriority, setSortByPriority] = useState(false);

  const { data: projects, isLoading, refetch } = trpc.projects.list.useQuery({
    portfolio: portfolio !== "All" ? portfolio : undefined,
    status: status !== "All" ? status : undefined,
  });

  const filtered = (projects ?? [])
    .filter(p =>
      (!search || p.name.toLowerCase().includes(search.toLowerCase()) ||
        (p.lead ?? "").toLowerCase().includes(search.toLowerCase()) ||
        (p.leadUserName ?? "").toLowerCase().includes(search.toLowerCase()) ||
        (p.commodity ?? "").toLowerCase().includes(search.toLowerCase())) &&
      (priorityFilter === "All" || p.priority === priorityFilter) &&
      (typeFilter === "All" || (p as any).typeField === typeFilter)
    )
    .sort((a, b) => {
      if (!sortByPriority) return 0;
      return (PRIORITY_ORDER[a.priority as keyof typeof PRIORITY_ORDER] ?? 2) -
             (PRIORITY_ORDER[b.priority as keyof typeof PRIORITY_ORDER] ?? 2);
    });

  const isAdmin = user?.role === "admin";
  const now = new Date();

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Projects</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {isAdmin ? "All portfolios" : "Your assigned projects"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Button
              onClick={() => setShowCreate(true)}
              style={{ backgroundColor: "#1F3864" }}
              className="text-white"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              New Project
            </Button>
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

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search projects, leads, commodities..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <Select value={portfolio} onValueChange={setPortfolio}>
          <SelectTrigger className="w-36">
            <SelectValue placeholder="Portfolio" />
          </SelectTrigger>
          <SelectContent>
            {PORTFOLIOS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-32">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            {TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={priorityFilter} onValueChange={setPriorityFilter}>
          <SelectTrigger className="w-32">
            <SelectValue placeholder="Priority" />
          </SelectTrigger>
          <SelectContent>
            {PRIORITIES.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setSortByPriority(v => !v)}
          className={sortByPriority ? "border-[#1F3864] text-[#1F3864]" : ""}
        >
          <ArrowUpDown className="h-3.5 w-3.5 mr-1.5" />
          Priority
        </Button>
      </div>

      {/* Portfolio quick-tabs */}
      <div className="flex gap-2 flex-wrap">
        {PORTFOLIOS.map(p => (
          <button
            key={p}
            onClick={() => setPortfolio(p)}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
              portfolio === p
                ? "border-[#1F3864] bg-[#1F3864] text-white"
                : "border-border bg-background text-muted-foreground hover:border-[#1F3864]/50"
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}

      {!isLoading && filtered.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <FolderOpen className="h-10 w-10 text-muted-foreground mb-3" />
          <p className="text-muted-foreground">No projects found</p>
          {isAdmin && (
            <Button variant="outline" className="mt-3" onClick={() => setShowCreate(true)}>
              Create your first project
            </Button>
          )}
        </div>
      )}

      {/* ── CARD VIEW ── */}
      {!isLoading && view === "card" && filtered.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map(project => (
            <ProjectCard
              key={project.id}
              project={project}
              onClick={() => setLocation(`/projects/${project.id}`)}
            />
          ))}
        </div>
      )}

      {/* ── LIST VIEW ── */}
      {!isLoading && view === "list" && filtered.length > 0 && (
        <div className="border rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/50 border-b">
                <th className="text-left px-4 py-2.5 font-medium text-muted-foreground text-xs uppercase tracking-wide">Project</th>
                <th className="text-left px-4 py-2.5 font-medium text-muted-foreground text-xs uppercase tracking-wide hidden sm:table-cell">Portfolio</th>
                <th className="text-left px-4 py-2.5 font-medium text-muted-foreground text-xs uppercase tracking-wide">Status</th>
                <th className="text-left px-4 py-2.5 font-medium text-muted-foreground text-xs uppercase tracking-wide hidden sm:table-cell">Priority</th>
                <th className="text-left px-4 py-2.5 font-medium text-muted-foreground text-xs uppercase tracking-wide hidden md:table-cell">Type</th>
                <th className="text-left px-4 py-2.5 font-medium text-muted-foreground text-xs uppercase tracking-wide hidden md:table-cell">Lead</th>
                <th className="text-left px-4 py-2.5 font-medium text-muted-foreground text-xs uppercase tracking-wide hidden lg:table-cell">Deadline</th>
                <th className="text-left px-4 py-2.5 font-medium text-muted-foreground text-xs uppercase tracking-wide hidden xl:table-cell">Progress</th>
                <th className="px-4 py-2.5 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map(project => {
                const isOverdue = project.endDate && new Date(project.endDate) < now && project.status !== "Closed";
                const progress = project.deliverableCount
                  ? Math.round(((project.completedCount ?? 0) / project.deliverableCount) * 100)
                  : null;
                const typeField = (project as any).typeField;
                return (
                  <tr
                    key={project.id}
                    className={`hover:bg-muted/30 transition-colors cursor-pointer ${isOverdue ? "bg-red-50/30" : ""}`}
                    onClick={() => setLocation(`/projects/${project.id}`)}
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        {isOverdue && <AlertCircle className="h-3.5 w-3.5 text-red-500 shrink-0" />}
                        <span className="font-medium truncate max-w-[200px]">{project.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 hidden sm:table-cell">
                      <span className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${portfolioColor(project.portfolio)}`}>
                        {project.portfolio}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${statusColor(project.status)}`}>
                        {project.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 hidden sm:table-cell">
                      <PriorityBadge priority={project.priority} />
                    </td>
                    <td className="px-4 py-2.5 hidden md:table-cell">
                      {typeField ? (
                        <span className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${typeColor(typeField)}`}>
                          {typeField}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 hidden md:table-cell">
                      <span className="text-xs text-muted-foreground truncate max-w-[120px] block">
                        {project.leadUserName ?? project.lead ?? "—"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 hidden lg:table-cell">
                      {project.endDate ? (
                        <span className={`text-xs ${isOverdue ? "text-red-600 font-medium" : "text-muted-foreground"}`}>
                          {project.endDate}{isOverdue ? " ⚠" : ""}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 hidden xl:table-cell">
                      {progress !== null ? (
                        <div className="flex items-center gap-2 min-w-[80px]">
                          <Progress value={progress} className="h-1.5 flex-1" />
                          <span className="text-xs text-muted-foreground w-8 text-right">{progress}%</span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {isAdmin && showCreate && (
        <ProjectFormDialog
          open={showCreate}
          onClose={() => setShowCreate(false)}
          onSuccess={() => { setShowCreate(false); refetch(); }}
        />
      )}
    </div>
  );
}

function ProjectCard({ project, onClick }: { project: any; onClick: () => void }) {
  const now = new Date();
  const isOverdue = project.endDate && new Date(project.endDate) < now && project.status !== "Closed";
  const typeField = project.typeField;
  const fromField = project.fromField;
  const toField = project.toField;

  return (
    <Card
      className="cursor-pointer hover:shadow-md transition-shadow border hover:border-[#1F3864]/30"
      onClick={onClick}
    >
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2 mb-2">
          <h3 className="font-medium text-sm leading-snug line-clamp-2 flex-1">{project.name}</h3>
          <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
        </div>

        <div className="flex flex-wrap gap-1.5 mb-3">
          <span className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${statusColor(project.status)}`}>
            {project.status}
          </span>
          <span className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${portfolioColor(project.portfolio)}`}>
            {project.portfolio}
          </span>
          <PriorityBadge priority={project.priority} />
          {typeField && (
            <span className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${typeColor(typeField)}`}>
              {typeField}
            </span>
          )}
        </div>

        <div className="space-y-1 text-xs text-muted-foreground">
          {project.commodity && (
            <p className="truncate"><span className="font-medium text-foreground">Commodity:</span> {project.commodity}</p>
          )}
          {(fromField || toField) && (
            <div className="flex flex-wrap gap-2">
              {fromField && (
                <p className="truncate"><span className="font-medium text-foreground">From:</span> {fromField}</p>
              )}
              {toField && (
                <p className="truncate"><span className="font-medium text-foreground">To:</span> {toField}</p>
              )}
            </div>
          )}
          {(project.leadUserName || project.lead) && (
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-foreground">Lead:</span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex h-5 w-5 rounded-full bg-[#1F3864] text-white text-[9px] font-bold items-center justify-center shrink-0">
                  {(project.leadUserName ?? project.lead ?? "").charAt(0).toUpperCase()}
                </span>
                <span className="truncate">{project.leadUserName ?? project.lead}</span>
              </span>
            </div>
          )}
          {project.assignees && project.assignees.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-medium text-foreground">Team:</span>
              <div className="flex items-center gap-1 flex-wrap">
                {project.assignees.slice(0, 4).map((a: any) => (
                  <span
                    key={a.userId ?? a.id}
                    title={a.name ?? ""}
                    className="inline-flex h-5 w-5 rounded-full bg-slate-200 text-slate-700 text-[9px] font-bold items-center justify-center shrink-0"
                  >
                    {(a.name ?? "?").charAt(0).toUpperCase()}
                  </span>
                ))}
                {project.assignees.length > 4 && (
                  <span className="text-[10px] text-muted-foreground">+{project.assignees.length - 4}</span>
                )}
              </div>
            </div>
          )}
        </div>

        {(project.startDate || project.endDate) && (
          <div className="mt-2 pt-2 border-t flex items-center gap-1 text-xs text-muted-foreground">
            {isOverdue && <AlertCircle className="h-3 w-3 text-red-500" />}
            <span className={isOverdue ? "text-red-600 font-medium" : ""}>
              {project.startDate && `${project.startDate}`}
              {project.startDate && project.endDate && " → "}
              {project.endDate && `${project.endDate}`}
              {isOverdue && " (Overdue)"}
            </span>
          </div>
        )}

        {project.deliverableCount != null && project.deliverableCount > 0 && (
          <div className="mt-2 pt-2 border-t">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-muted-foreground">Progress</span>
              <span className="font-medium">{project.completedCount ?? 0}/{project.deliverableCount} done</span>
            </div>
            <Progress
              value={Math.round(((project.completedCount ?? 0) / project.deliverableCount) * 100)}
              className="h-1.5"
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
