import { Suspense } from "react";
import { connection } from "next/server";
import { ErrorBoundary } from "@/components/error-boundary";
import { DashboardSkeleton, PickerSkeleton } from "@/components/skeletons";
import { StudentDashboard } from "@/components/student-dashboard";
import { StudentPicker } from "@/components/student-picker";
import { getStudentSummaries } from "@/lib/queries";

export default function Page({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 py-6 sm:py-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Upskill · Main Center</p>
        <h1 className="text-2xl font-semibold text-slate-900">Coach dashboard</h1>
        <p className="text-sm text-slate-500">Who is on track, who needs a nudge, and what each learner should take next.</p>
      </header>

      <ErrorBoundary title="Couldn't load students.">
        <Suspense
          fallback={
            <div className="space-y-5">
              <PickerSkeleton />
              <DashboardSkeleton />
            </div>
          }
        >
          <Content searchParams={searchParams} />
        </Suspense>
      </ErrorBoundary>
    </main>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  await connection(); // statuses depend on the current time
  const now = new Date();
  const [{ student }, students] = await Promise.all([searchParams, getStudentSummaries(now)]);

  if (students.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-slate-500">
        No students in this center yet. Run <code className="font-mono">npm run db:seed</code> to load demo data.
      </p>
    );
  }

  // Default to the first student; the list is sorted at-risk first.
  const selected = typeof student === "string" ? student : students[0].code;

  return (
    <div className="space-y-5">
      <StudentPicker students={students} selected={selected} />
      <ErrorBoundary title="Couldn't load this student.">
        <Suspense key={selected} fallback={<DashboardSkeleton />}>
          <StudentDashboard code={selected} now={now} />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}
