import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ErrorBoundary } from "@/components/error-boundary";
import { PageHeader, PageShell } from "@/components/page-header";
import { getHomeStats } from "@/lib/queries";

export default function HomePage() {
  return (
    <PageShell>
      <ErrorBoundary title="Couldn't load the overview.">
        <Suspense fallback={<HomeSkeleton />}>
          <Overview />
        </Suspense>
      </ErrorBoundary>
    </PageShell>
  );
}

type Tone = "default" | "red" | "green";
const TONES: Record<Tone, string> = {
  default: "text-slate-900",
  red: "text-red-600",
  green: "text-emerald-600",
};

function Stat({ label, value, hint, href, tone = "default" }: { label: string; value: number; hint?: string; href?: string; tone?: Tone }) {
  const body = (
    <>
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className={`mt-2 text-4xl font-semibold tabular-nums ${TONES[tone]}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </>
  );
  const cls = "block rounded-xl border border-slate-200 bg-white p-5 shadow-sm";
  return href ? (
    <Link href={href} className={`${cls} transition hover:border-indigo-300 hover:shadow`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

async function Overview() {
  await connection();
  const s = await getHomeStats(new Date());

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Center" title={s.centerName} description="How your learners are doing right now." />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Total students" value={s.totalStudents} href="/students" hint={`${s.activeThisWeek} active this week`} />
        <Stat label="At risk" value={s.atRisk} tone="red" href="/students?status=at-risk" hint="Inactive > 3 days on a course" />
        <Stat label="On track" value={s.onTrack} tone="green" href="/students?status=on-track" />
        <Stat label="Total courses" value={s.totalCourses} href="/courses" />
      </div>

      {s.totalStudents === 0 && (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-slate-500">
          No students in this center yet. Run <code className="font-mono">npm run db:seed</code> to load demo data.
        </p>
      )}
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading overview">
      <div className="h-14 w-64 animate-pulse rounded-md bg-slate-200" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-32 animate-pulse rounded-xl bg-slate-200" />
        ))}
      </div>
    </div>
  );
}
