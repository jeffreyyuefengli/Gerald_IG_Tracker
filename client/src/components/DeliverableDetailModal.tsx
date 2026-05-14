import { useRef, useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { Paperclip, Upload, Trash2, Download, FileText, Image, File, Loader2, Send, MessageSquare, CalendarDays, Sparkles, Link2, AlertTriangle, Plus, X, StickyNote, ListChecks, Wand2, CheckCircle2 } from "lucide-react";
import { ScheduleBlockModal } from "@/components/ScheduleBlockModal";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface DeliverableInfo {
  id: number;
  name: string;
  status: string;
  deadline?: string | null;
  startDate?: string | null;
  hoursSpent?: string | number | null;
  notes?: string | null;
  projectName?: string;
  assignedUserName?: string | null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  deliverable: DeliverableInfo | null;
  /** If true, the current user can upload/delete attachments */
  canUpload?: boolean;
  /** If true, the current user can edit status/hours/startDate/notes */
  canEdit?: boolean;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileIcon(mimeType: string) {
  if (mimeType.startsWith("image/")) return <Image className="w-4 h-4 text-blue-500" />;
  if (mimeType === "application/pdf") return <FileText className="w-4 h-4 text-red-500" />;
  if (mimeType.includes("word") || mimeType.includes("document")) return <FileText className="w-4 h-4 text-blue-700" />;
  return <File className="w-4 h-4 text-gray-500" />;
}

const STATUS_COLORS: Record<string, string> = {
  "Completed": "bg-green-100 text-green-800",
  "In Progress": "bg-blue-100 text-blue-800",
  "Blocked": "bg-red-100 text-red-800",
  "Not Started": "bg-gray-100 text-gray-700",
};

// ─── Attachment Preview Component ───────────────────────────────────────────

function ModalAttachmentPreview({ att, isImage, isPdf, isOffice }: { att: any; isImage: boolean; isPdf: boolean; isOffice: boolean }) {
  const { data: signedData, isLoading } = trpc.attachments.getSignedUrl.useQuery(
    { id: att.id },
    { enabled: isOffice, staleTime: 1000 * 60 * 4 }
  );

  if (isImage) {
    return (
      <div className="border rounded-lg bg-white overflow-auto relative" style={{ resize: "both", minHeight: 100, height: 320 }}>
        <img src={`/api/attachments/download/${att.id}`} alt={att.filename} className="max-w-full max-h-full mx-auto block" />
      </div>
    );
  }
  if (isPdf) {
    return (
      <div className="border rounded-lg bg-white overflow-auto relative" style={{ resize: "both", minHeight: 100, height: 320 }}>
        <iframe src={`/api/attachments/download/${att.id}`} className="w-full h-full border-0" title={att.filename} />
      </div>
    );
  }
  if (isOffice) {
    if (isLoading) return <div className="border rounded-lg p-4 text-sm text-muted-foreground">Loading preview…</div>;
    if (!signedData?.signedUrl) return <div className="border rounded-lg p-4 text-sm text-muted-foreground">Preview unavailable</div>;
    const officeViewerUrl = `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(signedData.signedUrl)}`;
    return (
      <div className="border rounded-lg bg-white overflow-auto relative" style={{ resize: "both", minHeight: 100, height: 400 }}>
        <iframe
          src={officeViewerUrl}
          className="w-full h-full border-0"
          title={att.filename}
          allow="fullscreen"
        />
      </div>
    );
  }
  return null;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function DeliverableDetailModal({ open, onClose, deliverable, canUpload = true, canEdit = false }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const { user } = useAuth();

  // Editable fields state
  const [editStatus, setEditStatus] = useState(deliverable?.status ?? "Not Started");
  const [editHours, setEditHours] = useState(String(deliverable?.hoursSpent ?? "0"));
  const [editStartDate, setEditStartDate] = useState(deliverable?.startDate ?? "");
  const [editNotes, setEditNotes] = useState(deliverable?.notes ?? "");
  const [dirty, setDirty] = useState(false);

  // Meeting hours from tagged meeting blocks
  const { data: meetingHoursData } = trpc.userPrefs.getMeetingHoursForDeliverable.useQuery(
    { deliverableId: deliverable?.id ?? 0 },
    { enabled: !!deliverable?.id }
  );
  const meetingHours = meetingHoursData?.meetingHours ?? 0;

  // Comment state
  const [commentText, setCommentText] = useState("");
  // Schedule modal state
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<any>(null);

  const utils = trpc.useUtils();

  // Reset editable fields when deliverable changes
  useEffect(() => {
    if (deliverable) {
      setEditStatus(deliverable.status);
      setEditHours(String(deliverable.hoursSpent ?? "0"));
      setEditStartDate(deliverable.startDate ?? "");
      setEditNotes(deliverable.notes ?? "");
      setDirty(false);
    }
  }, [deliverable?.id, deliverable?.status, deliverable?.hoursSpent, deliverable?.startDate, deliverable?.notes]);

  const { data: attachments = [], isLoading: loadingAttachments } = trpc.attachments.list.useQuery(
    { deliverableId: deliverable?.id ?? 0 },
    { enabled: open && !!deliverable?.id }
  );

  const { data: comments = [], isLoading: loadingComments } = trpc.comments.list.useQuery(
    { deliverableId: deliverable?.id ?? 0 },
    { enabled: open && !!deliverable?.id }
  );

  const deleteAttachment = trpc.attachments.delete.useMutation({
    onSuccess: () => {
      utils.attachments.list.invalidate({ deliverableId: deliverable?.id });
      utils.attachments.counts.invalidate();
      toast.success("Attachment deleted");
    },
    onError: (err) => toast.error(err.message),
  });

  const updateDeliverable = trpc.projects.updateDeliverable.useMutation({
    onSuccess: () => {
      utils.projects.myTasks.invalidate();
      utils.projects.detail.invalidate();
      setDirty(false);
      toast.success("Changes saved");
    },
    onError: (err) => toast.error(err.message),
  });

  const createComment = trpc.comments.create.useMutation({
    onSuccess: () => {
      utils.comments.list.invalidate({ deliverableId: deliverable?.id });
      setCommentText("");
      toast.success("Comment posted");
    },
    onError: (err) => toast.error(err.message),
  });

  function handleSave() {
    if (!deliverable) return;
    updateDeliverable.mutate({
      id: deliverable.id,
      status: editStatus as any,
      hoursSpent: parseFloat(editHours) || 0,
      startDate: editStartDate || null,
      notes: editNotes || undefined,
    });
  }

  function handlePostComment() {
    if (!deliverable || !commentText.trim()) return;
    createComment.mutate({
      deliverableId: deliverable.id,
      text: commentText.trim(),
    });
  }

  async function uploadFiles(files: FileList | File[]) {
    if (!deliverable) return;
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    setUploading(true);
    let successCount = 0;
    for (const file of fileArray) {
      try {
        const formData = new FormData();
        formData.append("deliverableId", String(deliverable.id));
        formData.append("file", file);

        const resp = await fetch("/api/attachments/upload", {
          method: "POST",
          body: formData,
          credentials: "include",
        });

        if (!resp.ok) {
          const err = await resp.json().catch(() => ({ error: "Upload failed" }));
          toast.error(`${file.name}: ${err.error ?? "Upload failed"}`);
        } else {
          successCount++;
        }
      } catch {
        toast.error(`${file.name}: Upload failed`);
      }
    }
    setUploading(false);

    if (successCount > 0) {
      utils.attachments.list.invalidate({ deliverableId: deliverable.id });
      utils.attachments.counts.invalidate();
      toast.success(`${successCount} file${successCount > 1 ? "s" : ""} uploaded`);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files) {
      uploadFiles(e.target.files);
      e.target.value = "";
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files) uploadFiles(e.dataTransfer.files);
  }

  if (!deliverable) return null;

  const statusClass = STATUS_COLORS[deliverable.status] ?? "bg-gray-100 text-gray-700";

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#1F3864] pr-8">
            <Paperclip className="w-5 h-5 shrink-0" />
            <span className="truncate">{deliverable.name}</span>
          </DialogTitle>
        </DialogHeader>

        {/* Deliverable metadata — editable for analysts */}
        <div className="bg-gray-50 rounded-lg p-4 mb-4 space-y-3">
          <div className="grid grid-cols-2 gap-3 text-sm">
            {/* Status */}
            <div>
              <span className="text-gray-500 font-medium text-xs uppercase">Status</span>
              {canEdit ? (
                <Select value={editStatus} onValueChange={(v) => { setEditStatus(v); setDirty(true); }}>
                  <SelectTrigger className="h-8 mt-1 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Not Started">Not Started</SelectItem>
                    <SelectItem value="In Progress">In Progress</SelectItem>
                    <SelectItem value="Completed">Completed</SelectItem>
                    <SelectItem value="Blocked">Blocked</SelectItem>
                  </SelectContent>
                </Select>
              ) : (
                <div className="mt-1">
                  <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${statusClass}`}>
                    {deliverable.status}
                  </span>
                </div>
              )}
            </div>

            {/* Deadline (read-only always) */}
            <div>
              <span className="text-gray-500 font-medium text-xs uppercase">Deadline</span>
              <div className="mt-1 font-medium">{deliverable.deadline ?? "—"}</div>
            </div>

            {/* Hours Spent */}
            <div>
              <span className="text-gray-500 font-medium text-xs uppercase">Hours Spent</span>
              {canEdit ? (
                <Input
                  type="number"
                  min="0"
                  step="0.5"
                  value={editHours}
                  onChange={(e) => { setEditHours(e.target.value); setDirty(true); }}
                  className="h-8 mt-1 text-sm"
                />
              ) : (
                <div className="mt-1 font-medium">{deliverable.hoursSpent ?? 0}h</div>
              )}
            </div>

            {/* Meeting hours */}
            {meetingHours > 0 && (
              <div>
                <span className="text-gray-500 font-medium text-xs uppercase">Meeting Hours</span>
                <div className="mt-1 font-medium text-purple-700">{meetingHours.toFixed(1)}h</div>
                <div className="text-[10px] text-muted-foreground">From tagged meetings</div>
              </div>
            )}

            {/* Start Date */}
            <div>
              <span className="text-gray-500 font-medium text-xs uppercase">Start Date</span>
              {canEdit ? (
                <Input
                  type="date"
                  value={editStartDate}
                  onChange={(e) => { setEditStartDate(e.target.value); setDirty(true); }}
                  className="h-8 mt-1 text-sm"
                />
              ) : (
                <div className="mt-1 font-medium">{deliverable.startDate ?? "—"}</div>
              )}
            </div>

            {deliverable.projectName && (
              <div>
                <span className="text-gray-500 font-medium text-xs uppercase">Project</span>
                <div className="mt-1 font-medium truncate">{deliverable.projectName}</div>
              </div>
            )}
            {deliverable.assignedUserName && (
              <div>
                <span className="text-gray-500 font-medium text-xs uppercase">Assigned To</span>
                <div className="mt-1 font-medium">{deliverable.assignedUserName}</div>
              </div>
            )}
          </div>

          {/* Notes */}
          <div>
            <span className="text-gray-500 font-medium text-xs uppercase">Notes</span>
            {canEdit ? (
              <Textarea
                value={editNotes}
                onChange={(e) => { setEditNotes(e.target.value); setDirty(true); }}
                placeholder="Add notes or explanation..."
                className="mt-1 text-sm min-h-[60px]"
              />
            ) : (
              <div className="mt-1 text-sm text-gray-700">{deliverable.notes || "—"}</div>
            )}
          </div>

          {/* AI Estimate (manager only) */}
          {!canEdit && user?.role === "admin" && (
            <AIEstimateSection deliverableId={deliverable.id} />
          )}

          {/* Save button */}
          {canEdit && dirty && (
            <div className="flex justify-end pt-1">
              <Button
                size="sm"
                onClick={handleSave}
                disabled={updateDeliverable.isPending}
                className="bg-[#1F3864] hover:bg-[#162b50]"
              >
                {updateDeliverable.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
                Save Changes
              </Button>
            </div>
          )}
        </div>

        {/* Dependencies */}
        <DependenciesSection deliverableId={deliverable.id} canEdit={canEdit} />

        {/* Scratchpad */}
        {canEdit && <ScratchpadSection deliverableId={deliverable.id} />}

        {/* AI Subtasks */}
        {canEdit && <AISubtasksSection deliverableId={deliverable.id} deliverableName={deliverable.name} />}

        {/* Schedule Time button */}
        {canEdit && deliverable.status !== "Completed" && (
          <div className="mb-4">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setScheduleOpen(true)}
              className="gap-2 w-full border-dashed"
            >
              <CalendarDays className="w-4 h-4" />
              Schedule Time for This Task
            </Button>
            <ScheduleBlockModal
              open={scheduleOpen}
              onClose={() => setScheduleOpen(false)}
              deliverables={deliverable ? [{ id: deliverable.id, name: deliverable.name, projectName: deliverable.projectName, status: deliverable.status }] : []}
              prefilledDeliverableId={deliverable?.id}
              prefilledDate={new Date().toISOString().slice(0, 10)}
              prefilledTime="09:00"
            />
          </div>
        )}

        {/* Attachments section */}
        <div className="mb-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-[#1F3864] flex items-center gap-2">
              <Paperclip className="w-4 h-4" />
              Attachments
              {attachments.length > 0 && (
                <Badge variant="secondary" className="text-xs">{attachments.length}</Badge>
              )}
            </h3>
            {canUpload && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="gap-2"
              >
                {uploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                Upload
              </Button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.doc,.docx,.xlsx,.xls,.pptx,.ppt,.csv,.txt,.jpg,.jpeg,.png,.gif,.webp,.tiff,.eml,.msg"
            className="hidden"
            onChange={handleFileChange}
          />

          {/* Drop zone */}
          {canUpload && (
            <div
              className={`border-2 border-dashed rounded-lg p-4 mb-4 text-center text-sm transition-colors cursor-pointer ${
                dragOver
                  ? "border-[#1F3864] bg-blue-50 text-[#1F3864]"
                  : "border-gray-200 text-gray-400 hover:border-gray-300"
              }`}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="w-5 h-5 mx-auto mb-1 opacity-60" />
              Drag & drop files here, or click to browse
              <div className="text-xs mt-1 opacity-60">PDF, Word, images, .eml, .msg — max 25 MB each</div>
            </div>
          )}

          {/* Attachment list */}
          {loadingAttachments ? (
            <div className="flex items-center justify-center py-4 text-gray-400">
              <Loader2 className="w-5 h-5 animate-spin mr-2" />
              Loading…
            </div>
          ) : attachments.length === 0 ? (
            <div className="text-center py-4 text-gray-400 text-sm">
              No attachments yet
            </div>
          ) : (
            <ul className="space-y-2">
              {attachments.map((att) => {
                const isImage = att.mimeType.startsWith("image/");
                const isPdf = att.mimeType === "application/pdf";
                const isOffice = att.mimeType.includes("spreadsheet") || att.mimeType.includes("excel") ||
                  att.mimeType.includes("presentation") || att.mimeType.includes("powerpoint") ||
                  att.mimeType.includes("word") || att.mimeType.includes("document") ||
                  att.filename.endsWith(".xlsx") || att.filename.endsWith(".xls") ||
                  att.filename.endsWith(".pptx") || att.filename.endsWith(".ppt") ||
                  att.filename.endsWith(".docx") || att.filename.endsWith(".doc");
                const isPreviewable = isImage || isPdf || isOffice;
                return (
                <li key={att.id} className="space-y-2">
                  <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border border-gray-100 hover:bg-gray-100 transition-colors">
                  <div className="shrink-0">
                    {isImage ? (
                      <img
                        src={`/api/attachments/download/${att.id}`}
                        alt={att.filename}
                        className="w-10 h-10 rounded object-cover border"
                      />
                    ) : isPdf ? (
                      <div className="w-10 h-10 rounded border bg-red-50 flex items-center justify-center">
                        <FileText className="w-5 h-5 text-red-500" />
                      </div>
                    ) : att.mimeType.includes("spreadsheet") || att.mimeType.includes("excel") || att.filename.endsWith(".xlsx") || att.filename.endsWith(".xls") || att.filename.endsWith(".csv") ? (
                      <div className="w-10 h-10 rounded border bg-green-50 flex items-center justify-center">
                        <FileText className="w-5 h-5 text-green-600" />
                      </div>
                    ) : att.mimeType.includes("presentation") || att.mimeType.includes("powerpoint") || att.filename.endsWith(".pptx") || att.filename.endsWith(".ppt") ? (
                      <div className="w-10 h-10 rounded border bg-orange-50 flex items-center justify-center">
                        <FileText className="w-5 h-5 text-orange-500" />
                      </div>
                    ) : att.mimeType.includes("word") || att.filename.endsWith(".docx") || att.filename.endsWith(".doc") ? (
                      <div className="w-10 h-10 rounded border bg-blue-50 flex items-center justify-center">
                        <FileText className="w-5 h-5 text-blue-500" />
                      </div>
                    ) : fileIcon(att.mimeType)}
                  </div>
                  <div className="flex-1 min-w-0 cursor-pointer" onClick={() => {
                    if (isPreviewable) setPreviewAttachment(previewAttachment?.id === att.id ? null : att);
                    else window.open(`/api/attachments/download/${att.id}`, '_blank');
                  }}>
                    <div className="font-medium text-sm truncate">{att.filename}</div>
                    <div className="text-xs text-gray-500">
                      {formatBytes(att.fileSize)}
                      {att.uploaderName && ` · ${att.uploaderName}`}
                      {att.createdAt && ` · ${new Date(att.createdAt).toLocaleDateString()}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {isPreviewable && (
                      <Button size="icon" variant="ghost" className="w-8 h-8" title="Preview"
                        onClick={() => setPreviewAttachment(previewAttachment?.id === att.id ? null : att)}>
                        <Image className="w-4 h-4" />
                      </Button>
                    )}
                    <a
                      href={`/api/attachments/download/${att.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button size="icon" variant="ghost" className="w-8 h-8" title="Download">
                        <Download className="w-4 h-4" />
                      </Button>
                    </a>
                    {canUpload && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="w-8 h-8 text-red-400 hover:text-red-600 hover:bg-red-50"
                        title="Delete"
                        onClick={() => deleteAttachment.mutate({ id: att.id })}
                        disabled={deleteAttachment.isPending}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                  </div>
                  {/* Inline preview */}
                  {previewAttachment?.id === att.id && (
                    <ModalAttachmentPreview att={att} isImage={isImage} isPdf={isPdf} isOffice={isOffice} />
                  )}
                </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Comments / Review Thread */}
        <div>
          <h3 className="font-semibold text-[#1F3864] flex items-center gap-2 mb-3">
            <MessageSquare className="w-4 h-4" />
            Comments
            {comments.length > 0 && (
              <Badge variant="secondary" className="text-xs">{comments.length}</Badge>
            )}
          </h3>

          {loadingComments ? (
            <div className="flex items-center justify-center py-4 text-gray-400">
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
              Loading…
            </div>
          ) : comments.length === 0 ? (
            <div className="text-center py-4 text-gray-400 text-sm mb-3">
              No comments yet — start the discussion
            </div>
          ) : (
            <div className="space-y-3 mb-3 max-h-[250px] overflow-y-auto">
              {comments.map((c) => (
                <div key={c.id} className="flex gap-2">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                    c.userRole === "admin" ? "bg-[#1F3864] text-white" : "bg-gray-200 text-gray-700"
                  }`}>
                    {(c.userName ?? "?")[0]?.toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="text-sm font-semibold">{c.userName}</span>
                      {c.userRole === "admin" && (
                        <Badge className="text-[10px] px-1 py-0 bg-[#1F3864] text-white">Manager</Badge>
                      )}
                      <span className="text-xs text-gray-400">
                        {new Date(c.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm text-gray-700 mt-0.5 whitespace-pre-wrap">{c.text}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Comment input */}
          <div className="flex gap-2">
            <Textarea
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Write a comment..."
              className="text-sm min-h-[40px] max-h-[100px]"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handlePostComment();
                }
              }}
            />
            <Button
              size="icon"
              onClick={handlePostComment}
              disabled={!commentText.trim() || createComment.isPending}
              className="bg-[#1F3864] hover:bg-[#162b50] shrink-0 self-end"
              title="Post comment"
            >
              {createComment.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Dependencies Sub-Component ─────────────────────────────────────────────

function DependenciesSection({ deliverableId, canEdit }: { deliverableId: number; canEdit: boolean }) {
  const [showAdd, setShowAdd] = useState(false);
  const [depInput, setDepInput] = useState("");
  const utils = trpc.useUtils();

  const { data: deps = [] } = trpc.dependencies.getForDeliverable.useQuery(
    { deliverableId },
    { enabled: !!deliverableId }
  );

  const addDep = trpc.dependencies.add.useMutation({
    onSuccess: () => {
      utils.dependencies.getForDeliverable.invalidate({ deliverableId });
      setDepInput("");
      setShowAdd(false);
      toast.success("Dependency added");
    },
    onError: (err) => toast.error(err.message),
  });

  const removeDep = trpc.dependencies.remove.useMutation({
    onSuccess: () => {
      utils.dependencies.getForDeliverable.invalidate({ deliverableId });
      toast.success("Dependency removed");
    },
  });

  if (deps.length === 0 && !canEdit) return null;

  return (
    <div className="mb-4">
      <h3 className="font-semibold text-[#1F3864] flex items-center gap-2 mb-2 text-sm">
        <Link2 className="w-4 h-4" />
        Dependencies
      </h3>
      {deps.length > 0 && (
        <div className="space-y-1 mb-2">
          {deps.map((dep: any) => (
            <div key={dep.id} className="flex items-center gap-2 text-sm bg-gray-50 rounded px-2 py-1">
              {dep.isBlocking && <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />}
              <span className={dep.isBlocking ? "text-amber-700 font-medium" : ""}>
                {dep.predecessorName}
              </span>
              <Badge variant="outline" className="text-[10px] ml-auto">
                {dep.predecessorStatus}
              </Badge>
              {canEdit && (
                <Button variant="ghost" size="icon" className="h-5 w-5" onClick={() => removeDep.mutate({ id: dep.id })}>
                  <X className="w-3 h-3" />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
      {canEdit && (
        showAdd ? (
          <div className="flex items-center gap-2">
            <Input
              type="number"
              placeholder="Deliverable ID"
              value={depInput}
              onChange={(e) => setDepInput(e.target.value)}
              className="h-7 text-xs w-32"
            />
            <Button size="sm" className="h-7 text-xs" onClick={() => depInput && addDep.mutate({ deliverableId, dependsOnId: Number(depInput) })} disabled={addDep.isPending}>
              Add
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setShowAdd(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => setShowAdd(true)}>
            <Plus className="w-3 h-3" /> Add Dependency
          </Button>
        )
      )}
    </div>
  );
}

// ─── Scratchpad Sub-Component ────────────────────────────────────────────────

function ScratchpadSection({ deliverableId }: { deliverableId: number }) {
  const [content, setContent] = useState("");
  const [loaded, setLoaded] = useState(false);
  const utils = trpc.useUtils();

  const { data } = trpc.analyst.getScratchpad.useQuery({ deliverableId });
  const saveScratchpad = trpc.analyst.saveScratchpad.useMutation({
    onSuccess: () => toast.success("Scratchpad saved"),
    onError: (e) => toast.error(e.message),
  });

  useEffect(() => {
    if (data && !loaded) {
      setContent(data.content ?? "");
      setLoaded(true);
    }
  }, [data, loaded]);

  // Reset when deliverableId changes
  useEffect(() => { setLoaded(false); }, [deliverableId]);

  return (
    <div className="mb-4">
      <h3 className="font-semibold text-[#1F3864] flex items-center gap-2 mb-2 text-sm">
        <StickyNote className="w-4 h-4" />
        Scratchpad
      </h3>
      <Textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Dump research links, draft thoughts, meeting notes..."
        className="text-sm min-h-[80px] mb-2"
      />
      <Button
        size="sm"
        variant="outline"
        onClick={() => saveScratchpad.mutate({ deliverableId, content })}
        disabled={saveScratchpad.isPending}
        className="gap-1.5 text-xs h-7"
      >
        {saveScratchpad.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <StickyNote className="w-3 h-3" />}
        Save
      </Button>
    </div>
  );
}

// ─── AI Subtasks Sub-Component ───────────────────────────────────────────────

function AISubtasksSection({ deliverableId, deliverableName }: { deliverableId: number; deliverableName: string }) {
  const utils = trpc.useUtils();
  const { data: subtasks = [] } = trpc.analyst.getSubtasks.useQuery({ deliverableId });
  const generateSubtasks = trpc.analyst.aiBreakdown.useMutation({
    onSuccess: () => {
      utils.analyst.getSubtasks.invalidate({ deliverableId });
      toast.success("AI sub-tasks generated!");
    },
    onError: (e: any) => toast.error(e.message),
  });
  const toggleSubtask = trpc.analyst.toggleSubtask.useMutation({
    onSuccess: () => utils.analyst.getSubtasks.invalidate({ deliverableId }),
  });

  return (
    <div className="mb-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-semibold text-[#1F3864] flex items-center gap-2 text-sm">
          <ListChecks className="w-4 h-4" />
          Sub-Tasks
          {subtasks.length > 0 && (
            <Badge variant="secondary" className="text-xs">
              {subtasks.filter((s: any) => s.isCompleted).length}/{subtasks.length}
            </Badge>
          )}
        </h3>
        <Button
          size="sm"
          variant="outline"
          onClick={() => generateSubtasks.mutate({ deliverableId })}
          disabled={generateSubtasks.isPending}
          className="gap-1.5 text-xs h-7"
        >
          {generateSubtasks.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
          AI Breakdown
        </Button>
      </div>
      {subtasks.length > 0 && (
        <div className="space-y-1">
          {subtasks.map((st: any) => (
            <div
              key={st.id}
              className="flex items-center gap-2 text-sm bg-gray-50 rounded px-2 py-1.5 cursor-pointer hover:bg-gray-100"
              onClick={() => toggleSubtask.mutate({ id: st.id, isCompleted: !st.isCompleted })}
            >
              <CheckCircle2 className={`w-4 h-4 shrink-0 ${st.isCompleted ? "text-green-500" : "text-gray-300"}`} />
              <span className={st.isCompleted ? "line-through text-gray-400" : ""}>{st.name}</span>
              {st.estimatedHours && (
                <span className="ml-auto text-[10px] text-muted-foreground">{st.estimatedHours}h</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── AI Estimate Sub-Component (manager only) ───────────────────────────────

function AIEstimateSection({ deliverableId }: { deliverableId: number }) {
  const utils = trpc.useUtils();
  const estimateMutation = trpc.aiEstimate.estimateHours.useMutation({
    onSuccess: (data) => {
      toast.success(`AI estimated ${data.estimatedHours}h for this deliverable`);
      utils.aiEstimate.varianceReport.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <div className="flex items-center justify-between pt-2 border-t border-dashed">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
        <span>AI Hours Estimation</span>
      </div>
      <Button
        size="sm"
        variant="outline"
        onClick={() => estimateMutation.mutate({ deliverableId })}
        disabled={estimateMutation.isPending}
        className="gap-1.5 text-xs h-7"
      >
        {estimateMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
        Estimate Hours
      </Button>
    </div>
  );
}
