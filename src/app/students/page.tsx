import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ErrorBoundary } from "@/components/error-boundary";
import { PageHeader, PageShell } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { SearchInput } from "@/components/search-input";
import { daysAgo } from "@/lib/format";
import { getStudentSummaries, type StudentSummary } from "@/lib/queries";
import { ACTIVE_WINDOW_DAYS } from "@/lib/rules";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "at-risk", label: "At risk" },
  { key: "on-track", label: "On track" },
] as const;
type FilterKey = (typeof FILTERS)[number]["key"];

export default function StudentsPage({ searchParams }: PageProps<"/students">) {
  return (
    <PageShell>
      <PageHeader title="Students" description="At-risk learners are listed first. Click a row for details.">
        <Suspense fallback={<div className="h-9 w-full rounded-lg bg-slate-200 sm:max-w-xs" />}>
          <SearchInput placeholder="Search students…" label="Search students by name" />
        </Suspense>
      </PageHeader>
      <ErrorBoundary title="Couldn't load students.">
        <Suspense fallback={<TableSkeleton />}>
          <StudentsTable searchParams={searchParams} />
        </Suspense>
      </ErrorBoundary>
    </PageShell>
  );
}

async function StudentsTable({ searchParams }: { searchParams: PageProps<"/students">["searchParams"] }) {
  await connection();
  const now = new Date();
  const [sp, all] = await Promise.all([searchParams, getStudentSummaries(now)]);
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const filter: FilterKey = FILTERS.some((f) => f.key === sp.status) ? (sp.status as FilterKey) : "all";

  const matching = q ? all.filter((s) => s.name.toLowerCase().includes(q.toLowerCase())) : all;
  const counts: Record<FilterKey, number> = {
    all: matching.length,
    "at-risk": matching.filter((s) => s.status === "at-risk").length,
    "on-track": matching.filter((s) => s.status === "on-track").length,
  };
  const rows = filter === "all" ? matching : matching.filter((s) => s.status === filter);

  const hrefFor = (key: FilterKey) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (key !== "all") p.set("status", key);
    const qs = p.toString();
    return qs ? `/students?${qs}` : "/students";
  };

  return (
    <div className="space-y-4">
      <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const active = f.key === filter;
          return (
            <Link
              key={f.key}
              href={hrefFor(f.key)}
              scroll={false}
              aria-current={active ? "page" : undefined}
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium ring-1 transition ${
                active ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
              }`}
            >
              {f.label}
              <span className={`rounded-full px-1.5 text-xs tabular-nums ${active ? "bg-white/20" : "bg-slate-100"}`}>
                {counts[f.key]}
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3">Student</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="hidden px-4 py-3 md:table-cell">Courses</th>
              <th scope="col" className="hidden px-4 py-3 md:table-cell">Avg progress</th>
              <th scope="col" className="hidden px-4 py-3 sm:table-cell">Active days</th>
              <th scope="col" className="hidden px-4 py-3 lg:table-cell">Last active</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((s) => (
              <Row key={s.code} s={s} now={now} />
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <p className="px-4 py-10 text-center text-sm text-slate-500">
            {all.length === 0
              ? "No students in this center yet."
              : q
                ? `No ${filter === "all" ? "" : `${FILTERS.find((f) => f.key === filter)!.label.toLowerCase()} `}students match “${q}”.`
                : `No ${FILTERS.find((f) => f.key === filter)!.label.toLowerCase()} students. 🎉`}
          </p>
        )}
      </div>
    </div>
  );
}

function Row({ s, now }: { s: StudentSummary; now: Date }) {
  return (
    <tr className="relative transition hover:bg-slate-50 focus-within:bg-slate-50">
      <td className="px-4 py-3">
        {/* The link covers the whole row so any cell is clickable. */}
        <Link href={`/students/${encodeURIComponent(s.code)}`} className="font-medium text-slate-900 after:absolute after:inset-0 focus:outline-none">
          {s.name}
        </Link>
        {s.atRiskCount > 1 && <p className="text-xs text-red-700">{s.atRiskCount} courses at risk</p>}
      </td>
      <td className="px-4 py-3">
        <StatusBadge status={s.status} />
      </td>
      <td className="hidden px-4 py-3 text-slate-600 md:table-cell">
        {s.activeCourses} active
        {s.completedCourses > 0 && <span className="text-slate-400"> · {s.completedCourses} done</span>}
      </td>
      <td className="hidden px-4 py-3 md:table-cell">
        {s.avgProgress === null ? (
          <span className="text-slate-400">—</span>
        ) : (
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-indigo-500" style={{ width: `${s.avgProgress}%` }} />
            </div>
            <span className="tabular-nums text-slate-600">{s.avgProgress}%</span>
          </div>
        )}
      </td>
      <td className="hidden px-4 py-3 tabular-nums text-slate-600 sm:table-cell">
        {s.activeDays}/{ACTIVE_WINDOW_DAYS}
      </td>
      <td className="hidden px-4 py-3 text-slate-600 lg:table-cell">
        {s.lastActiveAt ? daysAgo(s.lastActiveAt, now) : "—"}
      </td>
    </tr>
  );
}

function TableSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading students">
      <div className="flex gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-8 w-24 animate-pulse rounded-full bg-slate-200" />
        ))}
      </div>
      <div className="h-56 animate-pulse rounded-xl bg-slate-200" />
    </div>
  );
}
