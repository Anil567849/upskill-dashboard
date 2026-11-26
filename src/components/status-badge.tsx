import type { CourseStatus } from "@/lib/rules";

type Status = CourseStatus | "no-courses";

const STYLES: Record<Status, { label: string; className: string; dot: string }> = {
  "at-risk": { label: "At risk", className: "bg-red-50 text-red-700 ring-red-200", dot: "bg-red-500" },
  "on-track": { label: "On track", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  completed: { label: "Completed", className: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
  "no-courses": { label: "No courses", className: "bg-slate-50 text-slate-500 ring-slate-200", dot: "bg-slate-300" },
};

export function StatusBadge({ status }: { status: Status }) {
  const s = STYLES[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${s.className}`}
    >
      <span aria-hidden className={`size-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}
