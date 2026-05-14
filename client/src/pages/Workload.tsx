import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Flame } from "lucide-react";

function getWeekRange(offset: number) {
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(monday.getDate() - monday.getDay() + 1 + offset * 7);
  const friday = new Date(monday);
  friday.setDate(friday.getDate() + 4);
  return {
    startDate: monday.toISOString().split("T")[0],
    endDate: friday.toISOString().split("T")[0],
  };
}

function getMonthRange(offset: number) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
  return {
    startDate: start.toISOString().split("T")[0],
    endDate: end.toISOString().split("T")[0],
  };
}

export default function Workload() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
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

  const levelColor = (level: string) => {
    switch (level) {
      case "overloaded": return "bg-red-500";
      case "busy": return "bg-amber-400";
      case "available": return "bg-emerald-400";
      default: return "bg-gray-200";
    }
  };

  const levelBg = (level: string) => {
    switch (level) {
      case "overloaded": return "bg-red-500/20 border-red-500/40";
      case "busy": return "bg-amber-400/20 border-amber-400/40";
      case "available": return "bg-emerald-400/20 border-emerald-400/40";
      default: return "bg-muted border-border";
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Flame className="h-6 w-6 text-orange-500" />
            Workload Heatmap
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Capacity utilization across the team (8hr workday, Mon–Fri)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={view} onValueChange={(v) => { setView(v as "week" | "month"); setOffset(0); }}>
            <SelectTrigger className="w-[120px]">
              <SelectValue />
            </SelectTrigger>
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

      {/* Legend */}
      <div className="flex items-center gap-4 text-xs">
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded bg-emerald-400" />
          <span>Available (&lt;60%)</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded bg-amber-400" />
          <span>Busy (60–85%)</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded bg-red-500" />
          <span>Overloaded (&gt;85%)</span>
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        {range.startDate} — {range.endDate}
      </p>

      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground">Loading heatmap data...</div>
      ) : !heatmapData || heatmapData.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">No data available for this period.</div>
      ) : (
        <div className="space-y-4">
          {heatmapData.map((analyst: any) => {
            const avgUtil = analyst.days.length > 0
              ? Math.round(analyst.days.reduce((s: number, d: any) => s + d.utilization, 0) / analyst.days.length)
              : 0;
            return (
              <Card key={analyst.userId}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">{analyst.userName}</CardTitle>
                    <span className="text-sm text-muted-foreground">Avg: {avgUtil}%</span>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-1">
                    {analyst.days.map((day: any) => {
                      const d = new Date(day.date + "T12:00:00");
                      const dayName = d.toLocaleDateString("en-US", { weekday: "short" });
                      return (
                        <div
                          key={day.date}
                          className={`w-12 h-12 rounded border flex flex-col items-center justify-center text-[10px] ${levelBg(day.level)}`}
                          title={`${dayName} ${day.date}: ${day.utilization}% (${Math.round(day.minutes / 60 * 10) / 10}h)`}
                        >
                          <span className="font-semibold text-[9px] opacity-70">{dayName}</span>
                          <span className="font-medium">{d.getDate()}</span>
                          <span>{day.utilization}%</span>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
