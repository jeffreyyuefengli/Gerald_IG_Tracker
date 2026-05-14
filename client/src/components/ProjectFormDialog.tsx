import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  project?: any; // for edit mode
}

// ─── Dropdown options ──────────────────────────────────────────────────────────

const FROM_OPTIONS = ["Board", "CEO", "Trading Desk", "CFO", "External Party", "Internal", "Other"];
const TO_OPTIONS   = ["Board", "Auditor", "Lender", "Counterparty", "Internal", "Regulator", "Other"];
const TYPE_OPTIONS = ["Deal", "Capex", "Opex", "Ops", "Financials", "Corporate Governance", "Government Relations", "Public Relations", "Strategy"];

/** If a stored value is one of the known options, return it; otherwise treat as "Other" with custom text */
function splitOtherValue(value: string | undefined | null, options: string[]): { selected: string; custom: string } {
  if (!value) return { selected: "__none__", custom: "" };
  if (options.includes(value)) return { selected: value, custom: "" };
  return { selected: "Other", custom: value };
}

function buildInitialForm(project?: any) {
  return {
    name: project?.name ?? "",
    portfolio: project?.portfolio ?? "Investment/STF",
    commodity: project?.commodity ?? "",
    status: project?.status ?? "Active",
    priority: project?.priority ?? "Medium",
    startDate: project?.startDate ?? "",
    endDate: project?.endDate ?? "",
    lead: project?.lead ?? "",
    description: project?.description ?? "",
  };
}

