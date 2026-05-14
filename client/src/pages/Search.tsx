import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { trpc } from "@/lib/trpc";
import { FileText, Loader2, MessageSquare, Search as SearchIcon, StickyNote } from "lucide-react";
import { useState } from "react";
import { useLocation } from "wouter";

export default function Search() {
  const [, setLocation] = useLocation();
  const [query, setQuery] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const { data, isLoading } = trpc.analyst.search.useQuery(
    { query: searchTerm },
    { enabled: searchTerm.length > 0 }
  );

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim().length > 0) setSearchTerm(query.trim());
  }

  const totalResults = (data?.deliverables.length ?? 0) + (data?.comments.length ?? 0) + (data?.notes.length ?? 0);

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold">Search</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Search across all deliverables, comments, and notes</p>
      </div>

      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search deliverables, comments, notes..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>
      </form>

      {isLoading && searchTerm && (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      )}

      {data && searchTerm && (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">{totalResults} result{totalResults !== 1 ? "s" : ""} for "{searchTerm}"</p>

          {/* Deliverables */}
          {data.deliverables.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <FileText className="h-3.5 w-3.5 text-[#1F3864]" />
                <span className="text-xs font-semibold text-[#1F3864]">Deliverables ({data.deliverables.length})</span>
              </div>
              <div className="space-y-1.5">
                {data.deliverables.map(d => (
                  <Card key={d.id} className="cursor-pointer hover:border-[#1F3864]/40 transition-colors" onClick={() => setLocation(`/projects/${d.projectId}`)}>
                    <CardContent className="p-3 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">{d.name}</p>
                        <p className="text-[10px] text-muted-foreground">{d.projectName} · {d.status} · Due {d.deadline ?? "N/A"}</p>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Comments */}
          {data.comments.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <MessageSquare className="h-3.5 w-3.5 text-purple-500" />
                <span className="text-xs font-semibold text-purple-600">Comments ({data.comments.length})</span>
              </div>
              <div className="space-y-1.5">
                {data.comments.map(c => (
                  <Card key={c.id}>
                    <CardContent className="p-3">
                      <p className="text-xs text-muted-foreground">{c.text}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Notes */}
          {data.notes.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <StickyNote className="h-3.5 w-3.5 text-amber-500" />
                <span className="text-xs font-semibold text-amber-600">Project Notes ({data.notes.length})</span>
              </div>
              <div className="space-y-1.5">
                {data.notes.map(n => (
                  <Card key={n.id} className="cursor-pointer hover:border-amber-300 transition-colors" onClick={() => setLocation(`/projects/${n.projectId}`)}>
                    <CardContent className="p-3">
                      <p className="text-xs text-muted-foreground">{n.text}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {totalResults === 0 && (
            <div className="text-center py-10 text-sm text-muted-foreground">
              No results found for "{searchTerm}"
            </div>
          )}
        </div>
      )}
    </div>
  );
}
