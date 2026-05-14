import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import {
  AlertCircle, ArrowLeft, CheckCircle2, Circle, Clock, Edit, FileText,
  Loader2, Plus, Trash2, XCircle, Zap, Flag, History, StickyNote, LayoutTemplate,
} from "lucide-react";
import { PriorityBadge } from "@/components/PriorityBadge";
import { useState } from "react";
import { useLocation, useParams } from "wouter";
import { toast } from "sonner";
import ProjectFormDialog from "@/components/ProjectFormDialog";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";

const STATUS_ICONS: Record<string, React.ReactNode> = {
  "Not Started": <Circle className="h-4 w-4 text-gray-400" />,
  "In Progress": <Clock className="h-4 w-4 text-blue-500" />,
  "Completed": <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
  "Blocked": <XCircle className="h-4 w-4 text-red-500" />,
};

const STATUS_COLORS: Record<string, string> = {
  "Not Started": "bg-gray-50 text-gray-600 border-gray-200",
  "In Progress": "bg-blue-50 text-blue-700 border-blue-200",
  "Completed": "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Blocked": "bg-red-50 text-red-700 border-red-200",
};

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const projectId = parseInt(id ?? "0");
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const isAdmin = user?.role === "admin";
  const utils = trpc.useUtils();

  const [showEdit, setShowEdit] = useState(false);
  const [showAddDeliverable, setShowAddDeliverable] = useState(false);
  const [editingDeliverable, setEditingDeliverable] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"deliverables" | "timeline" | "notes">("deliverables");
  const [showClosureDialog, setShowClosureDialog] = useState(false);
  const [closureReason, setClosureReason] = useState("");
  const requestClosure = trpc.approvals.requestClosure.useMutation({
    onSuccess: () => { setShowClosureDialog(false); setClosureReason(""); toast.success("Closure request submitted for manager approval"); },
    onError: (e) => toast.error(e.message),
  });
  // Change request state for analysts
  const [showChangeRequestDialog, setShowChangeRequestDialog] = useState(false);
  const [changeRequestType, setChangeRequestType] = useState<"status_change" | "deletion">("status_change");
  const [changeRequestStatus, setChangeRequestStatus] = useState("Active");
  const [changeRequestReason, setChangeRequestReason] = useState("");
  const submitChangeRequest = trpc.approvals.submitChangeRequest.useMutation({
    onSuccess: () => { setShowChangeRequestDialog(false); setChangeRequestReason(""); toast.success("Request submitted for manager approval"); },
    onError: (e) => toast.error(e.message),
  });
  const [showAddNote, setShowAddNote] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [showApplyTemplate, setShowApplyTemplate] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [templateStartDate, setTemplateStartDate] = useState(new Date().toISOString().split("T")[0]);

  const { data: timeline, refetch: refetchTimeline } = trpc.projects.timeline.useQuery(
    { id: projectId },
    { enabled: !!projectId }
  );

  const { data, isLoading, refetch } = trpc.projects.detail.useQuery({ id: projectId });

  const { data: notes, refetch: refetchNotes } = trpc.projectNotes.list.useQuery(
    { projectId },
    { enabled: !!projectId }
  );

  const addNote = trpc.projectNotes.add.useMutation({
    onSuccess: () => {
      toast.success("Note added");
      setNoteText("");
      setShowAddNote(false);
      refetchNotes();
      refetchTimeline();
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteNote = trpc.projectNotes.delete.useMutation({
    onSuccess: () => { toast.success("Note deleted"); refetchNotes(); },
    onError: (e) => toast.error(e.message),
  });

  const updateDeliverable = trpc.projects.updateDeliverable.useMutation({
    onSuccess: () => { refetch(); refetchTimeline(); utils.projects.myTasks.invalidate(); },
    onError: (e) => toast.error(e.message),
  });

  const deleteDeliverable = trpc.projects.deleteDeliverable.useMutation({
    onSuccess: () => { toast.success("Deliverable removed"); refetch(); refetchTimeline(); },
    onError: (e) => toast.error(e.message),
  });

  const deleteProject = trpc.projects.delete.useMutation({
    onSuccess: () => { toast.success("Project deleted"); setLocation("/projects"); },
    onError: (e) => toast.error(e.message),
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <AlertCircle className="h-8 w-8 text-muted-foreground mb-2" />
        <p className="text-muted-foreground">Project not found</p>
        <Button variant="outline" className="mt-3" onClick={() => setLocation("/projects")}>
          Back to Projects
        </Button>
      </div>
    );
  }

  const { project, deliverables, assignees, progress, total, completed } = data;
  const isLead = project.leadUserId === user?.id;
  const canEdit = isAdmin || isLead;
  // Any authenticated user can add deliverables to a project
  const canAddDeliverable = !!user;
  const now = new Date();
  const isOverdue = project.endDate && new Date(project.endDate) < now && project.status !== "Closed";

  const handleStatusChange = (deliverableId: number, status: string) => {
    updateDeliverable.mutate({ id: deliverableId, status: status as any });
  };

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Back + header */}
      <div className="flex items-start gap-3">
        <button
          onClick={() => setLocation("/projects")}
          className="mt-1 p-1 rounded hover:bg-accent text-muted-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-xl font-semibold leading-snug">{project.name}</h1>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                <span className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                  project.status === "Active" ? "bg-emerald-100 text-emerald-800 border-emerald-200" :
                  project.status === "Hold" ? "bg-amber-100 text-amber-800 border-amber-200" :
                  "bg-gray-100 text-gray-600 border-gray-200"
                }`}>{project.status}</span>
                <span className="text-[11px] px-2 py-0.5 rounded-full border bg-blue-50 text-blue-700 border-blue-200 font-medium">
                  {project.portfolio}
                </span>
                {project.typeField && (
                  <span className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                    project.typeField === 'Deal' ? 'bg-indigo-50 text-indigo-700 border-indigo-200' :
                    project.typeField === 'Capex' ? 'bg-sky-50 text-sky-700 border-sky-200' :
                    project.typeField === 'Opex' ? 'bg-cyan-50 text-cyan-700 border-cyan-200' :
                    project.typeField === 'Ops' ? 'bg-orange-50 text-orange-700 border-orange-200' :
                    project.typeField === 'Financials' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                    project.typeField === 'Corporate Governance' ? 'bg-rose-50 text-rose-700 border-rose-200' :
                    project.typeField === 'Government Relations' ? 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200' :
                    project.typeField === 'Public Relations' ? 'bg-pink-50 text-pink-700 border-pink-200' :
                    project.typeField === 'Strategy' ? 'bg-violet-50 text-violet-700 border-violet-200' :
                    'bg-gray-50 text-gray-600 border-gray-200'
                  }`}>
                    {project.typeField}
                  </span>
                )}
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              {canEdit && (
                <>
                  <Button size="sm" variant="outline" onClick={() => setShowEdit(true)}>
                    <Edit className="h-3.5 w-3.5 mr-1" />Edit
                  </Button>
                  {isAdmin && (
                    <Button
                      size="sm" variant="outline"
                      className="text-destructive hover:text-destructive"
                      onClick={() => {
                        if (confirm("Delete this project and all its deliverables?")) {
                          deleteProject.mutate({ id: projectId });
                        }
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </>
              )}
              {!isAdmin && (
                <>
                  <Button size="sm" variant="outline" className="text-blue-600 border-blue-200 hover:bg-blue-50"
                    onClick={() => { setChangeRequestType("status_change"); setChangeRequestStatus(project.status); setShowChangeRequestDialog(true); }}>
                    Request Status Change
                  </Button>
                  <Button size="sm" variant="outline" className="text-red-600 border-red-200 hover:bg-red-50"
                    onClick={() => { setChangeRequestType("deletion"); setShowChangeRequestDialog(true); }}>
                    Request Deletion
                  </Button>
                </>
              )}
              {!isAdmin && project?.status !== "Closed" && project?.closureRequestStatus !== "pending" && (
                <Button size="sm" variant="outline" className="text-orange-600 border-orange-200 hover:bg-orange-50"
                  onClick={() => setShowClosureDialog(true)}>
                  Request Closure
                </Button>
              )}
              {!isAdmin && project?.closureRequestStatus === "pending" && (
                <Badge variant="outline" className="text-orange-600 border-orange-300 bg-orange-50">Closure Pending</Badge>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Meta grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {project.commodity && (
          <div className="bg-card border rounded-lg p-3">
            <p className="text-xs text-muted-foreground">Commodity</p>
            <p className="text-sm font-medium mt-0.5">{project.commodity}</p>
          </div>
        )}
        {(project.leadUserId || project.lead) && (
          <div className="bg-card border rounded-lg p-3">
            <p className="text-xs text-muted-foreground">Lead</p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="inline-flex h-6 w-6 rounded-full bg-[#1F3864] text-white text-[10px] font-bold items-center justify-center shrink-0">
                {(project.lead ?? "").charAt(0).toUpperCase()}
              </span>
              <p className="text-sm font-medium">{project.lead}</p>
            </div>
          </div>
        )}
        {assignees.length > 0 && (
          <div className="bg-card border rounded-lg p-3">
            <p className="text-xs text-muted-foreground">Team</p>
            <div className="flex items-center gap-1 mt-1 flex-wrap">
              {assignees.map((a: any) => (
                <span
                  key={a.userId}
                  title={a.name ?? ""}
                  className="inline-flex h-6 w-6 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold items-center justify-center shrink-0"
                >
                  {(a.name ?? "?").charAt(0).toUpperCase()}
                </span>
              ))}
              <span className="text-xs text-muted-foreground ml-1">
                {assignees.map((a: any) => a.name).join(", ")}
              </span>
            </div>
          </div>
        )}
        {project.fromField && (
          <div className="bg-card border rounded-lg p-3">
            <p className="text-xs text-muted-foreground">From (originator)</p>
            <p className="text-sm font-medium mt-0.5">{project.fromField}</p>
          </div>
        )}
        {project.toField && (
          <div className="bg-card border rounded-lg p-3">
            <p className="text-xs text-muted-foreground">To (audience)</p>
            <p className="text-sm font-medium mt-0.5">{project.toField}</p>
          </div>
        )}
        {project.typeField && (
          <div className="bg-card border rounded-lg p-3">
            <p className="text-xs text-muted-foreground">Type</p>
            <p className="text-sm font-medium mt-0.5">{project.typeField}</p>
          </div>
        )}
        {(project.startDate || project.endDate) && (
          <div className={`bg-card border rounded-lg p-3 ${isOverdue ? "border-red-300 bg-red-50" : ""}`}>
            <p className="text-xs text-muted-foreground">Timeline</p>
            <p className={`text-sm font-medium mt-0.5 ${isOverdue ? "text-red-600" : ""}`}>
              {project.startDate && project.endDate
                ? `${project.startDate} → ${project.endDate}`
                : project.startDate || project.endDate}
              {isOverdue && " ⚠"}
            </p>
          </div>
        )}
      </div>

      {/* Progress bar */}
      {total > 0 && (
        <div className="bg-card border rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">Overall Progress</span>
            <span className="text-sm font-semibold">{progress}%</span>
          </div>
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${progress}%`,
                backgroundColor: progress === 100 ? "#10b981" : "#1F3864",
              }}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-1.5">
            {completed} of {total} deliverables completed
          </p>
        </div>
      )}

      {/* Assignees */}
      {assignees.length > 0 && (
        <div className="bg-card border rounded-lg p-4">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Team</p>
          <div className="flex flex-wrap gap-2">
            {assignees.map(a => (
              <span key={a.id} className="text-xs px-2.5 py-1 rounded-full bg-[#1F3864]/10 text-[#1F3864] font-medium">
                {a.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Tabs: Deliverables | Notes | Timeline */}
      <Tabs value={activeTab} onValueChange={v => setActiveTab(v as any)}>
        <div className="flex items-center justify-between mb-3">
          <TabsList>
            <TabsTrigger value="deliverables">Deliverables ({total})</TabsTrigger>
            <TabsTrigger value="notes">
              <StickyNote className="h-3.5 w-3.5 mr-1" />Notes {notes && notes.length > 0 ? `(${notes.length})` : ""}
            </TabsTrigger>
            <TabsTrigger value="timeline">
              <History className="h-3.5 w-3.5 mr-1" />Timeline
            </TabsTrigger>
          </TabsList>
          {activeTab === "deliverables" && (
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setShowAddDeliverable(true)}>
                <Plus className="h-3.5 w-3.5 mr-1" />Add
              </Button>
              <Button size="sm" variant="outline" onClick={() => setShowApplyTemplate(true)}>
                <Zap className="h-3.5 w-3.5 mr-1" />Apply Template
              </Button>
            </div>
          )}
          {canEdit && activeTab === "notes" && (
            <Button size="sm" variant="outline" onClick={() => setShowAddNote(true)}>
              <Plus className="h-3.5 w-3.5 mr-1" />Add Note
            </Button>
          )}
        </div>

        {/* Deliverables tab */}
        <TabsContent value="deliverables">
          {deliverables.length === 0 ? (
            <div className="border rounded-lg p-8 text-center text-muted-foreground text-sm">
              No deliverables yet.
              {canAddDeliverable && (
                <button
                  className="ml-1 text-[#1F3864] underline"
                  onClick={() => setShowAddDeliverable(true)}
                >
                  Add one
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {deliverables.map(d => {
                const isMyTask = d.assignedUserId === user?.id;
                const isDeliverableOverdue = d.deadline && new Date(d.deadline) < now && d.status !== "Completed";

                return (
                  <div
                    key={d.id}
                    className={`border rounded-lg p-3 bg-card ${isDeliverableOverdue ? "border-red-200 bg-red-50/30" : ""}`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 shrink-0">
                        {STATUS_ICONS[d.status]}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`text-sm font-medium cursor-pointer hover:text-[#1F3864] hover:underline ${d.status === "Completed" ? "line-through text-muted-foreground" : ""}`}
                            onClick={() => setLocation(`/deliverables/${d.id}`)}
                          >
                            {d.name}
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {(isMyTask || canEdit) && (
                              <Select
                                value={d.status}
                                onValueChange={(v) => handleStatusChange(d.id, v)}
                              >
                                <SelectTrigger className={`h-6 text-[11px] px-2 py-0 border rounded-full w-auto ${STATUS_COLORS[d.status]}`}>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="Not Started">Not Started</SelectItem>
                                  <SelectItem value="In Progress">In Progress</SelectItem>
                                  <SelectItem value="Completed" disabled={!canEdit}>Completed</SelectItem>
                                  <SelectItem value="Blocked" disabled={!canEdit}>Blocked</SelectItem>
                                </SelectContent>
                              </Select>
                            )}
                            {!isMyTask && !canEdit && (
                              <span className={`text-[11px] px-2 py-0.5 rounded-full border ${STATUS_COLORS[d.status]}`}>
                                {d.status}
                              </span>
                            )}
                            {canEdit && (
                              <button
                                onClick={() => setEditingDeliverable(d)}
                                className="p-1 rounded hover:bg-accent text-muted-foreground"
                              >
                                <Edit className="h-3 w-3" />
                              </button>
                            )}
                            {canEdit && (
                              <button
                                onClick={() => {
                                  if (confirm("Remove this deliverable?")) {
                                    deleteDeliverable.mutate({ id: d.id, projectId: project.id });
                                  }
                                }}
                                className="p-1 rounded hover:bg-accent text-muted-foreground hover:text-destructive"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          {(d as any).priority && <PriorityBadge priority={(d as any).priority} />}
                          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                            {d.assigneeName && (
                              <span className="font-medium text-[#1F3864]">{d.assigneeName}</span>
                            )}
                            {d.deadline && (
                              <span className={isDeliverableOverdue ? "text-red-600 font-medium" : ""}>
                                Due: {d.deadline}{isDeliverableOverdue ? " ⚠" : ""}
                              </span>
                            )}
                            {d.hoursSpent && parseFloat(d.hoursSpent) > 0 && (
                              <span>{d.hoursSpent}h logged</span>
                            )}
                            {d.notes && <span className="italic truncate max-w-xs">{d.notes}</span>}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Notes tab */}
        <TabsContent value="notes">
          <div className="space-y-3">
            {(!notes || notes.length === 0) ? (
              <div className="border rounded-lg p-8 text-center text-muted-foreground text-sm">
                <StickyNote className="h-8 w-8 mx-auto mb-2 opacity-30" />
                No notes yet.
                {canEdit && (
                  <button
                    className="ml-1 text-[#1F3864] underline"
                    onClick={() => setShowAddNote(true)}
                  >
                    Add the first note
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {notes.map((note: any) => (
                  <div key={note.id} className="border rounded-lg p-4 bg-card">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">{note.text}</p>
                        <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                          <span className="font-medium text-[#1F3864]">{note.authorName}</span>
                          <span>·</span>
                          <time>{new Date(note.createdAt).toLocaleString("en-GB", {
                            day: "2-digit", month: "short", year: "numeric",
                            hour: "2-digit", minute: "2-digit",
                          })}</time>
                        </div>
                      </div>
                      {isAdmin && (
                        <button
                          onClick={() => {
                            if (confirm("Delete this note?")) {
                              deleteNote.mutate({ id: note.id });
                            }
                          }}
                          className="p-1 rounded hover:bg-accent text-muted-foreground hover:text-destructive shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        {/* Timeline tab */}
        <TabsContent value="timeline">
          <ProjectTimeline projectId={projectId} project={project} timeline={timeline} />
        </TabsContent>
      </Tabs>

      {/* Add Note Dialog */}
      <Dialog open={showAddNote} onOpenChange={v => { if (!v) { setShowAddNote(false); setNoteText(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Project Note</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Note</Label>
              <Textarea
                value={noteText}
                onChange={e => setNoteText(e.target.value)}
                placeholder="Enter your note here..."
                rows={5}
                className="resize-none"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Notes are permanent records — they cannot be edited after saving.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowAddNote(false); setNoteText(""); }}>Cancel</Button>
            <Button
              disabled={!noteText.trim() || addNote.isPending}
              onClick={() => addNote.mutate({ projectId, text: noteText.trim() })}
              style={{ backgroundColor: "#1F3864" }}
              className="text-white"
            >
              {addNote.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Save Note
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialogs */}
      {canEdit && showEdit && (
        <ProjectFormDialog
          open={showEdit}
          project={{ ...project, assignees }}
          onClose={() => setShowEdit(false)}
          onSuccess={() => { setShowEdit(false); refetch(); }}
        />
      )}

      {canAddDeliverable && showAddDeliverable && (
        <AddDeliverableDialog
          open={showAddDeliverable}
          projectId={projectId}
          onClose={() => setShowAddDeliverable(false)}
          onSuccess={() => { setShowAddDeliverable(false); refetch(); }}
        />
      )}

      {canAddDeliverable && editingDeliverable && (
        <EditDeliverableDialog
          open={!!editingDeliverable}
          deliverable={editingDeliverable}
          onClose={() => setEditingDeliverable(null)}
          onSuccess={() => { setEditingDeliverable(null); refetch(); }}
        />
      )}

      {/* Apply Template Dialog */}
      <ApplyTemplateDialog
        open={showApplyTemplate}
        projectId={projectId}
        onClose={() => setShowApplyTemplate(false)}
        onSuccess={() => { setShowApplyTemplate(false); refetch(); }}
      />

      {/* Change Request Dialog (analyst) */}
      <Dialog open={showChangeRequestDialog} onOpenChange={v => { if (!v) setShowChangeRequestDialog(false); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {changeRequestType === "status_change" ? "Request Project Status Change" : "Request Project Deletion"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {changeRequestType === "status_change" && (
              <div className="space-y-1.5">
                <Label>Proposed Status</Label>
                <Select value={changeRequestStatus} onValueChange={setChangeRequestStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Hold">Hold</SelectItem>
                    <SelectItem value="Closed">Closed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Reason / Justification</Label>
              <Textarea
                value={changeRequestReason}
                onChange={e => setChangeRequestReason(e.target.value)}
                placeholder={changeRequestType === "deletion" ? "Why should this project be deleted?" : "Why should the status change?"}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowChangeRequestDialog(false)}>Cancel</Button>
            <Button
              disabled={submitChangeRequest.isPending || (changeRequestType === "status_change" && changeRequestStatus === project.status)}
              onClick={() => submitChangeRequest.mutate({
                requestType: changeRequestType,
                targetType: "project",
                targetId: projectId,
                proposedStatus: changeRequestType === "status_change" ? changeRequestStatus : undefined,
                reason: changeRequestReason || undefined,
              })}
              style={{ backgroundColor: "#1F3864" }}
              className="text-white"
            >
              {submitChangeRequest.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Submit Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AddDeliverableDialog({ open, projectId, onClose, onSuccess }: any) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [name, setName] = useState("");
  const [status, setStatus] = useState("In Progress");
  const [priority, setPriority] = useState("Medium");
  const [deadline, setDeadline] = useState("");
  const [notes, setNotes] = useState("");
  // Default assignee to the current user
  const [assignedUserId, setAssignedUserId] = useState<string>(() => user?.id ? String(user.id) : "");

  const { data: allUsersRaw } = trpc.manager.teamMembers.useQuery();
  // Analysts can only assign to other analysts (role="user"), not managers
  const allUsers = isAdmin ? (allUsersRaw ?? []) : (allUsersRaw ?? []).filter((u: any) => u.role === "user");

  const mutation = trpc.projects.addDeliverable.useMutation({
    onSuccess: () => { toast.success("Deliverable added"); onSuccess(); },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add Deliverable</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Name *</Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Draft financial model" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Not Started">Not Started</SelectItem>
                  <SelectItem value="In Progress">In Progress</SelectItem>
                  <SelectItem value="Completed">Completed</SelectItem>
                  <SelectItem value="Blocked">Blocked</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Critical">🔴 Critical</SelectItem>
                  <SelectItem value="High">🟠 High</SelectItem>
                  <SelectItem value="Medium">🔵 Medium</SelectItem>
                  <SelectItem value="Low">⚪ Low</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Deadline *</Label>
            <Input type="date" value={deadline} onChange={e => setDeadline(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label>Assign To</Label>
            <Select value={assignedUserId || "__none__"} onValueChange={v => setAssignedUserId(v === "__none__" ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Unassigned</SelectItem>
                {allUsers?.map((a: any) => (
                  <SelectItem key={a.id} value={String(a.id)}>{a.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional notes..." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!name.trim() || !deadline || mutation.isPending}
            onClick={() => {
              if (!deadline) { toast.error("Deadline is required"); return; }
              mutation.mutate({
                projectId,
                name,
                status: status as any,
                priority: priority as any,
                deadline: deadline,
                assignedUserId: assignedUserId ? parseInt(assignedUserId) : null,
                notes: notes || undefined,
              });
            }}
            style={{ backgroundColor: "#1F3864" }}
            className="text-white"
          >
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            Add Deliverable
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditDeliverableDialog({ open, deliverable, onClose, onSuccess }: any) {
  const [name, setName] = useState(deliverable.name ?? "");
  const [status, setStatus] = useState(deliverable.status ?? "Not Started");
  const [priority, setPriority] = useState(deliverable.priority ?? "Medium");
  const [deadline, setDeadline] = useState(deliverable.deadline ?? "");
  const [notes, setNotes] = useState(deliverable.notes ?? "");
  const [assignedUserId, setAssignedUserId] = useState<string>(
    deliverable.assignedUserId ? String(deliverable.assignedUserId) : ""
  );
  const [hoursSpent, setHoursSpent] = useState(deliverable.hoursSpent ?? "0");

  const { user: currentUser } = useAuth();
  const isAdminUser = currentUser?.role === "admin";
  const { data: allAnalystsRaw } = trpc.manager.teamMembers.useQuery();
  // Analysts can only assign to other analysts (role="user"), not managers
  const analysts = isAdminUser ? (allAnalystsRaw ?? []) : (allAnalystsRaw ?? []).filter((u: any) => u.role === "user");
  const utils = trpc.useUtils();

  const mutation = trpc.projects.updateDeliverable.useMutation({
    onSuccess: () => { toast.success("Deliverable updated"); utils.projects.myTasks.invalidate(); onSuccess(); },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Edit Deliverable</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Name *</Label>
            <Input value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Not Started">Not Started</SelectItem>
                  <SelectItem value="In Progress">In Progress</SelectItem>
                  <SelectItem value="Completed">Completed</SelectItem>
                  <SelectItem value="Blocked">Blocked</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Deadline *</Label>
              <Input type="date" value={deadline} onChange={e => setDeadline(e.target.value)} required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Critical">🔴 Critical</SelectItem>
                  <SelectItem value="High">🟠 High</SelectItem>
                  <SelectItem value="Medium">🔵 Medium</SelectItem>
                  <SelectItem value="Low">⚪ Low</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Assign To</Label>
              <Select value={assignedUserId || "__none__"} onValueChange={v => setAssignedUserId(v === "__none__" ? "" : v)}>
                <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Unassigned</SelectItem>
                  {analysts?.map(a => (
                    <SelectItem key={a.id} value={String(a.id)}>{a.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Hours Spent</Label>
            <Input type="number" min="0" step="0.5" value={hoursSpent} onChange={e => setHoursSpent(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Input value={notes} onChange={e => setNotes(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!name.trim() || !deadline || mutation.isPending}
            onClick={() => {
              if (!deadline) { toast.error("Deadline is required"); return; }
              mutation.mutate({
                id: deliverable.id,
                name,
                status: status as any,
                priority: priority as any,
                deadline: deadline || null,
                assignedUserId: assignedUserId ? parseInt(assignedUserId) : null,
                notes,
                hoursSpent: parseFloat(hoursSpent) || 0,
              });
            }}
            style={{ backgroundColor: "#1F3864" }}
            className="text-white"
          >
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Timeline Component ──────────────────────────────────────────────────────

const EVENT_CONFIG: Record<string, { icon: React.ReactNode; color: string; label: string }> = {
  project_initiated: {
    icon: <Flag className="h-3.5 w-3.5" />,
    color: "bg-[#1F3864] text-white",
    label: "Project Initiated",
  },
  project_updated: {
    icon: <Edit className="h-3.5 w-3.5" />,
    color: "bg-slate-500 text-white",
    label: "Project Updated",
  },
  status_changed: {
    icon: <Zap className="h-3.5 w-3.5" />,
    color: "bg-amber-500 text-white",
    label: "Status Changed",
  },
  note_added: {
    icon: <StickyNote className="h-3.5 w-3.5" />,
    color: "bg-sky-500 text-white",
    label: "Note Added",
  },
  deliverable_added: {
    icon: <Plus className="h-3.5 w-3.5" />,
    color: "bg-emerald-500 text-white",
    label: "Deliverable Added",
  },
  deliverable_completed: {
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
    color: "bg-emerald-600 text-white",
    label: "Deliverable Completed",
  },
  deliverable_deleted: {
    icon: <Trash2 className="h-3.5 w-3.5" />,
    color: "bg-red-500 text-white",
    label: "Deliverable Removed",
  },
};

function formatEventTime(date: Date | string): string {
  const d = new Date(date);
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ProjectTimeline({ projectId, project, timeline }: {
  projectId: number;
  project: any;
  timeline: any[] | undefined;
}) {
  const events = timeline ?? [];

  // Synthesize a "project initiated" entry from startDate (or createdAt as fallback) if no events yet
  const initiationDate = project?.startDate || project?.createdAt;
  const displayEvents = events.length === 0 && initiationDate
    ? [{
        id: 0,
        eventType: "project_initiated",
        description: `Project "${project.name}" initiated${project?.startDate ? ` — start date ${project.startDate}` : ""}`,
        userName: null,
        createdAt: initiationDate,
        deliverableId: null,
      }]
    : events;

  if (displayEvents.length === 0) {
    return (
      <div className="border rounded-lg p-8 text-center text-muted-foreground text-sm">
        <History className="h-8 w-8 mx-auto mb-2 opacity-30" />
        No timeline events yet. Events are recorded when you edit the project or manage deliverables.
      </div>
    );
  }

  return (
    <div className="border rounded-lg bg-card">
      <ScrollArea className="max-h-[520px]">
        <div className="p-4">
          <div className="relative">
            {/* Vertical line */}
            <div className="absolute left-[18px] top-0 bottom-0 w-px bg-border" />

            <div className="space-y-0">
              {displayEvents.map((event: any, idx: number) => {
                const cfg = EVENT_CONFIG[event.eventType] ?? {
                  icon: <Circle className="h-3.5 w-3.5" />,
                  color: "bg-gray-400 text-white",
                  label: event.eventType,
                };
                const isLast = idx === displayEvents.length - 1;

                return (
                  <div key={event.id} className="flex gap-4 relative">
                    {/* Dot */}
                    <div className="shrink-0 flex flex-col items-center" style={{ width: 36 }}>
                      <div className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 z-10 ${cfg.color}`}>
                        {cfg.icon}
                      </div>
                      {!isLast && <div className="flex-1 w-px bg-transparent" />}
                    </div>

                    {/* Content */}
                    <div className={`flex-1 pb-5 ${isLast ? "" : ""}`}>
                      <div className="flex items-start gap-4 pt-1.5">
                        <time className="text-xs text-muted-foreground whitespace-nowrap shrink-0 pt-0.5 min-w-[130px]">
                          {formatEventTime(event.createdAt)}
                        </time>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium leading-snug">{event.description}</p>
                          {event.userName && (
                            <p className="text-xs text-muted-foreground mt-0.5">by {event.userName}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </ScrollArea>
    </div>
  );
}

function ApplyTemplateDialog({ open, projectId, onClose, onSuccess }: any) {
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [startDate, setStartDate] = useState(new Date().toISOString().split("T")[0]);

  const { data: templates } = trpc.templates.list.useQuery(undefined, { enabled: open });

  const applyMutation = trpc.templates.applyTemplate.useMutation({
    onSuccess: () => {
      toast.success("Template applied — deliverables created");
      onSuccess();
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <LayoutTemplate className="h-5 w-5 text-cyan-600" />
            Apply Template
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Template</Label>
            <Select value={selectedTemplateId} onValueChange={setSelectedTemplateId}>
              <SelectTrigger><SelectValue placeholder="Select a template" /></SelectTrigger>
              <SelectContent className="z-[200]">
                {templates?.map((t: any) => (
                  <SelectItem key={t.id} value={String(t.id)}>
                    {t.name} ({t.items.length} items)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Start Date</Label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <p className="text-xs text-muted-foreground mt-1">Deadlines are calculated relative to this date.</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!selectedTemplateId || applyMutation.isPending}
            onClick={() => applyMutation.mutate({
              templateId: Number(selectedTemplateId),
              projectId,
              startDate,
            })}
            style={{ backgroundColor: "#1F3864" }}
            className="text-white"
          >
            {applyMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
