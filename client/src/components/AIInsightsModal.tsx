import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { Bot, Copy, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Streamdown } from "streamdown";

interface AIInsightsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAdmin: boolean;
}

export function AIInsightsModal({ open, onOpenChange, isAdmin }: AIInsightsModalProps) {
  const [insights, setInsights] = useState<string | null>(null);

  const insightsMutation = trpc.ai.insights.useMutation({
    onSuccess: (data) => {
      setInsights(data.insights);
    },
    onError: (err) => {
      toast.error(err.message || "Failed to generate insights");
    },
  });

  const handleGenerate = () => {
    setInsights(null);
    insightsMutation.mutate();
  };

  const handleCopy = () => {
    if (insights) {
      navigator.clipboard.writeText(insights);
      toast.success("Copied to clipboard");
    }
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setInsights(null);
    }
    onOpenChange(open);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-amber-500" />
            AI Insights — {isAdmin ? "Full Team View" : "My Workload"}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto min-h-0">
          {!insights && !insightsMutation.isPending && (
            <div className="flex flex-col items-center justify-center py-12 gap-4 text-center">
              <div className="h-16 w-16 rounded-full bg-amber-50 flex items-center justify-center">
                <Bot className="h-8 w-8 text-amber-500" />
              </div>
              <div>
                <p className="font-medium text-foreground">
                  {isAdmin
                    ? "Generate a full team workload analysis"
                    : "Generate insights about your current workload"}
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  {isAdmin
                    ? "Analyzes all analysts' deliverables, deadlines, hours, and project leads to surface risks and priorities."
                    : "Analyzes your deliverables, deadlines, and hours to surface what needs attention."}
                </p>
              </div>
              <Button
                onClick={handleGenerate}
                style={{ backgroundColor: "#1F3864" }}
                className="gap-2"
              >
                <Sparkles className="h-4 w-4" />
                Generate Insights
              </Button>
            </div>
          )}

          {insightsMutation.isPending && (
            <div className="flex flex-col items-center justify-center py-12 gap-3 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
              <p className="text-sm text-muted-foreground">
                Analyzing {isAdmin ? "team" : "your"} data...
              </p>
            </div>
          )}

          {insights && (
            <div className="prose prose-sm max-w-none">
              <Streamdown>{insights}</Streamdown>
            </div>
          )}
        </div>

        {insights && (
          <div className="flex justify-between items-center pt-3 border-t shrink-0">
            <Button variant="outline" size="sm" onClick={handleGenerate} className="gap-2">
              <Sparkles className="h-3.5 w-3.5" />
              Regenerate
            </Button>
            <Button variant="outline" size="sm" onClick={handleCopy} className="gap-2">
              <Copy className="h-3.5 w-3.5" />
              Copy
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