export default function ProjectFormDialog({ open, onClose, onSuccess, project }: Props) {
  const isEdit = !!project;
  const utils = trpc.useUtils();

  const [form, setForm] = useState(buildInitialForm(project));

  // leadUserId stored as string for the Select component; "__none__" = no lead
  const [leadUserId, setLeadUserId] = useState<string>(
    project?.leadUserId ? String(project.leadUserId) : "__none__"
  );

  // The detail endpoint returns assignees with a `userId` field; the list endpoint
  // returns them as plain user objects with `id`. Support both shapes.
  const [selectedAnalysts, setSelectedAnalysts] = useState<number[]>(
    project?.assignees?.map((a: any) => a.userId ?? a.id).filter(Boolean) ?? []
  );

  // From field state (dropdown + optional free text)
  const initFrom = splitOtherValue(project?.fromField, FROM_OPTIONS);
  const [fromSelected, setFromSelected] = useState(initFrom.selected);
  const [fromCustom, setFromCustom] = useState(initFrom.custom);

  // To field state
  const initTo = splitOtherValue(project?.toField, TO_OPTIONS);
  const [toSelected, setToSelected] = useState(initTo.selected);
  const [toCustom, setToCustom] = useState(initTo.custom);

  // Type field state
  const initType = splitOtherValue(project?.typeField, TYPE_OPTIONS);
  const [typeSelected, setTypeSelected] = useState(initType.selected);

  // Re-sync state whenever the dialog is opened with a different project
  useEffect(() => {
    if (open) {
      setForm(buildInitialForm(project));
      setLeadUserId(project?.leadUserId ? String(project.leadUserId) : "__none__");
      setSelectedAnalysts(
        project?.assignees?.map((a: any) => a.userId ?? a.id).filter(Boolean) ?? []
      );
      const f = splitOtherValue(project?.fromField, FROM_OPTIONS);
      setFromSelected(f.selected);
      setFromCustom(f.custom);
      const t = splitOtherValue(project?.toField, TO_OPTIONS);
      setToSelected(t.selected);
      setToCustom(t.custom);
      const ty = splitOtherValue(project?.typeField, TYPE_OPTIONS);
      setTypeSelected(ty.selected);
    }
  }, [open, project?.id]);

  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  // Fetch all users (accessible to all authenticated users)
  const { data: allUsers } = trpc.manager.teamMembers.useQuery();
  // Analysts should only see other analysts (role="user") in lead/assignee dropdowns — not managers
  const analysts = isAdmin ? (allUsers ?? []) : (allUsers ?? []).filter(u => u.role === "user");

  const createMutation = trpc.projects.create.useMutation({
    onSuccess: () => {
      toast.success("Project created");
      utils.projects.list.invalidate();
      onSuccess();
    },
    onError: (e) => toast.error(e.message),
  });

  const updateMutation = trpc.projects.update.useMutation({
    onSuccess: () => {
      toast.success("Project updated");
      utils.projects.list.invalidate();
      utils.projects.detail.invalidate();
      onSuccess();
    },
    onError: (e) => toast.error(e.message),
  });

  const isPending = createMutation.isPending || updateMutation.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error("Project name is required"); return; }
    if (!form.endDate) { toast.error("End date / deadline is required"); return; }

    // Resolve From / To / Type final values
    const resolvedFrom = fromSelected === "__none__" ? null
      : fromSelected === "Other" ? (fromCustom.trim() || null)
      : fromSelected;
    const resolvedTo = toSelected === "__none__" ? null
      : toSelected === "Other" ? (toCustom.trim() || null)
      : toSelected;
    const resolvedType = typeSelected === "__none__" ? null : typeSelected;

    // Convert the Select string value to a number or null
    const resolvedLeadUserId =
      leadUserId && leadUserId !== "__none__" ? Number(leadUserId) : null;

    // Derive the lead display name from the selected user
    const leadUser = (allUsers ?? []).find(u => u.id === resolvedLeadUserId);
    const leadName = leadUser?.name ?? form.lead ?? "";

    const payload = {
      ...form,
      lead: leadName,
      startDate: form.startDate || null,
      endDate: form.endDate || null,
      leadUserId: resolvedLeadUserId,
      assigneeIds: selectedAnalysts,
      fromField: resolvedFrom,
      toField: resolvedTo,
      typeField: resolvedType,
    };

    if (isEdit) {
      updateMutation.mutate({ id: project.id, ...payload });
    } else {
      createMutation.mutate(payload as any);
    }
  };

  const toggleAnalyst = (id: number) => {
    setSelectedAnalysts(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Project" : "New Project"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Project Name *</Label>
            <Input
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Cornish - Tin UK"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Portfolio *</Label>
              <Select value={form.portfolio} onValueChange={v => setForm(f => ({ ...f, portfolio: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Investment/STF">Investment/STF</SelectItem>
                  <SelectItem value="Gerald Other">Gerald Other</SelectItem>
                  <SelectItem value="Marampa">Marampa</SelectItem>
                  <SelectItem value="Soremi">Soremi</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="Hold">Hold</SelectItem>
                  {isAdmin && <SelectItem value="Closed">Closed</SelectItem>}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Priority</Label>
            <Select value={form.priority} onValueChange={v => setForm(f => ({ ...f, priority: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Critical">🔴 Critical</SelectItem>
                <SelectItem value="High">🟠 High</SelectItem>
                <SelectItem value="Medium">🔵 Medium</SelectItem>
                <SelectItem value="Low">⚪ Low</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* From / To / Type */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>From (originator)</Label>
              <Select value={fromSelected} onValueChange={v => { setFromSelected(v); if (v !== "Other") setFromCustom(""); }}>
                <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Not set —</SelectItem>
                  {FROM_OPTIONS.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                </SelectContent>
              </Select>
              {fromSelected === "Other" && (
                <Input
                  value={fromCustom}
                  onChange={e => setFromCustom(e.target.value)}
                  placeholder="Specify originator..."
                  className="mt-1"
                />
              )}
            </div>
            <div className="space-y-2">
              <Label>To (audience)</Label>
              <Select value={toSelected} onValueChange={v => { setToSelected(v); if (v !== "Other") setToCustom(""); }}>
                <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Not set —</SelectItem>
                  {TO_OPTIONS.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                </SelectContent>
              </Select>
              {toSelected === "Other" && (
                <Input
                  value={toCustom}
                  onChange={e => setToCustom(e.target.value)}
                  placeholder="Specify audience..."
                  className="mt-1"
                />
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Type (nature of work)</Label>
            <Select value={typeSelected} onValueChange={setTypeSelected}>
              <SelectTrigger><SelectValue placeholder="Select type..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">— Not set —</SelectItem>
                {TYPE_OPTIONS.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {form.portfolio === "Investment/STF" && (
            <div className="space-y-2">
              <Label>Commodity / Location</Label>
              <Input
                value={form.commodity}
                onChange={e => setForm(f => ({ ...f, commodity: e.target.value }))}
                placeholder="e.g. Tin Conc - UK"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Start Date</Label>
              <Input
                type="date"
                value={form.startDate}
                onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>End Date / Deadline *</Label>
              <Input
                type="date"
                value={form.endDate}
                onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Lead (user account)</Label>
            <Select
              value={leadUserId}
              onValueChange={val => {
                setLeadUserId(val || "__none__");
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select lead..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">— No lead assigned —</SelectItem>
                {analysts.map(u => (
                  <SelectItem key={u.id} value={String(u.id)}>
                    {u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {leadUserId && leadUserId !== "__none__" && (
              <p className="text-xs text-muted-foreground">
                This person will automatically see this project in their view
              </p>
            )}
          </div>

          {analysts && analysts.length > 0 && (
            <div className="space-y-2">
              <Label>Also Involved (team members)</Label>
              <p className="text-xs text-muted-foreground -mt-1">
                These people can also see and work on this project
              </p>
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

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              style={{ backgroundColor: "#1F3864" }}
              className="text-white"
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {isEdit ? "Save Changes" : "Create Project"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
