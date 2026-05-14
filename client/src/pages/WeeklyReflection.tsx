import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { BookOpen, ChevronLeft, ChevronRight, Loader2, Save, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

function getFriday(offset: number = 0): string {
  const today = new Date();
  const dow = today.getDay();
  const friday = new Date(today);
  friday.setDate(today.getDate() + (5 - dow) + offset * 7);
  return friday.toISOString().split("T")[0];
}

function formatFriday(dateStr: string) {
  return new Date(dateStr + "T12:00:00").toLocaleDateString("en-US", {
    weekday: "long", month: "short", day: "numeric", year: "numeric",
  });
}

// ─── Manager view: all analyst reflections ──────────────────────────────────

function ManagerReflectionsView() {
  const [weekOffset, setWeekOffset] = useState(0);
  const [viewMode, setViewMode] = useState<"week" | "all">("week");

  const currentFriday = useMemo(() => getFriday(weekOffset), [weekOffset]);

  const { data: weekReflections = [], isLoading: weekLoading } =
    trpc.analyst.listReflections.useQuery(
      { weekEndDate: currentFriday },
      { enabled: viewMode === "week" }
    );

  const { data: allReflections = [], isLoading: allLoading } =
    trpc.analyst.listAllReflections.useQuery(
      undefined,
      { enabled: viewMode === "all" }
    );

  // Group all reflections by week for the "all" view
  const groupedAll = useMemo(() => {
    const map = new Map<string, typeof allReflections>();
    for (const r of allReflections) {
      const key = r.weekEndDate;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(r);
    }
    // Sort weeks descending
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [allReflections]);

  const isLoading = viewMode === "week" ? weekLoading : allLoading;
  const displayReflections = viewMode === "week" ? weekReflections : [];

  return (
    <div className="space-y-5 max-w-3xl">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#1F3864]" />
            <h1 className="text-2xl font-semibold">Team Reflections</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">Weekly reflections from all analysts</p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={viewMode === "week" ? "default" : "outline"}
            onClick={() => setViewMode("week")}
            style={viewMode === "week" ? { backgroundColor: "#1F3864" } : {}}
          >
            By Week
          </Button>
          <Button
            size="sm"
            variant={viewMode === "all" ? "default" : "outline"}
            onClick={() => setViewMode("all")}
            style={viewMode === "all" ? { backgroundColor: "#1F3864" } : {}}
          >
            All History
          </Button>
        </div>
      </div>

      {/* Week navigation (only in week mode) */}
      {viewMode === "week" && (
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setWeekOffset(w => w - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm font-medium">Week ending {formatFriday(currentFriday)}</span>
          <Button
            variant="ghost" size="icon" className="h-7 w-7"
            onClick={() => setWeekOffset(w => w + 1)}
            disabled={weekOffset >= 0}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : viewMode === "week" ? (
        displayReflections.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground border rounded-lg">
            <BookOpen className="h-8 w-8 mx-auto mb-2 opacity-30" />
            <p>No reflections submitted for this week yet.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {displayReflections.map((r: any) => (
              <ReflectionCard key={r.id} reflection={r} showUser />
            ))}
          </div>
        )
      ) : (
        groupedAll.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground border rounded-lg">
            <BookOpen className="h-8 w-8 mx-auto mb-2 opacity-30" />
            <p>No reflections submitted yet.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {groupedAll.map(([weekDate, reflections]) => (
              <div key={weekDate}>
                <h3 className="text-sm font-semibold text-muted-foreground mb-2 uppercase tracking-wide">
                  Week ending {formatFriday(weekDate)}
                  <Badge variant="secondary" className="ml-2 text-xs">{reflections.length}</Badge>
                </h3>
                <div className="space-y-3">
                  {reflections.map((r: any) => (
                    <ReflectionCard key={r.id} reflection={r} showUser />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
}

function ReflectionCard({ reflection, showUser }: { reflection: any; showUser?: boolean }) {
  return (
    <Card>
      <CardHeader className="pb-2 pt-4 px-4">
        <div className="flex items-center justify-between">
          {showUser && (
            <span className="font-semibold text-sm text-[#1F3864]">{reflection.userName}</span>
          )}
          <span className="text-xs text-muted-foreground ml-auto">
            {formatFriday(reflection.weekEndDate)}
          </span>
        </div>
      </CardHeader>
      <CardContent className="px-4 pb-4 space-y-3">
        {reflection.wentWell && (
          <div>
            <p className="text-xs font-medium text-emerald-700 mb-0.5">What went well</p>
            <p className="text-sm text-foreground whitespace-pre-wrap">{reflection.wentWell}</p>
          </div>
        )}
        {reflection.blocked && (
          <div>
            <p className="text-xs font-medium text-red-600 mb-0.5">What blocked them</p>
            <p className="text-sm text-foreground whitespace-pre-wrap">{reflection.blocked}</p>
          </div>
        )}
        {reflection.needFromManager && (
          <div>
            <p className="text-xs font-medium text-[#1F3864] mb-0.5">Needs from manager</p>
            <p className="text-sm text-foreground whitespace-pre-wrap">{reflection.needFromManager}</p>
          </div>
        )}
        {!reflection.wentWell && !reflection.blocked && !reflection.needFromManager && (
          <p className="text-sm text-muted-foreground italic">No content submitted.</p>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Analyst view: own reflection form ───────────────────────────────────────

function AnalystReflectionView() {
  const [weekOffset, setWeekOffset] = useState(0);
  const [fridayDate] = useState(() => getFriday(0));
  const currentFriday = (() => {
    const d = new Date(fridayDate);
    d.setDate(d.getDate() + weekOffset * 7);
    return d.toISOString().split("T")[0];
  })();

  const { data: reflection, isLoading } = trpc.analyst.getReflection.useQuery({ weekEndDate: currentFriday });
  const submitReflection = trpc.analyst.submitReflection.useMutation({
    onSuccess: () => toast.success("Reflection saved!"),
    onError: (e) => toast.error(e.message),
  });

  const [wentWell, setWentWell] = useState("");
  const [blocked, setBlocked] = useState("");
  const [needFromManager, setNeedFromManager] = useState("");

  useEffect(() => {
    if (reflection) {
      setWentWell(reflection.wentWell ?? "");
      setBlocked(reflection.blocked ?? "");
      setNeedFromManager(reflection.needFromManager ?? "");
    } else {
      setWentWell("");
      setBlocked("");
      setNeedFromManager("");
    }
  }, [reflection]);

  function handleSave() {
    submitReflection.mutate({
      weekEndDate: currentFriday,
      wentWell: wentWell || undefined,
      blocked: blocked || undefined,
      needFromManager: needFromManager || undefined,
    });
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-[#1F3864]" />
            <h1 className="text-2xl font-semibold">Weekly Reflection</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">Reflect on your week — visible to you and your manager</p>
        </div>
      </div>

      {/* Week navigation */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setWeekOffset(w => w - 1)}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-sm font-medium">{formatFriday(currentFriday)}</span>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setWeekOffset(w => w + 1)} disabled={weekOffset >= 0}>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4 space-y-2">
              <label className="text-sm font-medium text-emerald-700">What went well this week?</label>
              <Textarea
                value={wentWell}
                onChange={e => setWentWell(e.target.value)}
                placeholder="Completed the Marampa model, got good feedback on the Tin report..."
                rows={3}
              />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 space-y-2">
              <label className="text-sm font-medium text-red-600">What blocked you?</label>
              <Textarea
                value={blocked}
                onChange={e => setBlocked(e.target.value)}
                placeholder="Waiting on data from the geology team, unclear scope on X..."
                rows={3}
              />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 space-y-2">
              <label className="text-sm font-medium text-[#1F3864]">What do you need from Jeff next week?</label>
              <Textarea
                value={needFromManager}
                onChange={e => setNeedFromManager(e.target.value)}
                placeholder="Clarity on priority between A and B, intro to the consultant..."
                rows={3}
              />
            </CardContent>
          </Card>

          <Button
            onClick={handleSave}
            disabled={submitReflection.isPending}
            className="bg-[#1F3864] hover:bg-[#1F3864]/90 gap-1.5"
          >
            {submitReflection.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save Reflection
          </Button>
        </div>
      )}
    </div>
  );
}

// ─── Root export: branch on role ─────────────────────────────────────────────

export default function WeeklyReflection() {
  const { user } = useAuth();
  if (!user) return null;
  return user.role === "admin" ? <ManagerReflectionsView /> : <AnalystReflectionView />;
}
