import { useState, useEffect } from "react";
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
import { ClipboardCheck, Plus, FolderOpen, ListTodo, CheckCircle, XCircle, Clock, AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";

// ─── Constants ────────────────────────────────────────────────────────────────

const PORTFOLIOS = ["Marampa", "Soremi", "Investment/STF", "Gerald Other"] as const;
const PRIORITIES = ["Critical", "High", "Medium", "Low"] as const;
const STATUSES_PROJECT = ["Active", "Hold", "Closed"] as const;
const STATUSES_DELIVERABLE = ["Not Started", "In Progress", "Completed", "Blocked"] as const;
const FROM_OPTIONS = ["Board", "CEO", "Trading Desk", "CFO", "External Party", "Internal", "Other"];
const TO_OPTIONS   = ["Board", "Auditor", "Lender", "Counterparty", "Internal", "Regulator", "Other"];
const TYPE_OPTIONS = ["Deal", "Capex", "Opex", "Ops", "Financials", "Corporate Governance", "Government Relations", "Public Relations", "Strategy"];

function splitOtherValue(value: string | undefined | null, options: string[]): { selected: string; custom: string } {
  if (!value) return { selected: "__none__", custom: "" };
  if (options.includes(value)) return { selected: value, custom: "" };
  return { selected: "Other", custom: value };
}

// ─── Status Badge ─────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  if (status === "approved") return <Badge className="bg-green-100 text-green-700 border-green-200 gap-1"><CheckCircle className="h-3 w-3" />Approved</Badge>;
  if (status === "rejected") return <Badge className="bg-red-100 text-red-700 border-red-200 gap-1"><XCircle className="h-3 w-3" />Rejected</Badge>;
  return <Badge className="bg-amber-100 text-amber-700 border-amber-200 gap-1"><Clock className="h-3 w-3" />Pending</Badge>;
}

// ─── Project Submission Form ──────────────────────────────────────────────────

