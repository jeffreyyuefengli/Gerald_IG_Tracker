import { Badge } from "@/components/ui/badge";

type Priority = "Critical" | "High" | "Medium" | "Low";

const PRIORITY_CONFIG: Record<Priority, { label: string; className: string }> = {
  Critical: { label: "Critical", className: "bg-red-100 text-red-800 border-red-300 hover:bg-red-100" },
  High:     { label: "High",     className: "bg-orange-100 text-orange-800 border-orange-300 hover:bg-orange-100" },
  Medium:   { label: "Medium",   className: "bg-blue-100 text-blue-800 border-blue-300 hover:bg-blue-100" },
  Low:      { label: "Low",      className: "bg-gray-100 text-gray-600 border-gray-300 hover:bg-gray-100" },
};

export const PRIORITY_ORDER: Record<Priority, number> = {
  Critical: 0,
  High: 1,
  Medium: 2,
  Low: 3,
};

export function PriorityBadge({ priority }: { priority?: string | null }) {
  const p = (priority ?? "Medium") as Priority;
  const config = PRIORITY_CONFIG[p] ?? PRIORITY_CONFIG.Medium;
  return (
    <Badge variant="outline" className={`text-xs font-medium ${config.className}`}>
      {config.label}
    </Badge>
  );
}

export function PrioritySelect({
  value,
  onChange,
  disabled,
}: {
  value: Priority;
  onChange: (v: Priority) => void;
  disabled?: boolean;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as Priority)}
      disabled={disabled}
      className="h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
    >
      <option value="Critical">Critical</option>
      <option value="High">High</option>
      <option value="Medium">Medium</option>
      <option value="Low">Low</option>
    </select>
  );
}
