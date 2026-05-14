import { useState, useMemo } from "react";
import AppLayout from "@/components/AppLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChevronLeft, ChevronRight, Flame, TrendingUp, Clock, BarChart3 } from "lucide-react";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getWeekRange(offset: number) {
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(monday.getDate() - monday.getDay() + 1 + offset * 7);
  const friday = new Date(monday);
  friday.setDate(friday.getDate() + 4);
  return {
    startDate: monday.toISOString().split("T")[0],
    endDate: friday.toISOString().split("T")[0],
    label: `${monday.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${friday.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`,
  };
}

function getMonthRange(offset: number) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
  return {
    startDate: start.toISOString().split("T")[0],
    endDate: end.toISOString().split("T")[0],
    label: start.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
  };
}

function levelColor(level: string) {
  switch (level) {
    case "overloaded": return "bg-red-500/20 border-red-500/40 text-red-700";
    case "busy": return "bg-amber-400/20 border-amber-400/40 text-amber-700";
    case "available": return "bg-emerald-400/20 border-emerald-400/40 text-emerald-700";
    default: return "bg-muted border-border text-muted-foreground";
  }
}

function levelDotColor(level: string) {
  switch (level) {
    case "overloaded": return "bg-red-500";
    case "busy": return "bg-amber-400";
    case "available": return "bg-emerald-400";
    default: return "bg-gray-300";
  }
}

// ─── Multi-week sparkline ─────────────────────────────────────────────────────

