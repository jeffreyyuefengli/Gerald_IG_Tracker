import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { trpc } from "@/lib/trpc";
import { Download, Loader2, AlertTriangle, Clock, CheckCircle, BarChart3, FolderOpen, FileText, Paperclip, TrendingUp } from "lucide-react";
import { useState, useMemo } from "react";
import { useLocation } from "wouter";
import { Progress } from "@/components/ui/progress";
import { AIReportModal } from "@/components/AIReportModal";
import { DeliverableDetailModal, type DeliverableInfo } from "@/components/DeliverableDetailModal";

function statusBadge(status: string) {
  switch (status) {
    case "Completed":
      return <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Completed</Badge>;
    case "In Progress":
      return <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100">In Progress</Badge>;
    case "Blocked":
      return <Badge className="bg-red-100 text-red-800 hover:bg-red-100">Blocked</Badge>;
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
}

export default function ManagerDashboard() {
  const [aiReportOpen, setAiReportOpen] = useState(false);
  const [selectedDeliverable, setSelectedDeliverable] = useState<DeliverableInfo | null>(null);
  const [analystFilter, setAnalystFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);

  const [, setLocation] = useLocation();

  // Utilization week selector
  const [utilWeekStart, setUtilWeekStart] = useState(() => {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    d.setDate(diff);
    return d.toISOString().slice(0, 10);
  });
  const utilWeekEnd = useMemo(() => {
    const d = new Date(utilWeekStart);
    d.setDate(d.getDate() + 4);
    return d.toISOString().slice(0, 10);
  }, [utilWeekStart]);

  const { data: utilization = [] } = trpc.schedule.utilizationByWeek.useQuery(
    { startDate: utilWeekStart, endDate: utilWeekEnd },
    { enabled: true }
  );

  const { data: analysts } = trpc.manager.analysts.useQuery();
  const { data: stats } = trpc.manager.stats.useQuery();
  const { data: allProjects } = trpc.projects.list.useQuery({});
  const { data: deliverables, isLoading } = trpc.manager.allDeliverables.useQuery({
    userIds: analystFilter !== "all" ? [parseInt(analystFilter)] : undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
    status: statusFilter !== "all" ? statusFilter : undefined,
  });

  const now = new Date();

  const analystMap = useMemo(() => {
    const map: Record<number, string> = {};
    analysts?.forEach((a) => { map[a.id] = a.name || "Unknown"; });
    return map;
  }, [analysts]);

  // Stable deliverable IDs for attachment counts
  const deliverableIds = useMemo(() => (deliverables ?? []).map(d => d.id), [deliverables]);
  const { data: attachmentCounts = {} } = trpc.attachments.counts.useQuery(
    { deliverableIds },
    { enabled: deliverableIds.length > 0 }
  );

  const filteredDeliverables = useMemo(() => {
    if (!deliverables) return [];
    if (!overdueOnly) return deliverables;
    return deliverables.filter((d) => {
      if (!d.deadline || d.status === "Completed") return false;
      return new Date(d.deadline) < now;
    });
  }, [deliverables, overdueOnly]);

  const upcomingDeadlines = useMemo(() => {
    if (!deliverables) return [];
    return deliverables
      .filter((d) => d.deadline && d.status !== "Completed")
      .sort((a, b) => new Date(a.deadline!).getTime() - new Date(b.deadline!).getTime())
      .slice(0, 10);
  }, [deliverables]);

  const exportCSV = () => {
    if (!filteredDeliverables || filteredDeliverables.length === 0) return;

    const headers = ["Date", "Analyst", "Deliverable", "Status", "Deadline", "Hours Spent", "Notes", "Submitted At"];
    const csvRows = [headers.join(",")];

    filteredDeliverables.forEach((d) => {
      const row = [
        new Date(d.submissionDate).toLocaleDateString(),
        `"${analystMap[d.userId] || "Unknown"}"`,
        `"${d.name.replace(/"/g, '""')}"`,
        d.status,
        d.deadline ? new Date(d.deadline).toLocaleDateString() : "",
        d.hoursSpent,
        `"${(d.notes || "").replace(/"/g, '""')}"`,
        new Date(d.submittedAt).toLocaleString(),
      ];
      csvRows.push(row.join(","));
    });

    const blob = new Blob([csvRows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gerald-tracker-export-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Manager Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-1">Team performance overview</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={() => setAiReportOpen(true)}
            variant="outline"
            size="sm"
            className="gap-2 border-blue-200 text-blue-700 hover:bg-blue-50"
          >
            <FileText className="h-4 w-4" />
            AI Report
          </Button>
          <Button onClick={exportCSV} variant="outline" size="sm" disabled={!filteredDeliverables?.length}>
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
          <Button
            onClick={() => {
              const link = document.createElement("a");
              link.href = "/api/export/excel";
              link.download = `Gerald_Group_Export_${new Date().toISOString().slice(0, 10)}.xlsx`;
              link.click();
            }}
            variant="outline"
            size="sm"
            className="gap-2 border-green-200 text-green-700 hover:bg-green-50"
          >
            <Download className="h-4 w-4" />
            Export Report (.xlsx)
          </Button>
        </div>
      </div>
      <AIReportModal open={aiReportOpen} onOpenChange={setAiReportOpen} />
      <DeliverableDetailModal
        open={!!selectedDeliverable}
        onClose={() => setSelectedDeliverable(null)}
        deliverable={selectedDeliverable}
        canUpload={false}
      />

      {/* Project Overview */}
      {allProjects && allProjects.length > 0 && (() => {
        const now = new Date();
        const byPortfolio = ["Investment/STF", "Gerald Other", "Marampa", "Soremi"].map(p => ({
          name: p,
          total: allProjects.filter(x => x.portfolio === p).length,
          active: allProjects.filter(x => x.portfolio === p && x.status === "Active").length,
          hold: allProjects.filter(x => x.portfolio === p && x.status === "Hold").length,
          closed: allProjects.filter(x => x.portfolio === p && x.status === "Closed").length,
          overdue: allProjects.filter(x => x.portfolio === p && x.endDate && new Date(x.endDate) < now && x.status !== "Closed").length,
        }));
        const overdueProjects = allProjects.filter(p => p.endDate && new Date(p.endDate) < now && p.status !== "Closed");
        return (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <FolderOpen className="h-4 w-4" />
                Project Overview
                <span className="text-xs font-normal text-muted-foreground ml-1">{allProjects.length} total</span>
                <button
                  className="ml-auto text-xs text-[#1F3864] underline font-normal"
                  onClick={() => setLocation("/projects")}
                >
                  View all projects →
                </button>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-4 mb-4">
                {byPortfolio.map(p => (
                  <div key={p.name} className="border rounded-lg p-3">
                    <p className="text-sm font-semibold mb-1">{p.name}</p>
                    <p className="text-2xl font-bold">{p.total}</p>
                    <div className="flex gap-2 mt-1 text-xs text-muted-foreground">
                      <span className="text-emerald-600">{p.active} active</span>
                      <span className="text-amber-600">{p.hold} hold</span>
                      <span className="text-gray-500">{p.closed} closed</span>
                    </div>
                    {p.overdue > 0 && (
                      <p className="text-xs text-red-600 font-medium mt-1">{p.overdue} overdue</p>
                    )}
                  </div>
                ))}
              </div>
              {overdueProjects.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-red-600 mb-2 flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" /> Overdue Projects
                  </p>
                  <div className="space-y-1">
                    {overdueProjects.slice(0, 5).map(p => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between text-xs p-2 rounded bg-red-50 border border-red-200 cursor-pointer hover:bg-red-100"
                        onClick={() => setLocation(`/projects/${p.id}`)}
                      >
                        <span className="font-medium text-red-700">{p.name}</span>
                        <span className="text-red-600">{p.endDate} · {p.lead}</span>
                      </div>
                    ))}
                    {overdueProjects.length > 5 && (
                      <p className="text-xs text-muted-foreground text-center">+{overdueProjects.length - 5} more overdue projects</p>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })()}

      {/* Summary Stats */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.stats.map((s) => (
            <Card key={s.analystId}>
              <CardContent className="pt-4 pb-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium">{s.analystName}</span>
                  <BarChart3 className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-muted-foreground">Deliverables</span>
                    <p className="font-semibold text-lg">{s.totalDeliverables}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Total Hours</span>
                    <p className="font-semibold text-lg">{s.totalHours}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Completion</span>
                    <p className="font-semibold">{s.completionRate}%</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Overdue</span>
                    <p className={`font-semibold ${s.overdueCount > 0 ? "text-red-600" : ""}`}>
                      {s.overdueCount}
                    </p>
                  </div>
                  {s.weeklyHours && s.weeklyHours.length > 0 && (
                    <div className="col-span-2 mt-1 pt-1 border-t">
                      <span className="text-muted-foreground block mb-1">Hours/Week (last 4)</span>
                      <div className="flex gap-2">
                        {s.weeklyHours.map((w, i) => (
                          <div key={i} className="text-center flex-1">
                            <p className="font-semibold text-sm">{w.hours}h</p>
                            <p className="text-[10px] text-muted-foreground">{i === 0 ? "Current" : `W-${i}`}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
          <Card>
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">Team Total</span>
                <CheckCircle className="h-4 w-4 text-muted-foreground" />
              </div>
              <div className="text-xs">
                <span className="text-muted-foreground">Total Deliverables</span>
                <p className="font-semibold text-2xl">{stats.totalDeliverables}</p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Deadline Tracker */}
      {upcomingDeadlines.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Clock className="h-4 w-4" />
              Deadline Tracker
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {upcomingDeadlines.map((d) => {
                const deadlineDate = new Date(d.deadline!);
                const isOverdue = deadlineDate < now;
                return (
                  <div
                    key={d.id}
                    className={`flex items-center justify-between p-2 rounded-md text-sm ${
                      isOverdue ? "bg-red-50 border border-red-200" : "bg-muted/50"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {isOverdue && <AlertTriangle className="h-3.5 w-3.5 text-red-600" />}
                      <span className={isOverdue ? "text-red-700 font-medium" : ""}>
                        {d.name}
                      </span>
                      <span className="text-muted-foreground">
                        — {analystMap[d.userId] || "Unknown"}
                      </span>
                    </div>
                    <span className={`whitespace-nowrap ${isOverdue ? "text-red-600 font-medium" : "text-muted-foreground"}`}>
                      {deadlineDate.toLocaleDateString()}
                    </span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Utilization Panel */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Time Utilization
            </CardTitle>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Week of</span>
              <input
                type="date"
                value={utilWeekStart}
                onChange={(e) => setUtilWeekStart(e.target.value)}
                className="text-xs border rounded px-2 py-1 h-7"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {utilization.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No schedule data for this week.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="text-left py-2 pr-4 font-medium">Analyst</th>
                    <th className="text-right py-2 px-3 font-medium">Project Hrs</th>
                    <th className="text-right py-2 px-3 font-medium">Routine Hrs</th>
                    <th className="text-right py-2 px-3 font-medium">Other Hrs</th>
                    <th className="text-right py-2 px-3 font-medium">Total Hrs</th>
                    <th className="text-left py-2 pl-4 font-medium w-40">Utilization</th>
                  </tr>
                </thead>
                <tbody>
                  {utilization.map((u) => (
                    <tr key={u.userId} className="border-b last:border-0">
                      <td className="py-2 pr-4 font-medium">{u.userName}</td>
                      <td className="text-right py-2 px-3 text-emerald-700 font-medium">{u.projectHours}h</td>
                      <td className="text-right py-2 px-3 text-teal-600 font-medium">{u.routineHours}h</td>
                      <td className="text-right py-2 px-3 text-slate-500">{u.otherHours}h</td>
                      <td className="text-right py-2 px-3">{u.totalHours}h</td>
                      <td className="py-2 pl-4">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-gray-100 rounded-full h-2 overflow-hidden">
                            <div
                              className="h-2 rounded-full bg-emerald-500"
                              style={{ width: `${u.utilizationRate}%` }}
                            />
                          </div>
                          <span className="text-xs font-semibold w-10 text-right">{u.utilizationRate}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">All Submissions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3 mb-4">
            <div className="flex items-center gap-1.5">
              <Label className="text-xs text-muted-foreground">Analyst:</Label>
              <Select value={analystFilter} onValueChange={setAnalystFilter}>
                <SelectTrigger className="h-8 w-36 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Analysts</SelectItem>
                  {analysts?.map((a) => (
                    <SelectItem key={a.id} value={a.id.toString()}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1.5">
              <Label className="text-xs text-muted-foreground">Status:</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-8 w-32 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="In Progress">In Progress</SelectItem>
                  <SelectItem value="Completed">Completed</SelectItem>
                  <SelectItem value="Blocked">Blocked</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1.5">
              <Label className="text-xs text-muted-foreground">From:</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-8 w-36 text-sm"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <Label className="text-xs text-muted-foreground">To:</Label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-8 w-36 text-sm"
              />
            </div>

            <Button
              variant={overdueOnly ? "default" : "outline"}
              size="sm"
              className="h-8"
              onClick={() => setOverdueOnly(!overdueOnly)}
              style={overdueOnly ? { backgroundColor: "#dc2626" } : {}}
            >
              <AlertTriangle className="h-3.5 w-3.5 mr-1" />
              Overdue
            </Button>

            {(analystFilter !== "all" || statusFilter !== "all" || startDate || endDate || overdueOnly) && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs"
                onClick={() => {
                  setAnalystFilter("all");
                  setStatusFilter("all");
                  setStartDate("");
                  setEndDate("");
                  setOverdueOnly(false);
                }}
              >
                Clear All
              </Button>
            )}
          </div>

          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : !filteredDeliverables || filteredDeliverables.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No submissions found matching the current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Analyst</TableHead>
                    <TableHead>Deliverable</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Deadline</TableHead>
                    <TableHead>Hours</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>Files</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredDeliverables.map((d) => {
                    const isOverdue = d.deadline && d.status !== "Completed" && new Date(d.deadline) < now;
                    const attachCount = attachmentCounts[d.id] ?? 0;
                    return (
                      <TableRow key={d.id} className={isOverdue ? "bg-red-50" : ""}>
                        <TableCell className="whitespace-nowrap text-sm">
                          {new Date(d.submissionDate).toLocaleDateString()}
                        </TableCell>
                        <TableCell className="text-sm font-medium">
                          {analystMap[d.userId] || "Unknown"}
                        </TableCell>
                        <TableCell className="text-sm">{d.name}</TableCell>
                        <TableCell>{statusBadge(d.status)}</TableCell>
                        <TableCell className={`whitespace-nowrap text-sm ${isOverdue ? "text-red-600 font-medium" : ""}`}>
                          {d.deadline ? new Date(d.deadline).toLocaleDateString() : "—"}
                        </TableCell>
                        <TableCell className="text-sm">{d.hoursSpent}h</TableCell>
                        <TableCell className="text-sm text-muted-foreground max-w-[150px] truncate">
                          {d.notes || "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {new Date(d.submittedAt).toLocaleString()}
                        </TableCell>
                        <TableCell>
                          <button
                            className="flex items-center gap-1 text-xs hover:text-[#1F3864] transition-colors"
                            onClick={() => setSelectedDeliverable({
                              id: d.id,
                              name: d.name,
                              status: d.status,
                              deadline: d.deadline ? new Date(d.deadline).toLocaleDateString() : undefined,
                              hoursSpent: d.hoursSpent,
                              notes: d.notes,
                              assignedUserName: analystMap[d.userId] || "Unknown",
                            })}
                            title="View attachments"
                          >
                            <Paperclip className="h-3.5 w-3.5" />
                            {attachCount > 0 ? (
                              <span className="font-medium text-[#1F3864]">{attachCount}</span>
                            ) : (
                              <span className="text-gray-300">0</span>
                            )}
                          </button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
