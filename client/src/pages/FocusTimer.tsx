import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { Loader2, Pause, Play, RotateCcw, Timer } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

const POMODORO_MINUTES = 25;
const SHORT_BREAK = 5;

export default function FocusTimer() {
  const { data: tasksData } = trpc.projects.myTasks.useQuery();
  const deliverables = tasksData?.deliverables ?? [];
  const incomplete = useMemo(() => deliverables.filter(d => d.status !== "Completed"), [deliverables]);

  const createBlock = trpc.schedule.create.useMutation({
    onSuccess: () => toast.success("Focus session logged to your schedule!"),
    onError: (e) => toast.error(e.message),
  });

  const [selectedId, setSelectedId] = useState<string>("");
  const [mode, setMode] = useState<"focus" | "break">("focus");
  const [secondsLeft, setSecondsLeft] = useState(POMODORO_MINUTES * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [startedAt, setStartedAt] = useState<Date | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const totalSeconds = mode === "focus" ? POMODORO_MINUTES * 60 : SHORT_BREAK * 60;
  const progress = ((totalSeconds - secondsLeft) / totalSeconds) * 100;

  useEffect(() => {
    if (isRunning) {
      intervalRef.current = setInterval(() => {
        setSecondsLeft(prev => {
          if (prev <= 1) {
            clearInterval(intervalRef.current!);
            setIsRunning(false);
            handleTimerComplete();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [isRunning]);

  const handleTimerComplete = useCallback(() => {
    if (mode === "focus" && startedAt && selectedId) {
      // Log the focus block
      const now = new Date();
      const dateStr = now.toISOString().split("T")[0];
      const startH = startedAt.getHours().toString().padStart(2, "0");
      const startM = startedAt.getMinutes().toString().padStart(2, "0");
      const endH = now.getHours().toString().padStart(2, "0");
      const endM = now.getMinutes().toString().padStart(2, "0");

      createBlock.mutate({
        deliverableId: parseInt(selectedId),
        date: dateStr,
        startTime: `${startH}:${startM}`,
        endTime: `${endH}:${endM}`,
        blockType: "project",
        note: "Focus session (Pomodoro)",
      });

      toast.success(`Focus session complete! ${POMODORO_MINUTES} min logged.`);
      setMode("break");
      setSecondsLeft(SHORT_BREAK * 60);
    } else if (mode === "break") {
      toast("Break over! Ready for another focus session?");
      setMode("focus");
      setSecondsLeft(POMODORO_MINUTES * 60);
    }
  }, [mode, startedAt, selectedId]);

  function startTimer() {
    if (mode === "focus" && !selectedId) {
      toast.error("Select a deliverable to focus on");
      return;
    }
    setIsRunning(true);
    if (!startedAt || mode === "focus") setStartedAt(new Date());
  }

  function pauseTimer() {
    setIsRunning(false);
  }

  function resetTimer() {
    setIsRunning(false);
    setSecondsLeft(mode === "focus" ? POMODORO_MINUTES * 60 : SHORT_BREAK * 60);
    setStartedAt(null);
  }

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;

  return (
    <div className="space-y-6 max-w-lg mx-auto">
      <div className="text-center">
        <div className="flex items-center justify-center gap-2 mb-1">
          <Timer className="h-5 w-5 text-[#1F3864]" />
          <h1 className="text-2xl font-semibold">Focus Timer</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          {mode === "focus" ? "Deep work mode — stay focused!" : "Take a short break"}
        </p>
      </div>

      {/* Task selector */}
      <Card>
        <CardContent className="p-4">
          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Focus on:</label>
          <Select value={selectedId} onValueChange={setSelectedId}>
            <SelectTrigger>
              <SelectValue placeholder="Select a deliverable..." />
            </SelectTrigger>
            <SelectContent>
              {incomplete.map(d => (
                <SelectItem key={d.id} value={String(d.id)}>
                  {d.name} ({d.projectName})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Timer display */}
      <div className="flex flex-col items-center">
        <div className="relative w-48 h-48">
          <svg viewBox="0 0 100 100" className="w-48 h-48 -rotate-90">
            <circle cx="50" cy="50" r="44" fill="none" stroke="#e5e7eb" strokeWidth="6" />
            <circle
              cx="50" cy="50" r="44" fill="none"
              stroke={mode === "focus" ? "#1F3864" : "#10b981"}
              strokeWidth="6"
              strokeDasharray={`${progress * 2.764} ${276.4 - progress * 2.764}`}
              strokeLinecap="round"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-4xl font-bold tabular-nums">
              {minutes.toString().padStart(2, "0")}:{seconds.toString().padStart(2, "0")}
            </span>
            <span className="text-xs text-muted-foreground mt-1 uppercase tracking-wider">
              {mode === "focus" ? "Focus" : "Break"}
            </span>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-center gap-3">
        {!isRunning ? (
          <Button onClick={startTimer} className="bg-[#1F3864] hover:bg-[#1F3864]/90 gap-1.5 px-6">
            <Play className="h-4 w-4" /> {startedAt ? "Resume" : "Start"}
          </Button>
        ) : (
          <Button onClick={pauseTimer} variant="outline" className="gap-1.5 px-6">
            <Pause className="h-4 w-4" /> Pause
          </Button>
        )}
        <Button onClick={resetTimer} variant="ghost" size="icon">
          <RotateCcw className="h-4 w-4" />
        </Button>
      </div>

      {/* Mode toggle */}
      <div className="flex justify-center gap-2">
        <Button
          variant={mode === "focus" ? "default" : "outline"}
          size="sm"
          onClick={() => { setMode("focus"); setSecondsLeft(POMODORO_MINUTES * 60); setIsRunning(false); setStartedAt(null); }}
          className={mode === "focus" ? "bg-[#1F3864]" : ""}
        >
          Focus (25m)
        </Button>
        <Button
          variant={mode === "break" ? "default" : "outline"}
          size="sm"
          onClick={() => { setMode("break"); setSecondsLeft(SHORT_BREAK * 60); setIsRunning(false); setStartedAt(null); }}
          className={mode === "break" ? "bg-emerald-600" : ""}
        >
          Break (5m)
        </Button>
      </div>
    </div>
  );
}
