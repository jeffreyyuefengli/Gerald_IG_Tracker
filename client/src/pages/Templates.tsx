import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { LayoutTemplate, Plus, Trash2, Clock, CalendarDays } from "lucide-react";
import { toast } from "sonner";

export default function Templates() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [showCreate, setShowCreate] = useState(false);

  // Create form
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [items, setItems] = useState<{ name: string; estimatedHours: number; relativeDays: number; _key: number }[]>([
    { name: "", estimatedHours: 4, relativeDays: 3, _key: 1 },
  ]);
  const [nextKey, setNextKey] = useState(2);

  const { data: templates, isLoading, refetch } = trpc.templates.list.useQuery();

  const createMutation = trpc.templates.create.useMutation({
    onSuccess: () => {
      toast.success("Template created");
      refetch();
      setShowCreate(false);
      setName(""); setDescription(""); setItems([{ name: "", estimatedHours: 4, relativeDays: 3, _key: 1 }]); setNextKey(2);
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = trpc.templates.delete.useMutation({
    onSuccess: () => { toast.success("Template deleted"); refetch(); },
  });

  const addItem = () => { setItems([...items, { name: "", estimatedHours: 4, relativeDays: 7, _key: nextKey }]); setNextKey(k => k + 1); };
  const removeItem = (idx: number) => setItems(items.filter((_, i) => i !== idx));
  const updateItem = (idx: number, field: string, value: any) => {
    const updated = [...items];
    (updated[idx] as any)[field] = value;
    setItems(updated);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <LayoutTemplate className="h-6 w-6 text-cyan-500" />
            Deliverable Templates
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Reusable sets of deliverables for quick project setup
          </p>
        </div>
        {isAdmin && (
          <Dialog open={showCreate} onOpenChange={setShowCreate}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus className="h-4 w-4 mr-1" /> Create Template</Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
              <DialogHeader><DialogTitle>Create Template</DialogTitle></DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label>Template Name</Label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. New Deal Screening" />
                </div>
                <div>
                  <Label>Description (optional)</Label>
                  <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Brief description" />
                </div>
                <div>
                  <Label>Deliverable Items</Label>
                  <div className="space-y-2 mt-2">
                    {items.map((item, idx) => (
                      <div key={item._key} className="flex items-center gap-2">
                        <Input
                          className="flex-1"
                          value={item.name}
                          onChange={(e) => updateItem(idx, "name", e.target.value)}
                          placeholder="Deliverable name"
                        />
                        <Input
                          className="w-20"
                          type="number"
                          value={item.estimatedHours}
                          onChange={(e) => updateItem(idx, "estimatedHours", Number(e.target.value))}
                          title="Estimated hours"
                        />
                        <span className="text-xs text-muted-foreground">hrs</span>
                        <Input
                          className="w-20"
                          type="number"
                          value={item.relativeDays}
                          onChange={(e) => updateItem(idx, "relativeDays", Number(e.target.value))}
                          title="Days from start"
                        />
                        <span className="text-xs text-muted-foreground">days</span>
                        {items.length > 1 && (
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => removeItem(idx)}>
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                  <Button variant="outline" size="sm" className="mt-2" onClick={addItem}>
                    <Plus className="h-3 w-3 mr-1" /> Add Item
                  </Button>
                </div>
                <Button
                  className="w-full"
                  disabled={!name || items.some((i) => !i.name) || createMutation.isPending}
                  onClick={() => createMutation.mutate({
                    name,
                    description: description || undefined,
                    items: items.map((i, idx) => ({ name: i.name, estimatedHours: i.estimatedHours, relativeDays: i.relativeDays, sortOrder: idx })),
                  })}
                >
                  {createMutation.isPending ? "Creating..." : "Create Template"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Template list */}
      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground">Loading templates...</div>
      ) : !templates || templates.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          No templates yet. {isAdmin && "Click \"Create Template\" to get started."}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templates.map((template: any) => (
            <Card key={template.id}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <CardTitle className="text-base">{template.name}</CardTitle>
                  {isAdmin && (
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => deleteMutation.mutate({ id: template.id })}>
                      <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                  )}
                </div>
                {template.description && (
                  <p className="text-xs text-muted-foreground">{template.description}</p>
                )}
              </CardHeader>
              <CardContent>
                <div className="space-y-1.5">
                  {template.items.map((item: any, idx: number) => (
                    <div key={idx} className="flex items-center justify-between text-sm py-1 border-b border-border/50 last:border-0">
                      <span>{item.name}</span>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {Number(item.estimatedHours)}h
                        </span>
                        <span className="flex items-center gap-1">
                          <CalendarDays className="h-3 w-3" />
                          Day {item.relativeDays}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <Badge variant="outline" className="mt-3 text-xs">
                  {template.items.length} deliverables
                </Badge>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
