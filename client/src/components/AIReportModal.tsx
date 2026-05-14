import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { Copy, FileText, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Streamdown } from "streamdown";

interface AIReportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AIReportModal({ open, onOpenChange }: AIReportModalProps) {
  const [report, setReport] = useState<string | null>(null);

  const reportMutation = trpc.ai.performanceReport.useMutation({
    onSuccess: (data) => {
      setReport(data.report);
    },
    onError: (err) => {
      toast.error(err.message || "Failed to generate report");
    },
  });

  const handleGenerate = () => {
    setReport(null);
    reportMutation.mutate();
  };

  const handleCopy = () => {
    if (report) {
      navigator.clipboard.writeText(report);
      toast.success("Copied to clipboard");
    }
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) setReport(null);
    onOpenChange(open);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-blue-600" />
            AI Performance Report — All Analysts
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto min-h-0">
          {!report && !reportMutation.isPending && (
            <div className="flex flex-col items-center justify-center py-12 gap-4 text-center">
              <div className="h-16 w-16 rounded-full bg-blue-50 flex items-center justify-center">
                <FileText className="h-8 w-8 text-blue-600" />
              </div>
              <div>
                <p className="font-medium text-foreground">Generate a structured performance report</p>
                <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                  Analyzes all historical data — deliverables completed, on-time rates, hours per deliverable,
                  weekly trends — and generates a per-analyst performance summary with recommendations.
                </p>
              </div>
              <Button
                onClick={handleGenerate}
                style={{ backgroundColor: "#1F3864" }}
                className="gap-2"
              >
                <Sparkles className="h-4 w-4" />
                Generate Report
              </Button>
            </div>
          )}

          {reportMutation.isPending && (
            <div className="flex flex-col items-center justify-center py-12 gap-3 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
              <p className="text-sm text-muted-foreground">
                Analyzing all analyst data — this may take 10–20 seconds...
              </p>
            </div>
          )}

          {report && (
            <div className="prose prose-sm max-w-none">
              <Streamdown>{report}</Streamdown>
            </div>
          )}
        </div>

        {report && (
          <div className="flex justify-between items-center pt-3 border-t shrink-0">
            <Button variant="outline" size="sm" onClick={handleGenerate} className="gap-2">
              <Sparkles className="h-3.5 w-3.5" />
              Regenerate
            </Button>
            <Button variant="outline" size="sm" onClick={handleCopy} className="gap-2">
              <Copy className="h-3.5 w-3.5" />
              Copy Report
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