function ProjectSubmitDialog({ open, onClose, onSuccess }: { open: boolean; onClose: () => void; onSuccess: () => void }) {
  const [name, setName] = useState("");
  const [portfolio, setPortfolio] = useState<typeof PORTFOLIOS[number]>("Investment/STF");
  const [status, setStatus] = useState<typeof STATUSES_PROJECT[number]>("Active");
  const [priority, setPriority] = useState<typeof PRIORITIES[number]>("Medium");
  const [category, setCategory] = useState("");
  const [commodity, setCommodity] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [description, setDescription] = useState("");
  const [strategicConsideration, setStrategicConsideration] = useState("");
  const [leadUserId, setLeadUserId] = useState("__none__");
  const [selectedAnalysts, setSelectedAnalysts] = useState<number[]>([]);
  const [fromSelected, setFromSelected] = useState("__none__");
  const [fromCustom, setFromCustom] = useState("");
  const [toSelected, setToSelected] = useState("__none__");
  const [toCustom, setToCustom] = useState("");
  const [typeSelected, setTypeSelected] = useState("__none__");

  const { data: allUsersRaw } = trpc.manager.teamMembers.useQuery();
  // MySubmissions is analyst-only — never show managers in lead/assignee dropdowns
  const allUsers = (allUsersRaw ?? []).filter((u: any) => u.role === "user");
  const analysts = allUsers;

  const mutation = trpc.approvals.submitProject.useMutation({
    onSuccess: (res) => {
      onSuccess();
      onClose();
      resetForm();
      toast.success(res.approvalStatus === "approved" ? "Project created." : "Project submitted for approval.");
    },
    onError: (e) => toast.error(e.message),
  });

  function resetForm() {
    setName(""); setPortfolio("Investment/STF"); setStatus("Active"); setPriority("Medium");
    setCategory(""); setCommodity(""); setStartDate(""); setEndDate(""); setDescription("");
    setStrategicConsideration(""); setLeadUserId("__none__"); setSelectedAnalysts([]);
    setFromSelected("__none__"); setFromCustom(""); setToSelected("__none__"); setToCustom(""); setTypeSelected("__none__");
  }

  function toggleAnalyst(id: number) {
    setSelectedAnalysts(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }

  function handleSubmit() {
    if (!name.trim()) { toast.error("Project name is required"); return; }
    if (!endDate) { toast.error("End date / deadline is required"); return; }
    const resolvedFrom = fromSelected === "__none__" ? null : fromSelected === "Other" ? (fromCustom.trim() || null) : fromSelected;
    const resolvedTo = toSelected === "__none__" ? null : toSelected === "Other" ? (toCustom.trim() || null) : toSelected;
    const resolvedType = typeSelected === "__none__" ? null : typeSelected;
    const resolvedLeadUserId = leadUserId && leadUserId !== "__none__" ? Number(leadUserId) : null;
    const leadUser = (allUsers ?? []).find(u => u.id === resolvedLeadUserId);

    mutation.mutate({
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
    <Dialog open={open} onOpenChange={v => { if (!v) { onClose(); resetForm(); } }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Submit New Project for Approval</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Project Name *</Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Cornish - Tin UK" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Portfolio *</Label>
              <Select value={portfolio} onValueChange={v => setPortfolio(v as typeof PORTFOLIOS[number])}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PORTFOLIOS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={v => setStatus(v as typeof STATUSES_PROJECT[number])}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUSES_PROJECT.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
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

          {/* From / To */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>From (originator)</Label>
              <Select value={fromSelected} onValueChange={v => { setFromSelected(v); if (v !== "Other") setFromCustom(""); }}>
                <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Not set —</SelectItem>
                  {FROM_OPTIONS.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                </SelectContent>
              </Select>
              {fromSelected === "Other" && <Input value={fromCustom} onChange={e => setFromCustom(e.target.value)} placeholder="Specify originator..." className="mt-1" />}
            </div>
            <div className="space-y-1.5">
              <Label>To (audience)</Label>
              <Select value={toSelected} onValueChange={v => { setToSelected(v); if (v !== "Other") setToCustom(""); }}>
                <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Not set —</SelectItem>
                  {TO_OPTIONS.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                </SelectContent>
              </Select>
              {toSelected === "Other" && <Input value={toCustom} onChange={e => setToCustom(e.target.value)} placeholder="Specify audience..." className="mt-1" />}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Type (nature of work)</Label>
            <Select value={typeSelected} onValueChange={setTypeSelected}>
              <SelectTrigger><SelectValue placeholder="Select type..." /></SelectTrigger>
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
              <Label>End Date / Deadline *</Label>
              <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} required />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Lead (user account)</Label>
            <Select value={leadUserId} onValueChange={v => setLeadUserId(v || "__none__")}>
              <SelectTrigger><SelectValue placeholder="Select lead..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">— No lead assigned —</SelectItem>
                {(allUsers ?? []).map(u => <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {analysts && analysts.length > 0 && (
            <div className="space-y-1.5">
              <Label>Also Involved (team members)</Label>
              <div className="flex flex-wrap gap-2">
                {analysts.map(a => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => toggleAnalyst(a.id)}
                    className={`px-3 py-1 rounded-full text-xs border transition-colors ${
                      selectedAnalysts.includes(a.id)
                        ? "bg-[#1F3864] text-white border-[#1F3864]"
                        : "bg-background text-muted-foreground border-border hover:border-[#1F3864]/50"
                    }`}
                  >
                    {a.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Description / Scope</Label>
            <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Briefly describe the project scope and objectives…" rows={2} />
          </div>

          <div className="space-y-1.5">
            <Label>Strategic Consideration</Label>
            <Input value={strategicConsideration} onChange={e => setStrategicConsideration(e.target.value)} placeholder="Optional strategic context…" />
          </div>
        </div>
        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={() => { onClose(); resetForm(); }}>Cancel</Button>
          <Button disabled={!name.trim() || !endDate || mutation.isPending} onClick={handleSubmit}>
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            Submit for Approval
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Deliverable Submission Form ──────────────────────────────────────────────

function DeliverableSubmitDialog({ open, onClose, onSuccess }: { open: boolean; onClose: () => void; onSuccess: () => void }) {
  const [projectId, setProjectId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [status, setStatus] = useState<typeof STATUSES_DELIVERABLE[number]>("In Progress");
  const [priority, setPriority] = useState<typeof PRIORITIES[number]>("Medium");
  const [deadline, setDeadline] = useState("");
  const [notes, setNotes] = useState("");
  const [assignedUserId, setAssignedUserId] = useState("__none__");

  const { data: projectsData } = trpc.projects.list.useQuery();
  const { data: allAnalystsRaw } = trpc.manager.teamMembers.useQuery();
  // Analyst-only page: filter out managers from assignee dropdown
  const analysts = (allAnalystsRaw ?? []).filter((u: any) => u.role === "user");

  const allProjects = projectsData ?? [];

  const mutation = trpc.approvals.submitDeliverable.useMutation({
    onSuccess: (res) => {
      onSuccess();
      onClose();
      resetForm();
      toast.success(res.approvalStatus === "approved" ? "Task created." : "Task submitted for approval.");
    },
    onError: (e) => toast.error(e.message),
  });

  function resetForm() {
    setProjectId(null); setName(""); setStatus("In Progress"); setPriority("Medium");
    setDeadline(""); setNotes(""); setAssignedUserId("__none__");
  }

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) { onClose(); resetForm(); } }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Submit New Task for Approval</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Project *</Label>
            <Select value={projectId?.toString() ?? ""} onValueChange={v => setProjectId(Number(v))}>
              <SelectTrigger><SelectValue placeholder="Select a project…" /></SelectTrigger>
              <SelectContent>
                {(allProjects as any[]).map((p: any) => <SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Task Name *</Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Draft financial model" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={v => setStatus(v as typeof STATUSES_DELIVERABLE[number])}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUSES_DELIVERABLE.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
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
            <Label>Deadline *</Label>
            <Input type="date" value={deadline} onChange={e => setDeadline(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label>Assign To</Label>
            <Select value={assignedUserId} onValueChange={v => setAssignedUserId(v)}>
              <SelectTrigger><SelectValue placeholder="Unassigned (defaults to me)" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Unassigned (defaults to me)</SelectItem>
                {(analysts ?? []).map(a => <SelectItem key={a.id} value={String(a.id)}>{a.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="Any context or requirements…" rows={2} />
          </div>
        </div>
        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={() => { onClose(); resetForm(); }}>Cancel</Button>
          <Button
            disabled={!name.trim() || !projectId || !deadline || mutation.isPending}
            onClick={() => {
              if (!deadline) { toast.error("Deadline is required"); return; }
              mutation.mutate({
                projectId: projectId!,
                name: name.trim(),
                status,
                deadline: deadline || null,
                assignedUserId: assignedUserId && assignedUserId !== "__none__" ? Number(assignedUserId) : null,
                notes: notes || undefined,
                priority,
              });
            }}
          >
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            Submit for Approval
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function MySubmissions() {
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.approvals.mySubmissions.useQuery();
  const { data: myChangeRequests } = trpc.approvals.myChangeRequests.useQuery();
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [showDeliverableForm, setShowDeliverableForm] = useState(false);

  const withdrawChangeRequest = trpc.approvals.withdrawChangeRequest.useMutation({
    onSuccess: () => { utils.approvals.myChangeRequests.invalidate(); toast.success("Request withdrawn"); },
    onError: (e) => toast.error(e.message),
  });

  function handleSuccess() {
    utils.approvals.mySubmissions.invalidate();
  }

  return (
    <AppLayout>
      <div className="p-6 max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-blue-100">
              <ClipboardCheck className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">My Submissions</h1>
              <p className="text-sm text-muted-foreground">Submit new projects or tasks for manager approval</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setShowDeliverableForm(true)}>
              <Plus className="h-4 w-4" />
              New Task
            </Button>
            <Button size="sm" className="gap-1.5" style={{ backgroundColor: "#1F3864" }} onClick={() => setShowProjectForm(true)}>
              <Plus className="h-4 w-4" />
              New Project
            </Button>
          </div>
        </div>

        {/* Submissions list */}
        {isLoading ? (
          <div className="text-center py-16 text-muted-foreground">Loading submissions…</div>
        ) : (
          <Tabs defaultValue="tasks">
            <TabsList className="mb-4">
              <TabsTrigger value="tasks" className="gap-2">
                <ListTodo className="h-4 w-4" />
                Tasks ({data?.deliverables.length ?? 0})
              </TabsTrigger>
              <TabsTrigger value="projects" className="gap-2">
                <FolderOpen className="h-4 w-4" />
                Projects ({data?.projects.length ?? 0})
              </TabsTrigger>
              <TabsTrigger value="changeRequests" className="gap-2">
                <RefreshCw className="h-4 w-4" />
                Change Requests ({myChangeRequests?.length ?? 0})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="tasks">
              {(data?.deliverables.length ?? 0) === 0 ? (
                <Card>
                  <CardContent className="py-12 text-center">
                    <ListTodo className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                    <p className="font-medium text-foreground">No task submissions yet</p>
                    <p className="text-sm text-muted-foreground mt-1">Click "New Task" to submit a task for approval.</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3">
                  {data!.deliverables.map((d) => (
                    <Card key={d.id} className={`border-l-4 ${d.approvalStatus === "approved" ? "border-l-green-400" : d.approvalStatus === "rejected" ? "border-l-red-400" : "border-l-amber-400"}`}>
                      <CardContent className="py-4 px-5">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-foreground">{d.name}</span>
                              <Badge variant="outline" className="text-xs">{d.priority}</Badge>
                              <Badge variant="outline" className="text-xs">{d.status}</Badge>
                            </div>
                            <p className="text-sm text-muted-foreground mt-0.5">
                              Project: <span className="font-medium text-foreground">{d.projectName}</span>
                            </p>
                            {d.deadline && <p className="text-xs text-muted-foreground mt-0.5">Deadline: {d.deadline}</p>}
                            {d.notes && <p className="text-xs text-muted-foreground mt-0.5 italic">"{d.notes}"</p>}
                            {d.approvalStatus === "rejected" && d.rejectionReason && (
                              <div className="mt-2 p-2 rounded bg-red-50 border border-red-200 flex items-start gap-2">
                                <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                                <p className="text-xs text-red-700"><span className="font-medium">Rejection reason:</span> {d.rejectionReason}</p>
                              </div>
                            )}
                          </div>
                          <StatusBadge status={d.approvalStatus ?? "pending"} />
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="projects">
              {(data?.projects.length ?? 0) === 0 ? (
                <Card>
                  <CardContent className="py-12 text-center">
                    <FolderOpen className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                    <p className="font-medium text-foreground">No project submissions yet</p>
                    <p className="text-sm text-muted-foreground mt-1">Click "New Project" to submit a project for approval.</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3">
                  {data!.projects.map((p) => (
                    <Card key={p.id} className={`border-l-4 ${p.approvalStatus === "approved" ? "border-l-green-400" : p.approvalStatus === "rejected" ? "border-l-red-400" : "border-l-amber-400"}`}>
                      <CardContent className="py-4 px-5">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-foreground">{p.name}</span>
                              <Badge variant="outline" className="text-xs">{p.portfolio}</Badge>
                              <Badge variant="outline" className="text-xs">{p.priority}</Badge>
                              <Badge variant="outline" className="text-xs">{p.status}</Badge>
                            </div>
                            <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground flex-wrap">
                              {p.typeField && <span>Type: {p.typeField}</span>}
                              {p.fromField && <span>From: {p.fromField}</span>}
                              {p.toField && <span>To: {p.toField}</span>}
                              {p.startDate && <span>Start: {p.startDate}</span>}
                              {p.endDate && <span>End: {p.endDate}</span>}
                            </div>
                            {p.description && <p className="text-xs text-muted-foreground mt-1 italic">"{p.description}"</p>}
                            {p.approvalStatus === "rejected" && p.rejectionReason && (
                              <div className="mt-2 p-2 rounded bg-red-50 border border-red-200 flex items-start gap-2">
                                <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                                <p className="text-xs text-red-700"><span className="font-medium">Rejection reason:</span> {p.rejectionReason}</p>
                              </div>
                            )}
                          </div>
                          <StatusBadge status={p.approvalStatus ?? "pending"} />
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>
            {/* Change Requests Tab */}
            <TabsContent value="changeRequests">
              {!myChangeRequests || myChangeRequests.length === 0 ? (
                <Card>
                  <CardContent className="py-12 text-center">
                    <RefreshCw className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                    <p className="font-medium text-foreground">No change requests yet</p>
                    <p className="text-sm text-muted-foreground mt-1">Use "Request Status Change" or "Request Deletion" from a project or task page.</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3">
                  {myChangeRequests.map((cr: any) => (
                    <Card key={cr.id} className={`border-l-4 ${
                      cr.status === "pending" ? "border-l-amber-400" :
                      cr.status === "approved" ? "border-l-green-400" :
                      cr.status === "rejected" ? "border-l-red-400" :
                      "border-l-gray-300"
                    }`}>
                      <CardContent className="py-4 px-5">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Badge variant="outline" className={cr.requestType === "deletion" ? "text-red-600 border-red-200" : "text-blue-600 border-blue-200"}>
                                {cr.requestType === "status_change" ? "Status Change" : "Deletion"}
                              </Badge>
                              <Badge variant="outline">{cr.targetType === "project" ? "Project" : "Task"}</Badge>
                              {cr.status === "pending" && <Badge className="bg-amber-100 text-amber-800 border-amber-200"><Clock className="h-3 w-3 mr-1" />Pending</Badge>}
                              {cr.status === "approved" && <Badge className="bg-green-100 text-green-800 border-green-200"><CheckCircle className="h-3 w-3 mr-1" />Approved</Badge>}
                              {cr.status === "rejected" && <Badge className="bg-red-100 text-red-800 border-red-200"><XCircle className="h-3 w-3 mr-1" />Rejected</Badge>}
                              {cr.status === "withdrawn" && <Badge className="bg-gray-100 text-gray-600 border-gray-200">Withdrawn</Badge>}
                            </div>
                            <p className="font-semibold text-foreground mt-1">{cr.targetName}</p>
                            {cr.requestType === "status_change" && cr.proposedStatus && (
                              <p className="text-xs text-muted-foreground mt-0.5">Proposed status: <span className="font-medium">{cr.proposedStatus}</span></p>
                            )}
                            {cr.reason && <p className="text-xs text-muted-foreground mt-0.5 italic">"{cr.reason}"</p>}
                            {cr.rejectionReason && (
                              <div className="mt-2 p-2 rounded bg-red-50 border border-red-200 flex items-start gap-2">
                                <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                                <p className="text-xs text-red-700"><span className="font-medium">Rejection reason:</span> {cr.rejectionReason}</p>
                              </div>
                            )}
                            <p className="text-xs text-muted-foreground mt-1">{new Date(cr.createdAt).toLocaleDateString()}</p>
                          </div>
                          {cr.status === "pending" && (
                            <Button size="sm" variant="outline" className="text-gray-600 shrink-0"
                              disabled={withdrawChangeRequest.isPending}
                              onClick={() => { if (window.confirm("Withdraw this request?")) withdrawChangeRequest.mutate({ id: cr.id }); }}>
                              Withdraw
                            </Button>
                          )}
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

      <ProjectSubmitDialog open={showProjectForm} onClose={() => setShowProjectForm(false)} onSuccess={handleSuccess} />
      <DeliverableSubmitDialog open={showDeliverableForm} onClose={() => setShowDeliverableForm(false)} onSuccess={handleSuccess} />
    </AppLayout>
  );
}
