import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Target, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";

function getCurrentQuarter() {
  const now = new Date();
  const q = Math.ceil((now.getMonth() + 1) / 3);
  return `${now.getFullYear()}-Q${q}`;
}

function getQuarterOptions() {
  const now = new Date();
  const options: string[] = [];
  for (let i = -2; i <= 2; i++) {
    const date = new Date(now.getFullYear(), now.getMonth() + i * 3, 1);
    const q = Math.ceil((date.getMonth() + 1) / 3);
    const label = `${date.getFullYear()}-Q${q}`;
    if (!options.includes(label)) options.push(label);
  }
  return options;
}

export default function Goals() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [quarter, setQuarter] = useState(getCurrentQuarter());
  const [filterUserId, setFilterUserId] = useState<string>("all");
  const [showCreate, setShowCreate] = useState(false);

  // Create form state
  const [newTitle, setNewTitle] = useState("");
  const [newMetric, setNewMetric] = useState<string>("deliverables_on_time");
  const [newTarget, setNewTarget] = useState("");
  const [newUnit, setNewUnit] = useState("");
  const [newUserId, setNewUserId] = useState<string>("");

  const { data: usersData } = trpc.manager.allUsers.useQuery(undefined, { enabled: isAdmin });
  const analysts = useMemo(() => usersData?.filter((u: any) => u.role === "user") ?? [], [usersData]);

  const { data: goalsData, isLoading, refetch } = trpc.goals.list.useQuery({
    quarter,
    userId: filterUserId !== "all" ? Number(filterUserId) : undefined,
  });

  const createMutation = trpc.goals.create.useMutation({
    onSuccess: () => {
      toast.success("Goal created");
      refetch();
      setShowCreate(false);
      setNewTitle(""); setNewTarget(""); setNewUnit("");
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = trpc.goals.delete.useMutation({
    onSuccess: () => { toast.success("Goal deleted"); refetch(); },
  });

  const recalcMutation = trpc.goals.recalculate.useMutation({
    onSuccess: (data) => {
      toast.success(`Recalculated ${data.updated} goals`);
      refetch();
    },
  });

  const statusColor = (status: string) => {
    switch (status) {
      case "on_track": return "bg-emerald-500/10 text-emerald-700 border-emerald-200";
      case "at_risk": return "bg-amber-500/10 text-amber-700 border-amber-200";
      case "off_track": return "bg-red-500/10 text-red-700 border-red-200";
      default: return "bg-muted text-muted-foreground";
    }
  };

  const statusLabel = (status: string) => {
    switch (status) {
      case "on_track": return "On Track";
      case "at_risk": return "At Risk";
      case "off_track": return "Off Track";
      default: return status;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Target className="h-6 w-6 text-violet-500" />
            Goals & KPIs
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Quarterly performance targets and progress tracking
          </p>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => recalcMutation.mutate()} disabled={recalcMutation.isPending}>
              <RefreshCw className="h-4 w-4 mr-1" />
              Recalculate
            </Button>
            <Dialog open={showCreate} onOpenChange={setShowCreate}>
              <DialogTrigger asChild>
                <Button size="sm"><Plus className="h-4 w-4 mr-1" /> Add Goal</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Create Goal</DialogTitle></DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label>Analyst</Label>
                    <Select value={newUserId} onValueChange={setNewUserId}>
                      <SelectTrigger><SelectValue placeholder="Select analyst" /></SelectTrigger>
                      <SelectContent className="z-[200]">
                        {analysts.map((u: any) => (
                          <SelectItem key={u.id} value={String(u.id)}>{u.name ?? u.email}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Title</Label>
                    <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="e.g. Complete 15 deliverables on time" />
                  </div>
                  <div>
                    <Label>Metric Type</Label>
                    <Select value={newMetric} onValueChange={setNewMetric}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent className="z-[200]">
                        <SelectItem value="deliverables_on_time">Deliverables On Time</SelectItem>
                        <SelectItem value="utilization">Utilization %</SelectItem>
                        <SelectItem value="response_time">Response Time (hrs)</SelectItem>
                        <SelectItem value="custom">Custom</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Target Value</Label>
                      <Input type="number" value={newTarget} onChange={(e) => setNewTarget(e.target.value)} placeholder="e.g. 15" />
                    </div>
                    <div>
                      <Label>Unit</Label>
                      <Input value={newUnit} onChange={(e) => setNewUnit(e.target.value)} placeholder="e.g. deliverables, %, hours" />
                    </div>
                  </div>
                  <Button
                    className="w-full"
                    disabled={!newUserId || !newTitle || !newTarget || createMutation.isPending}
                    onClick={() => createMutation.mutate({
                      userId: Number(newUserId),
                      title: newTitle,
                      metricType: newMetric as any,
                      targetValue: Number(newTarget),
                      unit: newUnit,
                      quarter,
                    })}
                  >
                    {createMutation.isPending ? "Creating..." : "Create Goal"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <Select value={quarter} onValueChange={setQuarter}>
          <SelectTrigger className="w-[130px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            {getQuarterOptions().map((q) => (
              <SelectItem key={q} value={q}>{q}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isAdmin && (
          <Select value={filterUserId} onValueChange={setFilterUserId}>
            <SelectTrigger className="w-[180px]"><SelectValue placeholder="All Analysts" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Analysts</SelectItem>
              {analysts.map((u: any) => (
                <SelectItem key={u.id} value={String(u.id)}>{u.name ?? u.email}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {/* Goals grid */}
      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground">Loading goals...</div>
      ) : !goalsData || goalsData.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          No goals set for {quarter}. {isAdmin && "Click \"Add Goal\" to create one."}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {goalsData.map((goal: any) => {
            const progress = goal.targetValue > 0 ? Math.min(100, Math.round((goal.currentValue / goal.targetValue) * 100)) : 0;
            return (
              <Card key={goal.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-xs text-muted-foreground">{goal.userName}</p>
                      <CardTitle className="text-sm mt-0.5">{goal.title}</CardTitle>
                    </div>
                    <div className="flex items-center gap-1">
                      <Badge variant="outline" className={statusColor(goal.status)}>
                        {statusLabel(goal.status)}
                      </Badge>
                      {isAdmin && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => deleteMutation.mutate({ id: goal.id })}
                        >
                          <Trash2 className="h-3 w-3 text-muted-foreground" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>{goal.currentValue} / {goal.targetValue} {goal.unit}</span>
                      <span className="text-muted-foreground">{progress}%</span>
                    </div>
                    <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          goal.status === "on_track" ? "bg-emerald-500" :
                          goal.status === "at_risk" ? "bg-amber-500" : "bg-red-500"
                        }`}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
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
