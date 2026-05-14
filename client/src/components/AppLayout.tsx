import { useAuth } from "@/_core/hooks/useAuth";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { History, LayoutDashboard, LogOut, Settings, Menu, X, FolderOpen, CheckSquare, Sparkles, Bell, CalendarDays, RepeatIcon, BarChart3, Flame, ScrollText, FileText, Target, LayoutTemplate, Sun, Timer, Search, BookOpen, ClipboardCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Loader2 } from "lucide-react";
import { AIInsightsModal } from "@/components/AIInsightsModal";
import { trpc } from "@/lib/trpc";
import { DeliverableDetailModal, type DeliverableInfo } from "@/components/DeliverableDetailModal";

interface AppLayoutProps {
  children: React.ReactNode;
  requireAdmin?: boolean;
}

export default function AppLayout({ children, requireAdmin }: AppLayoutProps) {
  const { user, loading, logout } = useAuth();
  const [location, setLocation] = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [aiInsightsOpen, setAiInsightsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifDeliverableId, setNotifDeliverableId] = useState<number | null>(null);

  const utils = trpc.useUtils();

  const { data: unreadCount = 0 } = trpc.notifications.unreadCount.useQuery(undefined, {
    enabled: !!user,
    refetchInterval: 30000,
  });

  const { data: notifications = [] } = trpc.notifications.list.useQuery(undefined, {
    enabled: !!user && notifOpen,
  });

  const markRead = trpc.notifications.markRead.useMutation({
    onSuccess: () => {
      utils.notifications.unreadCount.invalidate();
      utils.notifications.list.invalidate();
    },
  });

  const markAllRead = trpc.notifications.markAllRead.useMutation({
    onSuccess: () => {
      utils.notifications.unreadCount.invalidate();
      utils.notifications.list.invalidate();
    },
  });

  useEffect(() => {
    if (!loading && !user) {
      window.location.href = "/login";
    }
  }, [loading, user]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location]);

  // Fetch deliverable details for notification modal
  const { data: notifDeliverableData } = trpc.projects.myTasks.useQuery(undefined, {
    enabled: !!user,
  });

  function getDeliverableInfo(deliverableId: number): DeliverableInfo | null {
    const tasks = notifDeliverableData?.deliverables ?? [];
    const task = tasks.find(t => t.id === deliverableId);
    if (task) {
      return {
        id: task.id,
        name: task.name ?? "Deliverable",
        status: task.status,
        deadline: task.deadline,
        startDate: (task as any).startDate ?? null,
        hoursSpent: task.hoursSpent,
        notes: task.notes,
        projectName: task.projectName,
      };
    }
    // Fallback for admins who may not have it in myTasks
    return { id: deliverableId, name: "Deliverable", status: "Unknown" };
  }

  function handleNotifClick(notif: typeof notifications[0]) {
    // Mark as read
    if (!notif.isRead) {
      markRead.mutate({ id: notif.id });
    }
    // If it has a deliverableId, open the detail modal
    if (notif.deliverableId) {
      setNotifDeliverableId(notif.deliverableId);
    }
    setNotifOpen(false);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user) return null;

  if (requireAdmin && user.role !== "admin") {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Access denied. Manager access required.</p>
      </div>
    );
  }

  const isAdmin = user.role === "admin";

  const navItems = isAdmin
    ? [
        { icon: Sun, label: "Today", path: "/today" },
        { icon: LayoutDashboard, label: "Dashboard", path: "/dashboard" },
        { icon: FolderOpen, label: "Projects", path: "/projects" },
        { icon: CalendarDays, label: "Schedule", path: "/schedule" },
        { icon: RepeatIcon, label: "Routine Tasks", path: "/routine-tasks" },
        { icon: Flame, label: "Workload", path: "/workload" },
        { icon: Target, label: "Goals", path: "/goals" },
        { icon: LayoutTemplate, label: "Templates", path: "/templates" },
        { icon: BarChart3, label: "Variance Report", path: "/variance-report" },
        { icon: FileText, label: "Weekly Digest", path: "/weekly-digest" },
        { icon: ScrollText, label: "Activity Log", path: "/activity-log" },
        { icon: Search, label: "Search", path: "/search" },
        { icon: History, label: "My History", path: "/history" },
        { icon: ClipboardCheck, label: "Approvals", path: "/approvals" },
        { icon: Bell, label: "Notifications", path: "/notifications" },
        { icon: BookOpen, label: "Reflections", path: "/reflection" },
        { icon: Settings, label: "Settings", path: "/settings" },
      ]
    : [
        { icon: Sun, label: "Today", path: "/today" },
        { icon: CheckSquare, label: "My Tasks", path: "/my-tasks" },
        { icon: FolderOpen, label: "Projects", path: "/projects" },
        { icon: CalendarDays, label: "Schedule", path: "/schedule" },
        { icon: Timer, label: "Focus Timer", path: "/focus" },
        { icon: RepeatIcon, label: "Routine Tasks", path: "/routine-tasks" },
        { icon: Target, label: "Goals", path: "/goals" },
        { icon: Search, label: "Search", path: "/search" },
        { icon: BookOpen, label: "Reflection", path: "/reflection" },
        { icon: ClipboardCheck, label: "My Submissions", path: "/my-submissions" },
        { icon: Flame, label: "My Workload", path: "/my-workload" },
        { icon: Bell, label: "Notifications", path: "/notifications" },
        { icon: Settings, label: "Settings", path: "/settings" },
      ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="h-14 flex items-center justify-between px-4 md:px-6 text-white shrink-0" style={{ backgroundColor: "#1F3864" }}>
        <div className="flex items-center gap-3">
          <button
            className="md:hidden p-1 rounded hover:bg-white/10"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <span className="font-semibold text-sm md:text-base">Gerald Group</span>
          <span className="hidden sm:inline text-xs text-white/60">Investment Team</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setAiInsightsOpen(true)}
            className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 transition-colors"
            title="AI Insights"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">AI Insights</span>
          </button>

          {/* Notification Bell */}
          <div className="relative">
            <button
              onClick={() => setNotifOpen(!notifOpen)}
              className="relative p-1.5 rounded-md hover:bg-white/10 transition-colors"
              title="Notifications"
            >
              <Bell className="h-4.5 w-4.5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 flex items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white px-1">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>

            {/* Notification dropdown */}
            {notifOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                <div className="absolute right-0 top-full mt-2 w-80 max-h-96 bg-card border rounded-lg shadow-lg z-50 overflow-hidden flex flex-col">
                  <div className="flex items-center justify-between px-4 py-2.5 border-b bg-muted/50">
                    <span className="text-sm font-semibold text-foreground">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        onClick={() => markAllRead.mutate()}
                        className="text-xs text-[#1F3864] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="overflow-y-auto flex-1">
                    {notifications.length === 0 ? (
                      <div className="py-8 text-center text-sm text-muted-foreground">
                        No notifications
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          onClick={() => handleNotifClick(n)}
                          className={`w-full text-left px-4 py-3 border-b last:border-b-0 hover:bg-muted/50 transition-colors ${
                            !n.isRead ? "bg-blue-50/60" : ""
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            {!n.isRead && (
                              <span className="mt-1.5 h-2 w-2 rounded-full bg-blue-500 shrink-0" />
                            )}
                            <div className="flex-1 min-w-0">
                              <p className={`text-sm truncate ${!n.isRead ? "font-semibold text-foreground" : "text-foreground"}`}>
                                {n.title}
                              </p>
                              {n.message && (
                                <p className="text-xs text-muted-foreground mt-0.5 truncate">{n.message}</p>
                              )}
                              <p className="text-[10px] text-muted-foreground mt-1">
                                {new Date(n.createdAt).toLocaleString()}
                              </p>
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 hover:bg-white/10 rounded-md px-2 py-1 transition-colors">
                <Avatar className="h-7 w-7">
                  <AvatarFallback className="text-xs bg-white/20 text-white">
                    {user.name?.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="text-sm hidden sm:inline">{user.name}</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <div className="px-2 py-1.5">
                <p className="text-sm font-medium">{user.name}</p>
                <p className="text-xs text-muted-foreground">{user.email}</p>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setLocation("/settings")} className="cursor-pointer">
                <Settings className="mr-2 h-4 w-4" />
                Settings
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={async () => { await logout(); window.location.href = "/login"; }}
                className="cursor-pointer text-destructive focus:text-destructive"
              >
                <LogOut className="mr-2 h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <AIInsightsModal open={aiInsightsOpen} onOpenChange={setAiInsightsOpen} isAdmin={isAdmin} />

      {/* Deliverable detail modal opened from notification */}
      <DeliverableDetailModal
        open={!!notifDeliverableId}
        onClose={() => setNotifDeliverableId(null)}
        deliverable={notifDeliverableId ? getDeliverableInfo(notifDeliverableId) : null}
        canUpload={true}
        canEdit={!isAdmin}
      />

      <div className="flex flex-1">
        {/* Sidebar - desktop */}
        <aside className="hidden md:flex w-52 border-r bg-card flex-col py-4 px-3 shrink-0">
          <nav className="space-y-1">
            {navItems.map((item) => {
              const isActive = location === item.path;
              return (
                <button
                  key={item.path}
                  onClick={() => setLocation(item.path)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors ${
                    isActive
                      ? "bg-accent font-medium text-foreground"
                      : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                  }`}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div className="md:hidden fixed inset-0 top-14 z-50 bg-background/95 backdrop-blur-sm">
            <nav className="p-4 space-y-1">
              {navItems.map((item) => {
                const isActive = location === item.path;
                return (
                  <button
                    key={item.path}
                    onClick={() => setLocation(item.path)}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-md text-sm transition-colors ${
                      isActive
                        ? "bg-accent font-medium text-foreground"
                        : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                    }`}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
        )}

        {/* Main content */}
        <main className="flex-1 p-4 md:p-6 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
