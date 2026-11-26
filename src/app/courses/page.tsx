import { Suspense } from "react";
import { connection } from "next/server";
import { ErrorBoundary } from "@/components/error-boundary";
import { PageHeader, PageShell } from "@/components/page-header";
import { getCourseStats } from "@/lib/queries";

export default function CoursesPage() {
  return (
    <PageShell>
      <PageHeader
        title="Courses"
        description="How learners in your center are doing in each course. Not a catalog. Enrolling happens from a student's page."
      />
      <ErrorBoundary title="Couldn't load courses.">
        <Suspense fallback={<div className="h-72 animate-pulse rounded-xl bg-slate-200" aria-busy="true" />}>
          <CoursesTable />
        </Suspense>
      </ErrorBoundary>
    </PageShell>
  );
}

async function CoursesTable() {
  await connection();
  const courses = await getCourseStats(new Date());

  if (courses.length === 0) {
    return <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-slate-500">No courses yet.</p>;
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-3">Course</th>
            <th scope="col" className="hidden px-4 py-3 md:table-cell">Requires</th>
            <th scope="col" className="px-4 py-3 text-right">Enrolled</th>
            <th scope="col" className="hidden px-4 py-3 sm:table-cell">Avg progress</th>
            <th scope="col" className="px-4 py-3 text-right">At risk</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {courses.map((c) => (
            <tr key={c.code} className="align-top">
              <td className="px-4 py-3">
                <p className="font-medium text-slate-900">{c.title}</p>
                <p className="text-xs text-slate-500">
                  {c.totalLessons} lessons · {c.skills.join(", ")}
                </p>
              </td>
              <td className="hidden px-4 py-3 text-slate-600 md:table-cell">
                {c.prerequisites.length ? c.prerequisites.join(", ") : <span className="text-slate-400">None</span>}
              </td>
              <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                {c.enrolled}
                {c.completed > 0 && <span className="block text-xs text-slate-400">{c.completed} done</span>}
              </td>
              <td className="hidden px-4 py-3 sm:table-cell">
                {c.avgProgress === null ? (
                  <span className="text-slate-400">—</span>
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-indigo-500" style={{ width: `${c.avgProgress}%` }} />
                    </div>
                    <span className="tabular-nums text-slate-600">{c.avgProgress}%</span>
                  </div>
                )}
              </td>
              <td className="px-4 py-3 text-right tabular-nums">
                {c.atRisk > 0 ? <span className="font-semibold text-red-600">{c.atRisk}</span> : <span className="text-slate-400">0</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
