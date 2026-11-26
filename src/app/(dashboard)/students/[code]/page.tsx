import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ErrorBoundary } from "@/components/error-boundary";
import { PageShell } from "@/components/page-header";
import { DashboardSkeleton } from "@/components/skeletons";
import { StudentDashboard } from "@/components/student-dashboard";

export default function StudentPage({ params }: PageProps<"/students/[code]">) {
  return (
    <PageShell>
      <Link href="/students" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-900">
        ← All students
      </Link>
      <ErrorBoundary title="Couldn't load this student.">
        <Suspense fallback={<DashboardSkeleton />}>
          <Detail params={params} />
        </Suspense>
      </ErrorBoundary>
    </PageShell>
  );
}

async function Detail({ params }: { params: PageProps<"/students/[code]">["params"] }) {
  await connection();
  const { code } = await params;
  return <StudentDashboard code={decodeURIComponent(code)} now={new Date()} />;
}
