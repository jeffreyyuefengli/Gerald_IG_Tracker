import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Bell, CheckCheck, MessageSquare, AlertCircle, FileText, Clock, Filter } from "lucide-react";
import { toast } from "sonner";

const TYPE_ICONS: Record<string, React.ReactNode> = {
  comment: <MessageSquare className="w-4 h-4 text-blue-500" />,
  status_change: <AlertCircle className="w-4 h-4 text-amber-500" />,
  note: <FileText className="w-4 h-4 text-green-500" />,
  deadline_reminder: <Clock className="w-4 h-4 text-red-500" />,
};

const TYPE_LABELS: Record<string, string> = {
  comment: "Comment",
  status_change: "Status Change",
  note: "Note",
  deadline_reminder: "Deadline",
};

export default function Notifications() {
  const [typeFilter, setTypeFilter] = useState("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const utils = trpc.useUtils();

  const { data, isLoading } = trpc.notifications.listAll.useQuery({
    limit: 200,
    offset: 0,
    type: typeFilter === "all" ? undefined : typeFilter,
    unreadOnly: unreadOnly || undefined,
  });

  const markRead = trpc.notifications.markRead.useMutation({
    onSuccess: () => {
      utils.notifications.listAll.invalidate();
      utils.notifications.unreadCount.invalidate();
      utils.notifications.list.invalidate();
    },
  });

  const markAllRead = trpc.notifications.markAllRead.useMutation({
    onSuccess: () => {
      utils.notifications.listAll.invalidate();
      utils.notifications.unreadCount.invalidate();
      utils.notifications.list.invalidate();
      toast.success("All notifications marked as read");
    },
  });

  const notifications = data?.items ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="max-w-4xl mx-auto p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Bell className="w-6 h-6 text-[#1F3864]" />
          <h1 className="text-2xl font-bold text-[#1F3864]">Notifications</h1>
          {total > 0 && (
            <Badge variant="secondary" className="text-xs">{total} total</Badge>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => markAllRead.mutate()}
          disabled={markAllRead.isPending}
          className="gap-1.5"
        >
          <CheckCheck className="w-4 h-4" />
          Mark All Read
        </Button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 mb-4 bg-gray-50 rounded-lg p-3">
        <Filter className="w-4 h-4 text-muted-foreground" />
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-[160px] h-8 text-sm">
            <SelectValue placeholder="All types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            <SelectItem value="comment">Comments</SelectItem>
            <SelectItem value="status_change">Status Changes</SelectItem>
            <SelectItem value="note">Notes</SelectItem>
            <SelectItem value="deadline_reminder">Deadlines</SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant={unreadOnly ? "default" : "outline"}
          size="sm"
          onClick={() => setUnreadOnly(!unreadOnly)}
          className="h-8 text-xs"
        >
          Unread Only
        </Button>
      </div>

      {/* Notification list */}
      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground">Loading notifications...</div>
      ) : notifications.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <Bell className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p>No notifications{unreadOnly ? " (unread)" : ""}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`flex items-start gap-3 p-3 rounded-lg border transition-colors ${
                n.isRead ? "bg-white border-gray-100" : "bg-blue-50/50 border-blue-100"
              }`}
            >
              <div className="mt-0.5">
                {TYPE_ICONS[n.type] ?? <Bell className="w-4 h-4 text-gray-400" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-900 truncate">{n.title}</span>
                  {!n.isRead && (
                    <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                  )}
                </div>
                {n.message && (
                  <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.message}</p>
                )}
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[11px] text-gray-400">
                    {new Date(n.createdAt).toLocaleString()}
                  </span>
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                    {TYPE_LABELS[n.type] ?? n.type}
                  </Badge>
                </div>
              </div>
              {!n.isRead && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs shrink-0"
                  onClick={() => markRead.mutate({ id: n.id })}
                >
                  Mark Read
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
