import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollText, User, Calendar } from "lucide-react";

export default function ActivityLog() {
  const { user } = useAuth();
  const [filterUserId, setFilterUserId] = useState<string>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(0);
  const limit = 50;

  const { data: usersData } = trpc.manager.allUsers.useQuery();

  const { data, isLoading } = trpc.activityLog.list.useQuery({
    userId: filterUserId !== "all" ? Number(filterUserId) : undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
    limit,
    offset: page * limit,
  });

  const actionColor = (action: string) => {
    if (action.includes("created") || action.includes("added")) return "bg-emerald-500/10 text-emerald-700 border-emerald-200";
    if (action.includes("completed")) return "bg-blue-500/10 text-blue-700 border-blue-200";
    if (action.includes("updated") || action.includes("changed")) return "bg-amber-500/10 text-amber-700 border-amber-200";
    if (action.includes("deleted")) return "bg-red-500/10 text-red-700 border-red-200";
    if (action.includes("login")) return "bg-purple-500/10 text-purple-700 border-purple-200";
    return "bg-muted text-muted-foreground border-border";
  };

  if (user?.role !== "admin") {
    return <div className="text-center py-12 text-muted-foreground">Access restricted to managers.</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <ScrollText className="h-6 w-6 text-indigo-500" />
          Activity Log
        </h1>
        <p className="text-muted-foreground text-sm mt-1">
          Chronological audit trail of all user actions
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <Select value={filterUserId} onValueChange={setFilterUserId}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="All Users" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Users</SelectItem>
            {usersData?.map((u: any) => (
              <SelectItem key={u.id} value={String(u.id)}>
                {u.name ?? u.email}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="w-[160px]"
          placeholder="Start date"
        />
        <Input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="w-[160px]"
          placeholder="End date"
        />
        {(filterUserId !== "all" || startDate || endDate) && (
          <Button variant="ghost" size="sm" onClick={() => { setFilterUserId("all"); setStartDate(""); setEndDate(""); setPage(0); }}>
            Clear
          </Button>
        )}
      </div>

      {/* Results */}
      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground">Loading activity...</div>
      ) : !data || data.entries.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">No activity found for the selected filters.</div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{data.total} total entries</p>
          <div className="space-y-2">
            {data.entries.map((entry: any) => (
              <Card key={entry.id} className="p-3">
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 mt-0.5">
                    <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
                      <User className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-sm">{entry.userName}</span>
                      <Badge variant="outline" className={`text-[10px] ${actionColor(entry.action)}`}>
                        {entry.action}
                      </Badge>
                    </div>
                    {entry.entityName && (
                      <p className="text-sm text-foreground mt-0.5">
                        {entry.entityType}: <span className="font-medium">{entry.entityName}</span>
                      </p>
                    )}
                    {entry.details && (
                      <p className="text-xs text-muted-foreground mt-0.5">{entry.details}</p>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground flex items-center gap-1 flex-shrink-0">
                    <Calendar className="h-3 w-3" />
                    {new Date(entry.createdAt).toLocaleString()}
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between">
            <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            <span className="text-sm text-muted-foreground">
              Page {page + 1} of {Math.ceil(data.total / limit)}
            </span>
            <Button variant="outline" size="sm" disabled={(page + 1) * limit >= data.total} onClick={() => setPage(page + 1)}>
              Next
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
