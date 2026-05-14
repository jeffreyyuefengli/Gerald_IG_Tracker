import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FileText, Sparkles, RefreshCw } from "lucide-react";
import { toast } from "sonner";

export default function WeeklyDigest() {
  const { user } = useAuth();


  const { data: digests, isLoading, refetch } = trpc.digest.list.useQuery();
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const { data: selectedDigest } = trpc.digest.get.useQuery(
    { id: selectedId! },
    { enabled: !!selectedId }
  );

  const generateMutation = trpc.digest.generate.useMutation({
    onSuccess: (data) => {
      toast.success(`Digest generated for week of ${data.weekStartDate}`);
      refetch();
      setSelectedId(data.id);
    },
    onError: (err) => {
      toast.error(err.message);
    },
  });

  const checkDeadlinesMutation = trpc.digest.checkDeadlines.useMutation({
    onSuccess: (data) => {
      toast.success(`Deadline check complete: ${data.sent} notifications sent`);
    },
  });

  if (user?.role !== "admin") {
    return <div className="text-center py-12 text-muted-foreground">Access restricted to managers.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <FileText className="h-6 w-6 text-teal-500" />
            Weekly Digest
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Auto-generated weekly performance reports with AI commentary
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => checkDeadlinesMutation.mutate()}
            disabled={checkDeadlinesMutation.isPending}
          >
            <RefreshCw className="h-4 w-4 mr-1" />
            Check Deadlines
          </Button>
          <Button
            size="sm"
            onClick={() => generateMutation.mutate()}
            disabled={generateMutation.isPending}
          >
            <Sparkles className="h-4 w-4 mr-1" />
            {generateMutation.isPending ? "Generating..." : "Generate Now"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Digest list */}
        <div className="space-y-2">
          <h3 className="text-sm font-medium text-muted-foreground">Past Reports</h3>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading...</p>
          ) : !digests || digests.length === 0 ? (
            <p className="text-sm text-muted-foreground">No digests yet. Click "Generate Now" to create one.</p>
          ) : (
            digests.map((d: any) => (
              <Card
                key={d.id}
                className={`cursor-pointer transition-colors hover:bg-accent/50 ${selectedId === d.id ? "border-primary" : ""}`}
                onClick={() => setSelectedId(d.id)}
              >
                <CardContent className="p-3">
                  <p className="text-sm font-medium">{d.weekStartDate} — {d.weekEndDate}</p>
                  <p className="text-xs text-muted-foreground">
                    Generated {new Date(d.createdAt).toLocaleDateString()}
                  </p>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        {/* Selected digest content */}
        <div className="lg:col-span-2">
          {selectedDigest ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  Week of {selectedDigest.weekStartDate} — {selectedDigest.weekEndDate}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div
                  className="prose prose-sm max-w-none dark:prose-invert"
                  dangerouslySetInnerHTML={{ __html: selectedDigest.htmlContent }}
                />
                {selectedDigest.aiCommentary && (
                  <div className="mt-4 p-4 rounded-lg bg-primary/5 border border-primary/10">
                    <div className="flex items-center gap-2 mb-2">
                      <Sparkles className="h-4 w-4 text-primary" />
                      <span className="text-sm font-medium">AI Insight</span>
                    </div>
                    <p className="text-sm text-foreground">{selectedDigest.aiCommentary}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="flex items-center justify-center h-64 text-muted-foreground text-sm">
              Select a report from the left to view, or generate a new one.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
