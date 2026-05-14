import { useState } from "react";
import AppLayout from "@/components/AppLayout";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CheckCircle, XCircle, ClipboardCheck, FolderOpen, ListTodo, AlertCircle, Pencil, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";

// ─── Constants ────────────────────────────────────────────────────────────────

const PORTFOLIOS = ["Marampa", "Soremi", "Investment/STF", "Gerald Other"] as const;
const PRIORITIES = ["Critical", "High", "Medium", "Low"] as const;
const STATUSES_PROJECT = ["Active", "Hold", "Closed"] as const;
const STATUSES_DELIVERABLE = ["Not Started", "In Progress", "Completed", "Blocked"] as const;
const FROM_OPTIONS = ["Board", "CEO", "Trading Desk", "CFO", "External Party", "Internal", "Other"];
const TO_OPTIONS   = ["Board", "Auditor", "Lender", "Counterparty", "Internal", "Regulator", "Other"];
const TYPE_OPTIONS = ["Deal", "Capex", "Opex", "Ops", "Financials", "Corporate Governance", "Government Relations", "Public Relations", "Strategy"];

// ─── Edit-before-approve: Project ─────────────────────────────────────────────

function EditProjectDialog({
  project,
  onClose,
  onSuccess,
}: {
  project: any;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [name, setName] = useState(project.name ?? "");
  const [portfolio, setPortfolio] = useState<typeof PORTFOLIOS[number]>(project.portfolio ?? "Investment/STF");
  const [status, setStatus] = useState<typeof STATUSES_PROJECT[number]>(project.status ?? "Active");
  const [priority, setPriority] = useState<typeof PRIORITIES[number]>(project.priority ?? "Medium");
  const [category, setCategory] = useState(project.category ?? "");
  const [commodity, setCommodity] = useState(project.commodity ?? "");
  const [startDate, setStartDate] = useState(project.startDate ?? "");
  const [endDate, setEndDate] = useState(project.endDate ?? "");
  const [description, setDescription] = useState(project.description ?? "");
  const [strategicConsideration, setStrategicConsideration] = useState(project.strategicConsideration ?? "");
  const [leadUserId, setLeadUserId] = useState(project.leadUserId ? String(project.leadUserId) : "__none__");
  const [selectedAnalysts, setSelectedAnalysts] = useState<number[]>(project.assigneeIds ?? []);
  const [fromSelected, setFromSelected] = useState(() => {
    const v = project.fromField;
    if (!v) return "__none__";
    if (FROM_OPTIONS.includes(v)) return v;
    return "Other";
  });
  const [fromCustom, setFromCustom] = useState(() => {
    const v = project.fromField;
    if (!v || FROM_OPTIONS.includes(v)) return "";
    return v;
  });
  const [toSelected, setToSelected] = useState(() => {
    const v = project.toField;
    if (!v) return "__none__";
    if (TO_OPTIONS.includes(v)) return v;
    return "Other";
  });
  const [toCustom, setToCustom] = useState(() => {
    const v = project.toField;
    if (!v || TO_OPTIONS.includes(v)) return "";
    return v;
  });
  const [typeSelected, setTypeSelected] = useState(project.typeField ?? "__none__");

  const { data: allUsers } = trpc.manager.allUsers.useQuery();
  const { data: analysts } = trpc.manager.analysts.useQuery();

  const mutation = trpc.approvals.editAndApproveProject.useMutation({
    onSuccess: () => { onSuccess(); onClose(); toast.success("Project approved with edits"); },
    onError: (e) => toast.error(e.message),
  });

  function toggleAnalyst(id: number) {
    setSelectedAnalysts(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }

  function handleApprove() {
    const resolvedFrom = fromSelected === "__none__" ? null : fromSelected === "Other" ? (fromCustom.trim() || null) : fromSelected;
    const resolvedTo = toSelected === "__none__" ? null : toSelected === "Other" ? (toCustom.trim() || null) : toSelected;
    const resolvedType = typeSelected === "__none__" ? undefined : typeSelected;
    const resolvedLeadUserId = leadUserId && leadUserId !== "__none__" ? Number(leadUserId) : null;
    const leadUser = (allUsers ?? []).find(u => u.id === resolvedLeadUserId);

    mutation.mutate({
      id: project.id,
      name: name.trim(),
      portfolio,
      status,
      priority,
      category: category || undefined,
      commodity: commodity || undefined,
      startDate: startDate || null,
      endDate: endDate || null,
      description: description || undefined,
      strategicConsideration: strategicConsideration || undefined,
      leadUserId: resolvedLeadUserId,
      lead: leadUser?.name ?? "",
      assigneeIds: selectedAnalysts,
      fromField: resolvedFrom,
      toField: resolvedTo,
      typeField: resolvedType,
    });
  }

  return (
    <Dialog open onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-4 w-4 text-amber-500" />
            Edit &amp; Approve Project
          </DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground -mt-2">Submitted by <span className="font-medium">{project.submitterName}</span>. Edit any fields before approving.</p>
        <div className="space-y-4 mt-2">
          <div className="space-y-1.5">
            <Label>Project Name *</Label>
            <Input value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Portfolio</Label>
              <Select value={portfolio} onValueChange={v => setPortfolio(v as typeof PORTFOLIOS[number])}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PORTFOLIOS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={v => setStatus(v as typeof STATUSES_PROJECT[number])}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{STATUSES_PROJECT.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Priority</Label>
            <Select value={priority} onValueChange={v => setPriority(v as typeof PRIORITIES[number])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Critical">🔴 Critical</SelectItem>
                <SelectItem value="High">🟠 High</SelectItem>
                <SelectItem value="Medium">🔵 Medium</SelectItem>
                <SelectItem value="Low">⚪ Low</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>From</Label>
              <Select value={fromSelected} onValueChange={v => { setFromSelected(v); if (v !== "Other") setFromCustom(""); }}>
                <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Not set —</SelectItem>
                  {FROM_OPTIONS.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                </SelectContent>
              </Select>
              {fromSelected === "Other" && <Input value={fromCustom} onChange={e => setFromCustom(e.target.value)} placeholder="Specify…" className="mt-1" />}
            </div>
            <div className="space-y-1.5">
              <Label>To</Label>
              <Select value={toSelected} onValueChange={v => { setToSelected(v); if (v !== "Other") setToCustom(""); }}>
                <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Not set —</SelectItem>
                  {TO_OPTIONS.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                </SelectContent>
              </Select>
              {toSelected === "Other" && <Input value={toCustom} onChange={e => setToCustom(e.target.value)} placeholder="Specify…" className="mt-1" />}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={typeSelected} onValueChange={setTypeSelected}>
              <SelectTrigger><SelectValue placeholder="Select type…" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">— Not set —</SelectItem>
                {TYPE_OPTIONS.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {portfolio === "Investment/STF" && (
            <div className="space-y-1.5">
              <Label>Commodity</Label>
              <Input value={commodity} onChange={e => setCommodity(e.target.value)} placeholder="e.g. Tin Conc - UK" />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Start Date</Label>
              <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>End Date</Label>
              <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Lead</Label>
            <Select value={leadUserId} onValueChange={v => setLeadUserId(v || "__none__")}>
              <SelectTrigger><SelectValue placeholder="Select lead…" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">— No lead —</SelectItem>
                {(allUsers ?? []).map(u => <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {analysts && analysts.length > 0 && (
            <div className="space-y-1.5">
              <Label>Involved Members</Label>
              <div className="flex flex-wrap gap-2">
                {analysts.map(a => (
                  <button key={a.id} type="button" onClick={() => toggleAnalyst(a.id)}
                    className={`px-3 py-1 rounded-full text-xs border transition-colors ${selectedAnalysts.includes(a.id) ? "bg-[#1F3864] text-white border-[#1F3864]" : "bg-background text-muted-foreground border-border hover:border-[#1F3864]/50"}`}>
                    {a.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Description</Label>
            <Textarea value={description} onChange={e => setDescription(e.target.value)} rows={2} />
          </div>
          <div className="space-y-1.5">
            <Label>Strategic Consideration</Label>
            <Input value={strategicConsideration} onChange={e => setStrategicConsideration(e.target.value)} />
          </div>
        </div>
        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!name.trim() || mutation.isPending} onClick={handleApprove} className="bg-green-600 hover:bg-green-700 text-white">
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            <CheckCircle className="h-4 w-4 mr-1" />
            Approve with Edits
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Edit-before-approve: Deliverable ─────────────────────────────────────────

function EditDeliverableDialog({
  deliverable,
  onClose,
  onSuccess,
}: {
  deliverable: any;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [name, setName] = useState(deliverable.name ?? "");
  const [status, setStatus] = useState<typeof STATUSES_DELIVERABLE[number]>(deliverable.status ?? "Not Started");
  const [priority, setPriority] = useState<typeof PRIORITIES[number]>(deliverable.priority ?? "Medium");
  const [deadline, setDeadline] = useState(deliverable.deadline ?? "");
  const [notes, setNotes] = useState(deliverable.notes ?? "");
  const [assignedUserId, setAssignedUserId] = useState(deliverable.assignedUserId ? String(deliverable.assignedUserId) : "__none__");

  const { data: analysts } = trpc.manager.analysts.useQuery();

  const mutation = trpc.approvals.editAndApproveDeliverable.useMutation({
    onSuccess: () => { onSuccess(); onClose(); toast.success("Task approved with edits"); },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Dialog open onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-4 w-4 text-amber-500" />
            Edit &amp; Approve Task
          </DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground -mt-2">Submitted by <span className="font-medium">{deliverable.submitterName}</span>. Edit any fields before approving.</p>
        <div className="space-y-4 mt-2">
          <div className="space-y-1.5">
            <Label>Task Name *</Label>
            <Input value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={v => setStatus(v as typeof STATUSES_DELIVERABLE[number])}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{STATUSES_DELIVERABLE.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <Select value={priority} onValueChange={v => setPriority(v as typeof PRIORITIES[number])}>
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
            <Label>Deadline</Label>
            <Input type="date" value={deadline} onChange={e => setDeadline(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Assign To</Label>
            <Select value={assignedUserId} onValueChange={v => setAssignedUserId(v)}>
              <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Unassigned</SelectItem>
                {(analysts ?? []).map(a => <SelectItem key={a.id} value={String(a.id)}>{a.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!name.trim() || mutation.isPending}
            onClick={() => mutation.mutate({
              id: deliverable.id,
              name: name.trim(),
              status,
              priority,
              deadline: deadline || null,
              assignedUserId: assignedUserId && assignedUserId !== "__none__" ? Number(assignedUserId) : null,
              notes: notes || undefined,
            })}
            className="bg-green-600 hover:bg-green-700 text-white"
          >
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            <CheckCircle className="h-4 w-4 mr-1" />
            Approve with Edits
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function Approvals() {
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.approvals.listPending.useQuery();

  const [rejectTarget, setRejectTarget] = useState<{ type: "project" | "deliverable" | "closure"; id: number; name: string } | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [editProject, setEditProject] = useState<any | null>(null);
  const [editDeliverable, setEditDeliverable] = useState<any | null>(null);

  const approveProject = trpc.approvals.approveProject.useMutation({
    onSuccess: () => { utils.approvals.listPending.invalidate(); toast.success("Project approved"); },
    onError: (e) => toast.error(e.message),
  });
  const rejectProject = trpc.approvals.rejectProject.useMutation({
    onSuccess: () => { utils.approvals.listPending.invalidate(); setRejectTarget(null); setRejectionReason(""); toast.success("Project rejected"); },
    onError: (e) => toast.error(e.message),
  });
  const approveDeliverable = trpc.approvals.approveDeliverable.useMutation({
    onSuccess: () => { utils.approvals.listPending.invalidate(); toast.success("Task approved"); },
    onError: (e) => toast.error(e.message),
  });
  const rejectDeliverable = trpc.approvals.rejectDeliverable.useMutation({
    onSuccess: () => { utils.approvals.listPending.invalidate(); setRejectTarget(null); setRejectionReason(""); toast.success("Task rejected"); },
    onError: (e) => toast.error(e.message),
  });

  const { data: closures, isLoading: closuresLoading } = trpc.approvals.pendingClosures.useQuery();
  const approveClosure = trpc.approvals.approveClosure.useMutation({
    onSuccess: () => { utils.approvals.pendingClosures.invalidate(); toast.success("Project closure approved"); },
    onError: (e) => toast.error(e.message),
  });
  const rejectClosure = trpc.approvals.rejectClosure.useMutation({
    onSuccess: () => { utils.approvals.pendingClosures.invalidate(); setRejectTarget(null); setRejectionReason(""); toast.success("Closure request rejected"); },
    onError: (e) => toast.error(e.message),
  });
  // Change Requests
  const { data: changeRequests } = trpc.approvals.listChangeRequests.useQuery();
  const approveChangeRequest = trpc.approvals.approveChangeRequest.useMutation({
    onSuccess: () => { utils.approvals.listChangeRequests.invalidate(); toast.success("Change request approved"); },
    onError: (e) => toast.error(e.message),
  });
  const rejectChangeRequest = trpc.approvals.rejectChangeRequest.useMutation({
    onSuccess: () => { utils.approvals.listChangeRequests.invalidate(); setRejectTarget(null); setRejectionReason(""); toast.success("Change request rejected"); },
    onError: (e) => toast.error(e.message),
  });
  const totalPending = (data?.projects.length ?? 0) + (data?.deliverables.length ?? 0) + (closures?.length ?? 0) + (changeRequests?.length ?? 0);

  function handleRejectConfirm() {
    if (!rejectTarget || !rejectionReason.trim()) return;
    if (rejectTarget.type === "project") {
      rejectProject.mutate({ id: rejectTarget.id, reason: rejectionReason.trim() });
    } else if (rejectTarget.type === "closure") {
      rejectClosure.mutate({ projectId: rejectTarget.id, reason: rejectionReason.trim() });
    } else if ((rejectTarget.type as string) === "changeRequest") {
      rejectChangeRequest.mutate({ id: rejectTarget.id, reason: rejectionReason.trim() });
    } else {
      rejectDeliverable.mutate({ id: rejectTarget.id, reason: rejectionReason.trim() });
    }
  }

  function handleEditSuccess() {
    utils.approvals.listPending.invalidate();
    setEditProject(null);
    setEditDeliverable(null);
  }

  return (
    <AppLayout requireAdmin>
      <div className="p-6 max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 rounded-lg bg-amber-100">
            <ClipboardCheck className="h-5 w-5 text-amber-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">Approvals</h1>
            <p className="text-sm text-muted-foreground">Review and approve analyst submissions</p>
          </div>
          {totalPending > 0 && (
            <Badge variant="destructive" className="ml-auto">{totalPending} pending</Badge>
          )}
        </div>

        {isLoading ? (
          <div className="text-center py-16 text-muted-foreground">Loading pending approvals…</div>
        ) : totalPending === 0 ? (
          <Card>
            <CardContent className="py-16 text-center">
              <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-3" />
              <p className="font-medium text-foreground">All caught up!</p>
              <p className="text-sm text-muted-foreground mt-1">No pending approvals at this time.</p>
            </CardContent>
          </Card>
        ) : (
          <Tabs defaultValue="deliverables">
            <TabsList className="mb-4">
              <TabsTrigger value="deliverables" className="gap-2">
                <ListTodo className="h-4 w-4" />
                Tasks
                {(data?.deliverables.length ?? 0) > 0 && <Badge variant="secondary" className="ml-1">{data!.deliverables.length}</Badge>}
              </TabsTrigger>
              <TabsTrigger value="projects" className="gap-2">
                <FolderOpen className="h-4 w-4" />
                Projects
                {(data?.projects.length ?? 0) > 0 && <Badge variant="secondary" className="ml-1">{data!.projects.length}</Badge>}
              </TabsTrigger>
              <TabsTrigger value="closures" className="gap-2">
                <XCircle className="h-4 w-4" />
                Closures
                {(closures?.length ?? 0) > 0 && <Badge variant="secondary" className="ml-1">{closures!.length}</Badge>}
              </TabsTrigger>
              <TabsTrigger value="changeRequests" className="gap-2">
                <RefreshCw className="h-4 w-4" />
                Change Requests
                {(changeRequests?.length ?? 0) > 0 && <Badge variant="secondary" className="ml-1">{changeRequests!.length}</Badge>}
              </TabsTrigger>
            </TabsList>

            {/* Pending Deliverables */}
            <TabsContent value="deliverables">
              {data?.deliverables.length === 0 ? (
                <p className="text-center py-8 text-muted-foreground text-sm">No pending task submissions.</p>
              ) : (
                <div className="space-y-3">
                  {data!.deliverables.map((d) => (
                    <Card key={d.id} className="border-l-4 border-l-amber-400">
                      <CardContent className="py-4 px-5">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-foreground truncate">{d.name}</span>
                              <Badge variant="outline" className="text-xs shrink-0">{d.priority}</Badge>
                              <Badge variant="outline" className="text-xs shrink-0">{d.status}</Badge>
                            </div>
                            <p className="text-sm text-muted-foreground mt-0.5">
                              Project: <span className="font-medium text-foreground">{d.projectName}</span>
                            </p>
                            <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground flex-wrap">
                              <span>By: <span className="font-medium">{d.submitterName}</span></span>
                              {d.deadline && <span>Deadline: {d.deadline}</span>}
                              <span>{new Date(d.createdAt).toLocaleDateString()}</span>
                            </div>
                            {d.notes && <p className="text-xs text-muted-foreground mt-1.5 italic">"{d.notes}"</p>}
                          </div>
                          <div className="flex flex-col gap-2 shrink-0">
                            <div className="flex gap-2">
                              <Button size="sm" variant="outline" className="gap-1.5 border-green-200 text-green-700 hover:bg-green-50"
                                onClick={() => approveDeliverable.mutate({ id: d.id })} disabled={approveDeliverable.isPending}>
                                <CheckCircle className="h-4 w-4" />Approve
                              </Button>
                              <Button size="sm" variant="outline" className="gap-1.5 border-red-200 text-red-700 hover:bg-red-50"
                                onClick={() => setRejectTarget({ type: "deliverable", id: d.id, name: d.name })}>
                                <XCircle className="h-4 w-4" />Reject
                              </Button>
                            </div>
                            <Button size="sm" variant="outline" className="gap-1.5 border-amber-200 text-amber-700 hover:bg-amber-50 w-full"
                              onClick={() => setEditDeliverable(d)}>
                              <Pencil className="h-3.5 w-3.5" />Edit &amp; Approve
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>

            {/* Pending Projects */}
            <TabsContent value="projects">
              {data?.projects.length === 0 ? (
                <p className="text-center py-8 text-muted-foreground text-sm">No pending project submissions.</p>
              ) : (
                <div className="space-y-3">
                  {data!.projects.map((p) => (
                    <Card key={p.id} className="border-l-4 border-l-blue-400">
                      <CardContent className="py-4 px-5">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-foreground truncate">{p.name}</span>
                              <Badge variant="outline" className="text-xs shrink-0">{p.portfolio}</Badge>
                              <Badge variant="outline" className="text-xs shrink-0">{p.priority}</Badge>
                              <Badge variant="outline" className="text-xs shrink-0">{p.status}</Badge>
                            </div>
                            <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground flex-wrap">
                              <span>By: <span className="font-medium">{p.submitterName}</span></span>
                              {p.typeField && <span>Type: {p.typeField}</span>}
                              {p.fromField && <span>From: {p.fromField}</span>}
                              {p.toField && <span>To: {p.toField}</span>}
                              {p.startDate && <span>Start: {p.startDate}</span>}
                              {p.endDate && <span>End: {p.endDate}</span>}
                              <span>{new Date(p.createdAt).toLocaleDateString()}</span>
                            </div>
                            {p.description && <p className="text-xs text-muted-foreground mt-1.5 italic">"{p.description}"</p>}
                          </div>
                          <div className="flex flex-col gap-2 shrink-0">
                            <div className="flex gap-2">
                              <Button size="sm" variant="outline" className="gap-1.5 border-green-200 text-green-700 hover:bg-green-50"
                                onClick={() => approveProject.mutate({ id: p.id })} disabled={approveProject.isPending}>
                                <CheckCircle className="h-4 w-4" />Approve
                              </Button>
                              <Button size="sm" variant="outline" className="gap-1.5 border-red-200 text-red-700 hover:bg-red-50"
                                onClick={() => setRejectTarget({ type: "project", id: p.id, name: p.name })}>
                                <XCircle className="h-4 w-4" />Reject
                              </Button>
                            </div>
                            <Button size="sm" variant="outline" className="gap-1.5 border-amber-200 text-amber-700 hover:bg-amber-50 w-full"
                              onClick={() => setEditProject(p)}>
                              <Pencil className="h-3.5 w-3.5" />Edit &amp; Approve
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>
            {/* Pending Closure Requests */}
            <TabsContent value="closures">
              {!closures || closures.length === 0 ? (
                <p className="text-center py-8 text-muted-foreground text-sm">No pending closure requests.</p>
              ) : (
                <div className="space-y-3">
                  {closures.map((c) => (
                    <Card key={c.id} className="border-l-4 border-l-orange-400">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm">{c.name}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Portfolio: {c.portfolio} · Requested by: {c.requesterName ?? "Unknown"}
                            </p>
                            {c.closureReason && (
                              <p className="text-xs text-muted-foreground mt-1 italic">Reason: {c.closureReason}</p>
                            )}
                          </div>
                          <div className="flex gap-2 shrink-0">
                            <Button size="sm" variant="outline" className="text-red-600 border-red-200 hover:bg-red-50"
                              onClick={() => setRejectTarget({ type: "closure", id: c.id, name: c.name })}>
                              <XCircle className="h-3.5 w-3.5 mr-1" />Reject
                            </Button>
                            <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white"
                              disabled={approveClosure.isPending}
                              onClick={() => approveClosure.mutate({ projectId: c.id })}>
                              <CheckCircle className="h-3.5 w-3.5 mr-1" />Approve Closure
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
             </TabsContent>

            {/* Change Requests Tab */}
            <TabsContent value="changeRequests">
              {!changeRequests || changeRequests.length === 0 ? (
                <p className="text-center py-8 text-muted-foreground text-sm">No pending change requests.</p>
              ) : (
                <div className="space-y-3">
                  {changeRequests.map((cr: any) => (
                    <Card key={cr.id} className="border-l-4 border-l-blue-400">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Badge variant="outline" className={cr.requestType === "deletion" ? "text-red-600 border-red-200" : "text-blue-600 border-blue-200"}>
                                {cr.requestType === "status_change" ? "Status Change" : "Deletion"}
                              </Badge>
                              <Badge variant="outline">
                                {cr.targetType === "project" ? "Project" : "Task"}
                              </Badge>
                            </div>
                            <p className="font-medium text-sm mt-1">{cr.targetName}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Requested by: {cr.requesterName}
                              {cr.requestType === "status_change" && cr.proposedStatus && (
                                <> · Proposed: <span className="font-medium">{cr.proposedStatus}</span></>
                              )}
                            </p>
                            {cr.reason && (
                              <p className="text-xs text-muted-foreground mt-1 italic">Reason: {cr.reason}</p>
                            )}
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {new Date(cr.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                          <div className="flex gap-2 shrink-0">
                            <Button size="sm" variant="outline" className="text-red-600 border-red-200 hover:bg-red-50"
                              onClick={() => setRejectTarget({ type: "changeRequest" as any, id: cr.id, name: cr.targetName })}>
                              <XCircle className="h-3.5 w-3.5 mr-1" />Reject
                            </Button>
                            <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white"
                              disabled={approveChangeRequest.isPending}
                              onClick={() => approveChangeRequest.mutate({ id: cr.id })}>
                              <CheckCircle className="h-3.5 w-3.5 mr-1" />Approve
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        )}
      </div>
      {/* Rejection Dialog */}
      <Dialog open={!!rejectTarget} onOpenChange={(open) => { if (!open) { setRejectTarget(null); setRejectionReason(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-red-500" />
              Reject "{rejectTarget?.name}"
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Provide a reason so the analyst knows what to change. They will be notified.</p>
            <Textarea placeholder="e.g. Please clarify the scope and add a deadline before resubmitting."
              value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} rows={3} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setRejectTarget(null); setRejectionReason(""); }}>Cancel</Button>
            <Button variant="destructive"
              disabled={!rejectionReason.trim() || rejectProject.isPending || rejectDeliverable.isPending}
              onClick={handleRejectConfirm}>
              Reject &amp; Notify
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit-before-approve dialogs */}
      {editProject && (
        <EditProjectDialog project={editProject} onClose={() => setEditProject(null)} onSuccess={handleEditSuccess} />
      )}
      {editDeliverable && (
        <EditDeliverableDialog deliverable={editDeliverable} onClose={() => setEditDeliverable(null)} onSuccess={handleEditSuccess} />
      )}
    </AppLayout>
  );
}
