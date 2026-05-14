import { useState, useRef, useEffect } from "react";
import { useRoute, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  ArrowLeft, Paperclip, Upload, Trash2, Download, FileText, Image, File,
  Loader2, Send, MessageSquare, CalendarDays, Sparkles, Clock, User,
  AlertTriangle, CheckCircle2, Circle, PauseCircle, XCircle
} from "lucide-react";

const STATUS_COLORS: Record<string, string> = {
  "Not Started": "bg-gray-100 text-gray-700 border-gray-200",
  "In Progress": "bg-blue-50 text-blue-700 border-blue-200",
  "Completed": "bg-green-50 text-green-700 border-green-200",
  "Blocked": "bg-red-50 text-red-700 border-red-200",
};

const PRIORITY_COLORS: Record<string, string> = {
  "High": "bg-red-100 text-red-700",
  "Medium": "bg-yellow-100 text-yellow-700",
  "Low": "bg-green-100 text-green-700",
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

/** Inline attachment preview — images and PDFs render directly; Office docs use Microsoft Office Online Viewer */
function AttachmentPreview({ att, isImage, isPdf, isOffice }: { att: any; isImage: boolean; isPdf: boolean; isOffice: boolean }) {
  const { data: signedData, isLoading } = trpc.attachments.getSignedUrl.useQuery(
    { id: att.id },
    { enabled: isOffice, staleTime: 1000 * 60 * 4 } // 4 min cache, signed URLs expire in ~5 min
  );

  if (isImage) {
    return (
      <div className="border rounded-lg bg-white overflow-auto relative" style={{ resize: "both", minHeight: 120, height: 384 }}>
        <img src={`/api/attachments/download/${att.id}`} alt={att.filename} className="max-w-full max-h-full mx-auto block" />
      </div>
    );
  }
  if (isPdf) {
    return (
      <div className="border rounded-lg bg-white overflow-auto relative" style={{ resize: "both", minHeight: 120, height: 384 }}>
        <iframe src={`/api/attachments/download/${att.id}`} className="w-full h-full border-0" title={att.filename} />
      </div>
    );
  }
  if (isOffice) {
    if (isLoading) return <div className="border rounded-lg p-4 text-sm text-muted-foreground">Loading preview…</div>;
    if (!signedData?.signedUrl) return <div className="border rounded-lg p-4 text-sm text-muted-foreground">Preview unavailable</div>;
    const officeViewerUrl = `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(signedData.signedUrl)}`;
    return (
      <div className="border rounded-lg bg-white overflow-auto relative" style={{ resize: "both", minHeight: 120, height: 480 }}>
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

export default function DeliverableDetail() {
  const [, params] = useRoute("/deliverables/:id");
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const deliverableId = params?.id ? parseInt(params.id) : null;

  // Fetch deliverable details
  const { data: deliverable, isLoading, refetch } = trpc.deliverables.getById.useQuery(
    { id: deliverableId! },
    { enabled: !!deliverableId }
  );

  // Attachments
  const { data: attachments = [], refetch: refetchAttachments } = trpc.attachments.list.useQuery(
    { deliverableId: deliverableId! },
    { enabled: !!deliverableId }
  );

  // Comments
  const { data: comments = [], refetch: refetchComments } = trpc.comments.list.useQuery(
    { deliverableId: deliverableId! },
    { enabled: !!deliverableId }
  );

  // State
  const [commentText, setCommentText] = useState("");
  const [uploading, setUploading] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Change request state for analysts
  const [showChangeRequestDialog, setShowChangeRequestDialog] = useState(false);
  const [changeRequestType, setChangeRequestType] = useState<"status_change" | "deletion">("status_change");
  const [changeRequestStatus, setChangeRequestStatus] = useState("In Progress");
  const [changeRequestReason, setChangeRequestReason] = useState("");
  const submitChangeRequest = trpc.approvals.submitChangeRequest.useMutation({
    onSuccess: () => { setShowChangeRequestDialog(false); setChangeRequestReason(""); toast.success("Request submitted for manager approval"); },
    onError: (e: any) => toast.error(e.message),
  });

  // Mutations
  const addComment = trpc.comments.create.useMutation({
    onSuccess: () => { setCommentText(""); refetchComments(); },
    onError: (e: any) => toast.error(e.message),
  });
  const deleteAttachment = trpc.attachments.delete.useMutation({
    onSuccess: () => refetchAttachments(),
    onError: (e: any) => toast.error(e.message),
  });

  const isAdmin = user?.role === "admin";
  const isAssignee = deliverable?.assignedUserId === user?.id;
  const canEdit = isAdmin || isAssignee;

  async function handleUpload(files: FileList | null) {
    if (!files || !deliverableId) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("deliverableId", String(deliverableId));
        const res = await fetch("/api/attachments/upload", { method: "POST", body: formData, credentials: "include" });
        if (!res.ok) throw new Error(await res.text());
      }
      toast.success("File uploaded");
      refetchAttachments();
    } catch (e: any) {
      toast.error(e.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!deliverable) {
    return (
      <div className="p-6">
        <Button variant="ghost" onClick={() => navigate(-1 as any)}>
          <ArrowLeft className="w-4 h-4 mr-2" /> Back
        </Button>
        <div className="mt-8 text-center text-muted-foreground">Deliverable not found.</div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-start gap-4">
        <Button variant="ghost" size="icon" onClick={() => window.history.back()}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold">{deliverable.name}</h1>
          <div className="flex flex-wrap items-center gap-3 mt-2">
            <Badge className={STATUS_COLORS[deliverable.status] || "bg-gray-100"}>
              {deliverable.status}
            </Badge>
            {(deliverable as any).priority && (
              <Badge className={PRIORITY_COLORS[(deliverable as any).priority] || "bg-gray-100"}>
                {(deliverable as any).priority} Priority
              </Badge>
            )}
            {deliverable.projectName && (
              <span className="text-sm text-muted-foreground">
                Project: <span className="font-medium text-foreground">{deliverable.projectName}</span>
              </span>
            )}
          </div>
          {/* Analyst change request buttons */}
          {!isAdmin && (
            <div className="flex gap-2 mt-3">
              <Button size="sm" variant="outline" className="text-blue-600 border-blue-200 hover:bg-blue-50"
                onClick={() => { setChangeRequestType("status_change"); setChangeRequestStatus(deliverable.status); setShowChangeRequestDialog(true); }}>
                Request Status Change
              </Button>
              <Button size="sm" variant="outline" className="text-red-600 border-red-200 hover:bg-red-50"
                onClick={() => { setChangeRequestType("deletion"); setShowChangeRequestDialog(true); }}>
                Request Deletion
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Key Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <User className="w-5 h-5 text-muted-foreground" />
            <div>
              <div className="text-xs text-muted-foreground">Assignee</div>
              <div className="text-sm font-medium">{deliverable.assigneeName || "Unassigned"}</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <CalendarDays className="w-5 h-5 text-muted-foreground" />
            <div>
              <div className="text-xs text-muted-foreground">Deadline</div>
              <div className="text-sm font-medium">{deliverable.deadline || "No deadline"}</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <Clock className="w-5 h-5 text-muted-foreground" />
            <div>
              <div className="text-xs text-muted-foreground">Hours Logged</div>
              <div className="text-sm font-medium">{deliverable.hoursSpent || "0"}h</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <CalendarDays className="w-5 h-5 text-muted-foreground" />
            <div>
              <div className="text-xs text-muted-foreground">Start Date</div>
              <div className="text-sm font-medium">{deliverable.startDate || "Not set"}</div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Notes */}
      {deliverable.notes && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm whitespace-pre-wrap">{deliverable.notes}</p>
          </CardContent>
        </Card>
      )}

      {/* Tabs: Attachments, Comments */}
      <Tabs defaultValue="attachments">
        <TabsList>
          <TabsTrigger value="attachments">
            Attachments ({attachments.length})
          </TabsTrigger>
          <TabsTrigger value="comments">
            Comments ({comments.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="attachments" className="space-y-4 mt-4">
          {/* Upload area */}
          {canEdit && (
            <div
              className="border-2 border-dashed rounded-lg p-4 text-center cursor-pointer hover:bg-accent/50 transition-colors"
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.png,.jpg,.jpeg,.gif,.eml,.msg"
                onChange={(e) => handleUpload(e.target.files)}
              />
              {uploading ? (
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-muted-foreground" />
              ) : (
                <>
                  <Upload className="w-6 h-6 mx-auto text-muted-foreground mb-1" />
                  <p className="text-sm text-muted-foreground">Click to upload or drag files here</p>
                </>
              )}
            </div>
          )}

          {/* Attachment list */}
          {attachments.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">No attachments yet</div>
          ) : (
            <div className="space-y-2">
              {attachments.map((att: any) => {
                const isImage = att.mimeType?.startsWith("image/");
                const isPdf = att.mimeType === "application/pdf";
                const isOffice = att.mimeType?.includes("spreadsheet") || att.mimeType?.includes("excel") ||
                  att.mimeType?.includes("presentation") || att.mimeType?.includes("powerpoint") ||
                  att.mimeType?.includes("word") || att.mimeType?.includes("document") ||
                  att.filename?.endsWith(".xlsx") || att.filename?.endsWith(".xls") ||
                  att.filename?.endsWith(".pptx") || att.filename?.endsWith(".ppt") ||
                  att.filename?.endsWith(".docx") || att.filename?.endsWith(".doc");
                const isPreviewable = isImage || isPdf || isOffice;
                return (
                  <div key={att.id} className="space-y-2">
                    <div className="flex items-center gap-3 p-3 bg-card rounded-lg border hover:bg-accent/50 transition-colors">
                      <div className="shrink-0">
                        {isImage ? (
                          <img src={`/manus-storage/${att.fileKey}`} alt={att.filename} className="w-12 h-12 rounded object-cover border" />
                        ) : isPdf ? (
                          <div className="w-12 h-12 rounded border bg-red-50 flex items-center justify-center">
                            <FileText className="w-6 h-6 text-red-500" />
                          </div>
                        ) : att.mimeType?.includes("spreadsheet") || att.mimeType?.includes("excel") || att.filename?.endsWith(".xlsx") || att.filename?.endsWith(".xls") ? (
                          <div className="w-12 h-12 rounded border bg-green-50 flex items-center justify-center">
                            <FileText className="w-6 h-6 text-green-600" />
                          </div>
                        ) : att.mimeType?.includes("presentation") || att.mimeType?.includes("powerpoint") || att.filename?.endsWith(".pptx") ? (
                          <div className="w-12 h-12 rounded border bg-orange-50 flex items-center justify-center">
                            <FileText className="w-6 h-6 text-orange-500" />
                          </div>
                        ) : att.mimeType?.includes("word") || att.filename?.endsWith(".docx") ? (
                          <div className="w-12 h-12 rounded border bg-blue-50 flex items-center justify-center">
                            <FileText className="w-6 h-6 text-blue-500" />
                          </div>
                        ) : (
                          <div className="w-12 h-12 rounded border bg-gray-50 flex items-center justify-center">
                            <File className="w-6 h-6 text-gray-400" />
                          </div>
                        )}
                      </div>
                      <div
                        className="flex-1 min-w-0 cursor-pointer"
                        onClick={() => {
                          if (isPreviewable) setPreviewAttachment(previewAttachment?.id === att.id ? null : att);
                          else window.open(`/api/attachments/download/${att.id}`, '_blank');
                        }}
                      >
                        <div className="font-medium text-sm">{att.filename}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatBytes(att.fileSize || 0)}
                          {att.uploaderName && ` · ${att.uploaderName}`}
                          {att.createdAt && ` · ${new Date(att.createdAt).toLocaleDateString()}`}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {isPreviewable && (
                          <Button size="icon" variant="ghost" title="Preview"
                            onClick={() => setPreviewAttachment(previewAttachment?.id === att.id ? null : att)}>
                            <Image className="w-4 h-4" />
                          </Button>
                        )}
                        <a href={`/api/attachments/download/${att.id}`} target="_blank" rel="noopener noreferrer">
                          <Button size="icon" variant="ghost" title="Download">
                            <Download className="w-4 h-4" />
                          </Button>
                        </a>
                        {canEdit && (
                          <Button size="icon" variant="ghost" className="text-red-400 hover:text-red-600"
                            onClick={() => deleteAttachment.mutate({ id: att.id })}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                    {/* Inline preview */}
                    {previewAttachment?.id === att.id && (
                      <AttachmentPreview att={att} isImage={isImage} isPdf={isPdf} isOffice={isOffice} />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="comments" className="space-y-4 mt-4">
          {/* Comment list */}
          {comments.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">No comments yet</div>
          ) : (
            <div className="space-y-3">
              {comments.map((c: any) => (
                <div key={c.id} className="flex gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#1F3864] text-white flex items-center justify-center text-xs font-bold shrink-0">
                    {c.authorName?.[0] || "?"}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{c.authorName}</span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(c.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm mt-0.5 whitespace-pre-wrap">{c.content}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add comment */}
          <div className="flex gap-2 pt-2 border-t">
            <Input
              placeholder="Add a comment..."
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && commentText.trim()) {
                  e.preventDefault();
                  addComment.mutate({ deliverableId: deliverableId!, text: commentText.trim() });
                }
              }}
              className="flex-1"
            />
            <Button
              size="icon"
              disabled={!commentText.trim() || addComment.isPending}
              onClick={() => addComment.mutate({ deliverableId: deliverableId!, text: commentText.trim() })}
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
        </TabsContent>
      </Tabs>

      {/* Change Request Dialog (analyst) */}
      <Dialog open={showChangeRequestDialog} onOpenChange={v => { if (!v) setShowChangeRequestDialog(false); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {changeRequestType === "status_change" ? "Request Status Change" : "Request Deletion"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {changeRequestType === "status_change" && (
              <div className="space-y-1.5">
                <Label>Proposed Status</Label>
                <Select value={changeRequestStatus} onValueChange={setChangeRequestStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Not Started">Not Started</SelectItem>
                    <SelectItem value="In Progress">In Progress</SelectItem>
                    <SelectItem value="Completed">Completed</SelectItem>
                    <SelectItem value="Blocked">Blocked</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Reason / Justification</Label>
              <Textarea
                value={changeRequestReason}
                onChange={e => setChangeRequestReason(e.target.value)}
                placeholder={changeRequestType === "deletion" ? "Why should this task be deleted?" : "Why should the status change?"}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowChangeRequestDialog(false)}>Cancel</Button>
            <Button
              disabled={submitChangeRequest.isPending || (changeRequestType === "status_change" && changeRequestStatus === deliverable.status)}
              onClick={() => submitChangeRequest.mutate({
                requestType: changeRequestType,
                targetType: "deliverable",
                targetId: deliverableId!,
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
