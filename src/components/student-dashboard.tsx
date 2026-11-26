import Link from "next/link";
import { getStudentDashboard, getStudentNotifications, type DashboardCourse } from "@/lib/queries";
import { KIND_LABEL } from "@/lib/notifications";
import { formatWhen, ReadTag } from "./notification-bits";
import { daysAgo } from "@/lib/format";
import { studentStatus } from "@/lib/rules";
import { EnrollButton } from "./enroll-button";
import { StatusBadge } from "./status-badge";

const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <section className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ${className}`}>
    {children}
  </section>
);

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-center text-sm text-slate-500">
    {children}
  </p>
);

export async function StudentDashboard({ code, now }: { code: string; now: Date }) {
  const [data, messages] = await Promise.all([getStudentDashboard(code, now), getStudentNotifications(code)]);

  if (!data) {
    return (
      <Card>
        <Empty>
          This student isn&apos;t in your center.{" "}
          <Link href="/students" className="font-medium text-indigo-600 underline">
            Back to all students
          </Link>
        </Empty>
      </Card>
    );
  }

  const status = studentStatus(data.courses.map((c) => c.status));

  return (
    <div className="space-y-4">
      {/* ---- 1. Student summary ---- */}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">{data.name}</h2>
            <div className="mt-1">
              <StatusBadge status={status} />
            </div>
          </div>
          <div className="text-right">
            <p className="text-3xl font-semibold tabular-nums text-slate-900">
              {data.activeDays}
              <span className="text-base font-normal text-slate-400">/{data.activeWindowDays}</span>
            </p>
            <p className="text-xs text-slate-500">active days, last {data.activeWindowDays}</p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Goals</h3>
            {data.goals.length ? (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {data.goals.map((g) => (
                  <li
                    key={g.name}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                      g.earned ? "bg-emerald-100 text-emerald-800" : "bg-indigo-50 text-indigo-700"
                    }`}
                  >
                    {g.earned && <span aria-label="earned">✓ </span>}
                    {g.name}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-500">No goals set yet.</p>
            )}
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Earned skills</h3>
            {data.earnedSkills.length ? (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {data.earnedSkills.map((s) => (
                  <li key={s} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                    {s}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-500">None yet. Skills are earned at 80% of a course.</p>
            )}
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* ---- 2. My courses ---- */}
        <Card className="lg:col-span-2">
          <h3 className="font-semibold text-slate-900">Courses</h3>
          {data.courses.length ? (
            <ul className="mt-3 divide-y divide-slate-100">
              {data.courses.map((c) => (
                <CourseRow key={c.code} course={c} now={now} />
              ))}
            </ul>
          ) : (
            <div className="mt-3">
              <Empty>Not enrolled in any course yet.</Empty>
            </div>
          )}
        </Card>

        {/* ---- 3 + 4. Recommend next + enroll ---- */}
        <Card className="h-fit">
          <h3 className="font-semibold text-slate-900">Recommended next</h3>
          {data.recommendation ? (
            <div className="mt-3 space-y-3">
              <p className="text-lg font-medium text-slate-900">{data.recommendation.course.title}</p>
              <p className="text-sm text-slate-600">{data.recommendation.reason}</p>
              <EnrollButton studentCode={data.code} courseCode={data.recommendation.course.code} />
            </div>
          ) : (
            <div className="mt-3">
              <Empty>
                {data.courses.length
                  ? "Nothing to recommend right now. Every open course is taken or still needs a prerequisite."
                  : "No course is available yet."}
              </Empty>
            </div>
          )}
        </Card>
      </div>

      {/* ---- In-app messages this learner received ---- */}
      <Card>
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold text-slate-900">Messages</h3>
          <Link href="/notifications" className="text-sm font-medium text-indigo-600 hover:underline">
            Send →
          </Link>
        </div>
        {messages.length ? (
          <ul className="mt-3 divide-y divide-slate-100">
            {messages.map((m) => (
              <li key={m.id} className="py-2.5 text-sm first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{KIND_LABEL[m.type]}</span>
                  <ReadTag readAt={m.readAt} />
                  <span className="ml-auto text-xs text-slate-400">{formatWhen(m.createdAt)}</span>
                </div>
                <p className="mt-1 text-slate-600">{m.message}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No messages sent to this learner yet.</p>
        )}
      </Card>
    </div>
  );
}

function CourseRow({ course: c, now }: { course: DashboardCourse; now: Date }) {
  const bar =
    c.status === "completed" ? "bg-slate-400" : c.status === "at-risk" ? "bg-red-500" : "bg-emerald-500";
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-900">{c.title}</p>
          <p className="text-xs text-slate-500">
            {c.completedLessons}/{c.totalLessons} lessons · last active {daysAgo(c.lastActiveAt, now)}
          </p>
        </div>
        <StatusBadge status={c.status} />
      </div>
      <div className="mt-2 flex items-center gap-3">
        <div
          role="progressbar"
          aria-valuenow={c.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${c.title} progress`}
          className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"
        >
          <div className={`h-full rounded-full ${bar}`} style={{ width: `${c.percent}%` }} />
        </div>
        <span className="w-10 text-right text-sm font-medium tabular-nums text-slate-700">{c.percent}%</span>
      </div>
    </li>
  );
}
