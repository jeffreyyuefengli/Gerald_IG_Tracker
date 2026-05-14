import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import {
  AlertCircle, Calendar, CheckCircle2, Clock, Loader2, Sparkles, Sun, Target, Zap,
} from "lucide-react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { useState } from "react";

export default function Today() {
  const [, setLocation] = useLocation();
  const { data, isLoading } = trpc.analyst.today.useQuery();
  const doneForToday = trpc.analyst.doneForToday.useMutation({
    onSuccess: (res) => {
      toast.success("End-of-day summary saved!");
      setSummary(res.summary);
    },
    onError: (e) => toast.error(e.message),
  });
  const [summary, setSummary] = useState<string | null>(null);

  const today = new Date();
  const dayName = today.toLocaleDateString("en-US", { weekday: "long" });
  const dateStr = today.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const { dueToday = [], dueThisWeek = [], meetings = [], focusSuggestion } = data ?? {};

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Sun className="h-5 w-5 text-amber-500" />
            <h1 className="text-2xl font-semibold">Good {today.getHours() < 12 ? "morning" : today.getHours() < 17 ? "afternoon" : "evening"}</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">{dayName}, {dateStr}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => doneForToday.mutate()}
          disabled={doneForToday.isPending}
          className="gap-1.5"
        >
          {doneForToday.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
          Done for Today
        </Button>
      </div>

      {/* Done-for-today summary */}
      {summary && (
        <Card className="border-emerald-200 bg-emerald-50/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span className="text-sm font-semibold text-emerald-800">End-of-Day Summary</span>
            </div>
            <pre className="text-xs text-emerald-700 whitespace-pre-wrap font-sans">{summary}</pre>
          </CardContent>
        </Card>
      )}

      {/* AI Focus Suggestion */}
      {focusSuggestion && (
        <Card className="border-[#1F3864]/30 bg-[#1F3864]/5">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles className="h-4 w-4 text-[#1F3864]" />
              <span className="text-sm font-semibold text-[#1F3864]">Focus Suggestion</span>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">{focusSuggestion.name}</p>
                <p className="text-xs text-muted-foreground">{focusSuggestion.reason}</p>
              </div>
              <Button size="sm" variant="default" className="bg-[#1F3864] hover:bg-[#1F3864]/90 text-xs gap-1">
                <Target className="h-3 w-3" /> Start Focus
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Due Today */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <AlertCircle className="h-4 w-4 text-red-500" />
              <span className="text-sm font-semibold">Due Today</span>
              {dueToday.length > 0 && (
                <span className="ml-auto text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full">{dueToday.length}</span>
              )}
            </div>
            {dueToday.length === 0 ? (
              <p className="text-xs text-muted-foreground">Nothing due today — nice!</p>
            ) : (
              <div className="space-y-2">
                {dueToday.map(d => (
                  <div key={d.id} className="flex items-center gap-2 text-sm">
                    <div className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" />
                    <span className="truncate flex-1">{d.name}</span>
                    <span className="text-[10px] text-muted-foreground shrink-0">{d.projectName}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Meetings Today */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <Calendar className="h-4 w-4 text-purple-500" />
              <span className="text-sm font-semibold">Meetings Today</span>
              {meetings.length > 0 && (
                <span className="ml-auto text-xs bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded-full">{meetings.length}</span>
              )}
            </div>
            {meetings.length === 0 ? (
              <p className="text-xs text-muted-foreground">No meetings scheduled</p>
            ) : (
              <div className="space-y-2">
                {meetings.map(m => (
                  <div key={m.id} className="flex items-center gap-2 text-sm">
                    <Clock className="h-3 w-3 text-muted-foreground shrink-0" />
                    <span className="text-xs text-muted-foreground">{m.startTime}–{m.endTime}</span>
                    <span className="truncate flex-1">{m.note}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Due This Week */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <Zap className="h-4 w-4 text-amber-500" />
            <span className="text-sm font-semibold">Due This Week</span>
            <span className="ml-auto text-xs text-muted-foreground">{dueThisWeek.length} items</span>
          </div>
          {dueThisWeek.length === 0 ? (
            <p className="text-xs text-muted-foreground">All clear for this week</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {dueThisWeek.map(d => (
                <div key={d.id} className="flex items-center gap-2 text-sm border rounded-md px-3 py-2">
                  <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${d.priority === "Critical" ? "bg-red-500" : d.priority === "High" ? "bg-orange-500" : "bg-blue-400"}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium truncate">{d.name}</p>
                    <p className="text-[10px] text-muted-foreground">{d.projectName} · Due {d.deadline}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
