import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Loader2, Download, Sparkles, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { toast } from "sonner";

export default function VarianceReport() {
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedAnalyst, setSelectedAnalyst] = useState<string>("all");

  const { data: analysts = [] } = trpc.manager.analysts.useQuery();
  const { data: report, isLoading, refetch } = trpc.aiEstimate.varianceReport.useQuery(
    {
      startDate,
      endDate,
    },
    { enabled: true }
  );

  const estimateMutation = trpc.aiEstimate.bulkEstimate.useMutation({
    onSuccess: () => {
      toast.success("AI estimates generated. Refreshing report...");
      refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  // Filter by analyst on the client side
  const filteredDeliverables = useMemo(() => {
    if (!report?.deliverables) return [];
    if (selectedAnalyst === "all") return report.deliverables;
    return report.deliverables.filter((d: any) => d.assignedUserId === Number(selectedAnalyst));
  }, [report, selectedAnalyst]);

  // Summary stats
  const summary = useMemo(() => {
    if (!filteredDeliverables.length) return null;
    const withEstimate = filteredDeliverables.filter((d: any) => d.estimatedHours > 0);
    const totalEstimated = withEstimate.reduce((s: number, d: any) => s + d.estimatedHours, 0);
    const totalActual = withEstimate.reduce((s: number, d: any) => s + d.actualHours, 0);
    const efficiency = totalActual > 0 ? (totalEstimated / totalActual) * 100 : 0;
    return { totalEstimated, totalActual, efficiency, count: withEstimate.length };
  }, [filteredDeliverables]);

  function getVarianceColor(variance: number, estimated: number) {
    if (estimated === 0) return "text-gray-500";
    const pct = (variance / estimated) * 100;
    if (pct <= 0) return "text-green-600";
    if (pct <= 20) return "text-green-600";
    if (pct <= 50) return "text-amber-600";
    return "text-red-600";
  }

  function getVarianceBadge(variance: number, estimated: number) {
    if (estimated === 0) return { label: "N/A", color: "bg-gray-100 text-gray-600" };
    const pct = (variance / estimated) * 100;
    if (pct <= 0) return { label: "Under", color: "bg-green-100 text-green-700", icon: TrendingDown };
    if (pct <= 20) return { label: "On Track", color: "bg-green-100 text-green-700", icon: Minus };
    if (pct <= 50) return { label: "Over 20%+", color: "bg-amber-100 text-amber-700", icon: TrendingUp };
    return { label: "Over 50%+", color: "bg-red-100 text-red-700", icon: TrendingUp };
  }

  function exportCSV() {
    if (!filteredDeliverables.length) return;
    const headers = ["Analyst", "Deliverable", "Project", "AI Estimated Hours", "Actual Hours", "Variance", "Efficiency"];
    const rows = filteredDeliverables.map((d: any) => [
      d.assignedUserId ? (analysts.find((a: any) => a.id === d.assignedUserId)?.name ?? "Unknown") : "Unknown",
      d.deliverableName,
      d.projectName,
      d.estimatedHours > 0 ? d.estimatedHours.toFixed(1) : "N/A",
      d.actualHours.toFixed(1),
      d.estimatedHours > 0 ? (d.actualHours - d.estimatedHours).toFixed(1) : "N/A",
      d.estimatedHours > 0 && d.actualHours > 0 ? `${((d.estimatedHours / d.actualHours) * 100).toFixed(0)}%` : "N/A",
    ]);
    const csv = [headers.join(","), ...rows.map((r: any) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `variance-report-${startDate}-to-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV downloaded");
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Hours Variance Report</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Compare AI-estimated hours vs. actual hours spent per deliverable
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              // Get all deliverable IDs from the report that don't have estimates yet
              const ids = report?.deliverables?.filter((d: any) => d.aiEstimatedHours == null).map((d: any) => d.deliverableId) ?? [];
              if (ids.length === 0) {
                toast.info("All deliverables already have estimates. Re-running for all...");
                const allIds = report?.deliverables?.map((d: any) => d.deliverableId) ?? [];
                estimateMutation.mutate({ deliverableIds: allIds });
              } else {
                estimateMutation.mutate({ deliverableIds: ids });
              }
            }}
            disabled={estimateMutation.isPending}
            className="gap-1.5"
          >
            {estimateMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            Estimate All
          </Button>
          <Button size="sm" variant="outline" onClick={exportCSV} className="gap-1.5">
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-muted-foreground">From</label>
          <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-[140px] h-8 text-sm" />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-muted-foreground">To</label>
          <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-[140px] h-8 text-sm" />
        </div>
        <Select value={selectedAnalyst} onValueChange={setSelectedAnalyst}>
          <SelectTrigger className="w-[180px] h-8 text-sm">
            <SelectValue placeholder="All analysts" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Analysts</SelectItem>
            {analysts.map((a: any) => (
              <SelectItem key={a.id} value={String(a.id)}>{a.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Summary cards */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="rounded-lg border p-4 bg-card">
            <p className="text-xs text-muted-foreground uppercase">Deliverables</p>
            <p className="text-2xl font-bold mt-1">{summary.count}</p>
          </div>
          <div className="rounded-lg border p-4 bg-card">
            <p className="text-xs text-muted-foreground uppercase">Total Estimated</p>
            <p className="text-2xl font-bold mt-1">{summary.totalEstimated.toFixed(1)}h</p>
          </div>
          <div className="rounded-lg border p-4 bg-card">
            <p className="text-xs text-muted-foreground uppercase">Total Actual</p>
            <p className="text-2xl font-bold mt-1">{summary.totalActual.toFixed(1)}h</p>
          </div>
          <div className="rounded-lg border p-4 bg-card">
            <p className="text-xs text-muted-foreground uppercase">Team Efficiency</p>
            <p className={`text-2xl font-bold mt-1 ${summary.efficiency >= 100 ? "text-green-600" : summary.efficiency >= 80 ? "text-amber-600" : "text-red-600"}`}>
              {summary.efficiency.toFixed(0)}%
            </p>
          </div>
        </div>
      )}

      {/* Table */}
      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : !filteredDeliverables.length ? (
        <div className="text-center py-16 text-muted-foreground">
          <Sparkles className="h-10 w-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">No deliverables found for this period.</p>
          <p className="text-xs mt-1">Adjust the date range or run "Estimate All" to generate AI estimates.</p>
        </div>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 border-b">
                <tr>
                  <th className="text-left px-3 py-2 font-medium text-muted-foreground">Analyst</th>
                  <th className="text-left px-3 py-2 font-medium text-muted-foreground">Deliverable</th>
                  <th className="text-left px-3 py-2 font-medium text-muted-foreground">Project</th>
                  <th className="text-right px-3 py-2 font-medium text-muted-foreground">AI Est.</th>
                  <th className="text-right px-3 py-2 font-medium text-muted-foreground">Actual</th>
                  <th className="text-right px-3 py-2 font-medium text-muted-foreground">Variance</th>
                  <th className="text-center px-3 py-2 font-medium text-muted-foreground">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredDeliverables.map((d: any) => {
                  const variance = d.estimatedHours > 0 ? d.actualHours - d.estimatedHours : null;
                  const badge = d.estimatedHours > 0 ? getVarianceBadge(variance!, d.estimatedHours) : null;
                  return (
                    <tr key={d.deliverableId} className="hover:bg-muted/30">
                      <td className="px-3 py-2.5 text-xs">{d.assignedUserId ? (analysts.find((a: any) => a.id === d.assignedUserId)?.name ?? "—") : "—"}</td>
                      <td className="px-3 py-2.5 font-medium">{d.deliverableName}</td>
                      <td className="px-3 py-2.5 text-xs text-muted-foreground">{d.projectName}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs">
                        {d.estimatedHours > 0 ? `${d.estimatedHours.toFixed(1)}h` : (
                          <span className="text-muted-foreground italic">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs">{d.actualHours.toFixed(1)}h</td>
                      <td className={`px-3 py-2.5 text-right font-mono text-xs ${variance != null ? getVarianceColor(variance, d.estimatedHours) : ""}`}>
                        {variance != null ? `${variance >= 0 ? "+" : ""}${variance.toFixed(1)}h` : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {badge ? (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${badge.color}`}>
                            {badge.icon && <badge.icon className="w-3 h-3" />}
                            {badge.label}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">No estimate</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