function MultiWeekView({ userId }: { userId: number }) {
  // Show last 4 weeks + current week (5 weeks total)
  const weeks = useMemo(() => {
    return [-4, -3, -2, -1, 0].map(offset => getWeekRange(offset));
  }, []);

  const queries = weeks.map(w =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    trpc.workload.heatmap.useQuery({ startDate: w.startDate, endDate: w.endDate })
  );

  const weekData = queries.map((q, i) => {
    const myData = q.data?.find((u: any) => u.userId === userId);
    const avgUtil = myData && myData.days.length > 0
      ? Math.round(myData.days.reduce((s: number, d: any) => s + d.utilization, 0) / myData.days.length)
      : 0;
    const totalHours = myData
      ? Math.round(myData.days.reduce((s: number, d: any) => s + d.minutes, 0) / 60 * 10) / 10
      : 0;
    return { ...weeks[i], avgUtil, totalHours, days: myData?.days ?? [] };
  });

  const maxUtil = Math.max(...weekData.map(w => w.avgUtil), 1);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-blue-500" />
          5-Week Trend
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-end gap-3">
          {weekData.map((w, i) => {
            const isCurrentWeek = i === 4;
            const barHeight = Math.max((w.avgUtil / 100) * 80, 4);
            const barColor = w.avgUtil >= 85 ? "bg-red-400" : w.avgUtil >= 60 ? "bg-amber-400" : "bg-emerald-400";
            return (
              <div key={w.startDate} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-xs font-medium text-foreground">{w.avgUtil}%</span>
                <div className="w-full flex items-end justify-center" style={{ height: 88 }}>
                  <div
                    className={`w-full rounded-t transition-all ${barColor} ${isCurrentWeek ? "opacity-100 ring-2 ring-offset-1 ring-blue-400" : "opacity-70"}`}
                    style={{ height: barHeight }}
                  />
                </div>
                <span className="text-[10px] text-muted-foreground text-center leading-tight">
                  {isCurrentWeek ? "This week" : `W${i + 1}`}
                </span>
                <span className="text-[10px] text-muted-foreground">{w.totalHours}h</span>
              </div>
            );
          })}
        </div>
        <div className="mt-3 grid grid-cols-5 gap-1 text-[10px] text-muted-foreground">
          {weekData.map((w, i) => (
            <div key={w.startDate} className="text-center truncate" title={w.label}>
              {new Date(w.startDate + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function MyWorkloadPage() {
  const { user } = useAuth();
  const [view, setView] = useState<"week" | "month">("week");
  const [offset, setOffset] = useState(0);

  const range = useMemo(
    () => (view === "week" ? getWeekRange(offset) : getMonthRange(offset)),
    [view, offset]
  );

  const { data: heatmapData, isLoading } = trpc.workload.heatmap.useQuery({
    startDate: range.startDate,
    endDate: range.endDate,
  });

  // Filter to only the current user's data
  const myData = heatmapData?.find((u: any) => u.userId === user?.id);

  const totalHours = myData
    ? Math.round(myData.days.reduce((s: number, d: any) => s + d.minutes, 0) / 60 * 10) / 10
    : 0;
  const avgUtil = myData && myData.days.length > 0
    ? Math.round(myData.days.reduce((s: number, d: any) => s + d.utilization, 0) / myData.days.length)
    : 0;
  const overloadedDays = myData?.days.filter((d: any) => d.level === "overloaded").length ?? 0;
  const busyDays = myData?.days.filter((d: any) => d.level === "busy").length ?? 0;

  return (
    <AppLayout>
      <div className="p-6 max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-orange-100">
              <Flame className="h-5 w-5 text-orange-500" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">My Workload</h1>
              <p className="text-sm text-muted-foreground">Your personal capacity heatmap — {range.label}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Select value={view} onValueChange={(v) => { setView(v as "week" | "month"); setOffset(0); }}>
              <SelectTrigger className="w-[110px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="week">Week</SelectItem>
                <SelectItem value="month">Month</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="icon" onClick={() => setOffset(offset - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setOffset(0)}>Today</Button>
            <Button variant="outline" size="icon" onClick={() => setOffset(offset + 1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Summary stats */}
        <div className="grid grid-cols-3 gap-4">
          <Card>
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center gap-2 mb-1">
                <Clock className="h-4 w-4 text-blue-500" />
                <span className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Total Hours</span>
              </div>
              <p className="text-2xl font-bold text-foreground">{totalHours}h</p>
              <p className="text-xs text-muted-foreground mt-0.5">{range.label}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center gap-2 mb-1">
                <BarChart3 className="h-4 w-4 text-purple-500" />
                <span className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Avg Utilization</span>
              </div>
              <p className="text-2xl font-bold text-foreground">{avgUtil}%</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {avgUtil >= 85 ? "🔴 Overloaded" : avgUtil >= 60 ? "🟠 Busy" : "🟢 Available"}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center gap-2 mb-1">
                <Flame className="h-4 w-4 text-red-500" />
                <span className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Heavy Days</span>
              </div>
              <p className="text-2xl font-bold text-foreground">{overloadedDays + busyDays}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{overloadedDays} overloaded · {busyDays} busy</p>
            </CardContent>
          </Card>
        </div>

        {/* Heatmap */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Daily Heatmap</CardTitle>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" />Available (&lt;60%)</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />Busy (60–85%)</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />Overloaded (&gt;85%)</span>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-10 text-muted-foreground">Loading…</div>
            ) : !myData || myData.days.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground">
                <BarChart3 className="h-10 w-10 mx-auto mb-2 opacity-30" />
                <p>No schedule blocks logged for this period.</p>
                <p className="text-xs mt-1">Add blocks on the Schedule page to see your heatmap.</p>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {myData.days.map((day: any) => {
                  const d = new Date(day.date + "T12:00:00");
                  const dayName = d.toLocaleDateString("en-US", { weekday: "short" });
                  const isToday = day.date === new Date().toISOString().split("T")[0];
                  return (
                    <div
                      key={day.date}
                      className={`w-14 h-14 rounded-lg border flex flex-col items-center justify-center text-[10px] transition-transform hover:scale-105 cursor-default ${levelColor(day.level)} ${isToday ? "ring-2 ring-blue-400 ring-offset-1" : ""}`}
                      title={`${dayName} ${day.date}: ${day.utilization}% utilization (${Math.round(day.minutes / 60 * 10) / 10}h)`}
                    >
                      <span className="font-semibold text-[9px] opacity-70">{dayName}</span>
                      <span className="font-bold text-sm">{d.getDate()}</span>
                      <span className="font-medium">{day.utilization}%</span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 5-week trend */}
        {user?.id && <MultiWeekView userId={user.id} />}
      </div>
    </AppLayout>
  );
}
