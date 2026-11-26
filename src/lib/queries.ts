import "server-only";
import { cache } from "react";
import { and, asc, desc, eq, gte, inArray, isNull, max } from "drizzle-orm";
import { db } from "@/db";
import {
  activityEvents,
  centerMemberships,
  centers,
  coaches,
  coursePrerequisites,
  courseSkills,
  courses,
  enrollments,
  notifications,
  skills,
  studentGoals,
  students,
} from "@/db/schema";
import {
  ACTIVE_WINDOW_DAYS,
  activeDaysInWindow,
  courseStatus,
  earnedSkillIds,
  lastActiveAt,
  percent,
  progress,
  recommendNext,
  studentStatus,
  type CourseInfo,
  type CourseStatus,
  type EnrollmentInfo,
  type Recommendation,
} from "./rules";
import {
  atRiskMessage,
  planSends,
  recommendationMessage,
  type Candidate,
  type NotificationKind,
} from "./notifications";

/** Single org today. A coach's center would come from their session. */
export const CURRENT_CENTER_SLUG = "main";

const DAY_MS = 86_400_000;

/* ---------- Shared catalog (small; loaded whole, once per request) ---------- */

export const getCatalog = cache(async () => {
  const [courseRows, skillRows, courseSkillRows, prereqRows] = await Promise.all([
    db.select().from(courses).orderBy(asc(courses.code)),
    db.select().from(skills),
    db.select().from(courseSkills),
    db.select().from(coursePrerequisites),
  ]);

  const catalog: CourseInfo[] = courseRows.map((c) => ({
    id: c.id,
    code: c.code,
    title: c.title,
    totalLessons: c.totalLessons,
    skillIds: courseSkillRows.filter((cs) => cs.courseId === c.id).map((cs) => cs.skillId),
    prerequisiteIds: prereqRows.filter((p) => p.courseId === c.id).map((p) => p.prerequisiteCourseId),
  }));
  const skillName = new Map(skillRows.map((s) => [s.id, s.name]));
  const courseTitle = new Map(courseRows.map((c) => [c.id, c.title]));

  return {
    courses: catalog,
    coursesById: new Map(catalog.map((c) => [c.id, c])),
    names: {
      skill: (id: number) => skillName.get(id) ?? "Unknown skill",
      course: (id: number) => courseTitle.get(id) ?? "Unknown course",
    },
  };
});

export const getCurrentCenter = cache(async () => {
  const [row] = await db
    .select({ id: centers.id, slug: centers.slug, name: centers.name })
    .from(centers)
    .where(eq(centers.slug, CURRENT_CENTER_SLUG))
    .limit(1);
  return row ?? null;
});

/* ---------- Enrollments with last activity ---------- */

async function getEnrollments(studentIds: number[]) {
  if (studentIds.length === 0) return [];
  return db
    .select({
      studentId: enrollments.studentId,
      courseId: enrollments.courseId,
      completedLessons: enrollments.completedLessons,
      enrolledAt: enrollments.enrolledAt,
      lastActivityAt: max(activityEvents.occurredAt),
    })
    .from(enrollments)
    .leftJoin(activityEvents, eq(activityEvents.enrollmentId, enrollments.id))
    .where(inArray(enrollments.studentId, studentIds))
    .groupBy(enrollments.id);
}

async function getRecentActivity(studentIds: number[], now: Date) {
  if (studentIds.length === 0) return [];
  const since = new Date(now.getTime() - (ACTIVE_WINDOW_DAYS + 1) * DAY_MS);
  return db
    .select({ studentId: enrollments.studentId, at: activityEvents.occurredAt })
    .from(activityEvents)
    .innerJoin(enrollments, eq(enrollments.id, activityEvents.enrollmentId))
    .where(and(inArray(enrollments.studentId, studentIds), gte(activityEvents.occurredAt, since)));
}

/** Students whose *current* membership is in the coach's center. */
function centerStudentsQuery() {
  return db
    .select({ id: students.id, code: students.code, name: students.name })
    .from(students)
    .innerJoin(
      centerMemberships,
      and(eq(centerMemberships.studentId, students.id), isNull(centerMemberships.endedAt)),
    )
    .innerJoin(centers, eq(centers.id, centerMemberships.centerId))
    .where(eq(centers.slug, CURRENT_CENTER_SLUG))
    .orderBy(asc(students.name));
}

/* ---------- Center snapshot: everything the overview pages need ---------- */

export type StudentRowStatus = ReturnType<typeof studentStatus>;

export type StudentSummary = {
  code: string;
  name: string;
  status: StudentRowStatus;
  atRiskCount: number;
  activeCourses: number;
  completedCourses: number;
  avgProgress: number | null; // across unfinished courses
  activeDays: number;
  lastActiveAt: Date | null;
};

export type CourseStat = {
  code: string;
  title: string;
  totalLessons: number;
  prerequisites: string[];
  skills: string[];
  enrolled: number;
  completed: number;
  atRisk: number;
  avgProgress: number | null;
};

const getCenterSnapshot = cache(async (nowMs: number) => {
  const now = new Date(nowMs);
  const [studentRows, catalog] = await Promise.all([centerStudentsQuery(), getCatalog()]);
  const ids = studentRows.map((s) => s.id);
  const [enrolls, activity] = await Promise.all([getEnrollments(ids), getRecentActivity(ids, now)]);

  const withStatus = enrolls.map((e) => {
    const total = catalog.coursesById.get(e.courseId)?.totalLessons ?? 0;
    return { ...e, total, status: courseStatus(e, total, now), progress: progress(e.completedLessons, total) };
  });

  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) : null);

  const studentSummaries: StudentSummary[] = studentRows.map((s) => {
    const mine = withStatus.filter((e) => e.studentId === s.id);
    const open = mine.filter((e) => e.status !== "completed");
    const last = mine.map((e) => lastActiveAt(e).getTime());
    return {
      code: s.code,
      name: s.name,
      status: studentStatus(mine.map((e) => e.status)),
      atRiskCount: open.filter((e) => e.status === "at-risk").length,
      activeCourses: open.length,
      completedCourses: mine.length - open.length,
      avgProgress: avg(open.map((e) => e.progress)),
      activeDays: activeDaysInWindow(
        activity.filter((a) => a.studentId === s.id).map((a) => a.at),
        now,
      ),
      lastActiveAt: last.length ? new Date(Math.max(...last)) : null,
    };
  });

  const courseStats: CourseStat[] = catalog.courses.map((c) => {
    const inCourse = withStatus.filter((e) => e.courseId === c.id);
    return {
      code: c.code,
      title: c.title,
      totalLessons: c.totalLessons,
      prerequisites: c.prerequisiteIds.map(catalog.names.course),
      skills: c.skillIds.map(catalog.names.skill).sort(),
      enrolled: inCourse.length,
      completed: inCourse.filter((e) => e.status === "completed").length,
      atRisk: inCourse.filter((e) => e.status === "at-risk").length,
      avgProgress: avg(inCourse.map((e) => e.progress)),
    };
  });

  return { studentSummaries, courseStats, totalCourses: catalog.courses.length };
});

const STATUS_RANK: Record<StudentRowStatus, number> = { "at-risk": 0, "on-track": 1, "no-courses": 2 };

/** Students in the coach's center, at-risk first. */
export async function getStudentSummaries(now: Date): Promise<StudentSummary[]> {
  const { studentSummaries } = await getCenterSnapshot(now.getTime());
  return [...studentSummaries].sort(
    (a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || a.name.localeCompare(b.name),
  );
}

export async function getCourseStats(now: Date): Promise<CourseStat[]> {
  return (await getCenterSnapshot(now.getTime())).courseStats;
}

export async function getHomeStats(now: Date) {
  const [center, snap] = await Promise.all([getCurrentCenter(), getCenterSnapshot(now.getTime())]);
  const s = snap.studentSummaries;
  return {
    centerName: center?.name ?? "Unknown center",
    totalStudents: s.length,
    atRisk: s.filter((x) => x.status === "at-risk").length,
    onTrack: s.filter((x) => x.status === "on-track").length,
    activeThisWeek: s.filter((x) => x.activeDays > 0).length,
    totalCourses: snap.totalCourses,
  };
}

/* ---------- One student's dashboard ---------- */

export type DashboardCourse = {
  code: string;
  title: string;
  percent: number;
  completedLessons: number;
  totalLessons: number;
  status: CourseStatus;
  lastActiveAt: Date;
};

export type StudentDashboard = {
  code: string;
  name: string;
  goals: { name: string; earned: boolean }[];
  earnedSkills: string[];
  activeDays: number;
  activeWindowDays: number;
  courses: DashboardCourse[];
  recommendation: Recommendation | null;
};

async function findStudentInCenter(code: string) {
  const [row] = await db
    .select({ id: students.id, code: students.code, name: students.name })
    .from(students)
    .innerJoin(
      centerMemberships,
      and(eq(centerMemberships.studentId, students.id), isNull(centerMemberships.endedAt)),
    )
    .innerJoin(centers, eq(centers.id, centerMemberships.centerId))
    .where(and(eq(students.code, code), eq(centers.slug, CURRENT_CENTER_SLUG)))
    .limit(1);
  return row ?? null;
}

export async function getStudentDashboard(code: string, now: Date): Promise<StudentDashboard | null> {
  const student = await findStudentInCenter(code);
  if (!student) return null;

  const [catalog, enrolls, goalRows, activityRows] = await Promise.all([
    getCatalog(),
    getEnrollments([student.id]),
    db
      .select({ skillId: studentGoals.skillId })
      .from(studentGoals)
      .where(eq(studentGoals.studentId, student.id)),
    getRecentActivity([student.id], now),
  ]);

  const enrollmentInfo: EnrollmentInfo[] = enrolls.map((e) => ({
    courseId: e.courseId,
    completedLessons: e.completedLessons,
    enrolledAt: e.enrolledAt,
    lastActivityAt: e.lastActivityAt,
  }));
  const earned = earnedSkillIds(enrollmentInfo, catalog.coursesById);
  const goalSkillIds = goalRows.map((g) => g.skillId);

  const statusRank: Record<CourseStatus, number> = { "at-risk": 0, "on-track": 1, completed: 2 };
  const courseCards: DashboardCourse[] = enrollmentInfo
    .map((e) => {
      const c = catalog.coursesById.get(e.courseId)!;
      return {
        code: c.code,
        title: c.title,
        percent: percent(e.completedLessons, c.totalLessons),
        completedLessons: e.completedLessons,
        totalLessons: c.totalLessons,
        status: courseStatus(e, c.totalLessons, now),
        lastActiveAt: lastActiveAt(e),
      };
    })
    .sort((a, b) => statusRank[a.status] - statusRank[b.status] || a.title.localeCompare(b.title));

  return {
    code: student.code,
    name: student.name,
    goals: goalSkillIds
      .map((id) => ({ name: catalog.names.skill(id), earned: earned.has(id) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    earnedSkills: [...earned].map(catalog.names.skill).sort(),
    activeDays: activeDaysInWindow(
      activityRows.map((a) => a.at),
      now,
    ),
    activeWindowDays: ACTIVE_WINDOW_DAYS,
    courses: courseCards,
    recommendation: recommendNext({
      courses: catalog.courses,
      enrollments: enrollmentInfo,
      goalSkillIds,
      names: catalog.names,
    }),
  };
}

/* ---------- Used by the enroll action ---------- */

export async function getEnrollContext(studentCode: string, courseCode: string) {
  const student = await findStudentInCenter(studentCode);
  if (!student) return null;
  const [catalog, enrolls] = await Promise.all([getCatalog(), getEnrollments([student.id])]);
  const course = catalog.courses.find((c) => c.code === courseCode) ?? null;
  return { student, course, catalog, enrolls };
}

/* ---------- Notifications ---------- */

/** The signed-in coach. No auth in this demo, so it's the coach of the current center. */
export const getCurrentCoach = cache(async () => {
  const [row] = await db
    .select({ id: coaches.id, name: coaches.name, centerId: coaches.centerId })
    .from(coaches)
    .innerJoin(centers, eq(centers.id, coaches.centerId))
    .where(eq(centers.slug, CURRENT_CENTER_SLUG))
    .orderBy(asc(coaches.id))
    .limit(1);
  return row ?? null;
});

/** Who would get a message of this kind right now, and what it would say. */
async function getCandidates(kind: NotificationKind, now: Date): Promise<Candidate[]> {
  const studentRows = await db
    .select({ id: students.id, code: students.code, name: students.name })
    .from(students)
    .innerJoin(
      centerMemberships,
      and(eq(centerMemberships.studentId, students.id), isNull(centerMemberships.endedAt)),
    )
    .innerJoin(centers, eq(centers.id, centerMemberships.centerId))
    .where(eq(centers.slug, CURRENT_CENTER_SLUG))
    .orderBy(asc(students.name));
  const ids = studentRows.map((s) => s.id);
  const [catalog, enrolls, goals] = await Promise.all([
    getCatalog(),
    getEnrollments(ids),
    ids.length
      ? db.select().from(studentGoals).where(inArray(studentGoals.studentId, ids))
      : Promise.resolve([]),
  ]);

  const candidates: Candidate[] = [];
  for (const s of studentRows) {
    const mine: EnrollmentInfo[] = enrolls.filter((e) => e.studentId === s.id);
    const base = { studentId: s.id, code: s.code, name: s.name };

    if (kind === "at_risk_nudge") {
      const atRisk = mine
        .map((e) => ({ e, course: catalog.coursesById.get(e.courseId)! }))
        .filter(({ e, course }) => courseStatus(e, course.totalLessons, now) === "at-risk")
        // Most idle course first: that's the one to mention.
        .sort((a, b) => lastActiveAt(a.e).getTime() - lastActiveAt(b.e).getTime());
      if (atRisk.length === 0) continue;
      const { e, course } = atRisk[0];
      candidates.push({
        ...base,
        courseId: course.id,
        message: atRiskMessage({
          name: s.name,
          courseTitle: course.title,
          daysIdle: Math.floor((now.getTime() - lastActiveAt(e).getTime()) / DAY_MS),
          percent: percent(e.completedLessons, course.totalLessons),
          otherAtRisk: atRisk.length - 1,
        }),
      });
    } else {
      const rec = recommendNext({
        courses: catalog.courses,
        enrollments: mine,
        goalSkillIds: goals.filter((g) => g.studentId === s.id).map((g) => g.skillId),
        names: catalog.names,
      });
      if (!rec) continue;
      candidates.push({
        ...base,
        courseId: rec.course.id,
        message: recommendationMessage({ name: s.name, courseTitle: rec.course.title, reason: rec.reason }),
      });
    }
  }
  return candidates;
}

async function getLastSent(kind: NotificationKind, studentIds: number[]) {
  if (studentIds.length === 0) return new Map<number, Date>();
  const rows = await db
    .select({ studentId: notifications.studentId, last: max(notifications.createdAt) })
    .from(notifications)
    .where(and(eq(notifications.type, kind), inArray(notifications.studentId, studentIds)))
    .groupBy(notifications.studentId);
  return new Map(rows.filter((r) => r.last).map((r) => [r.studentId, r.last as Date]));
}

/** Preview of a bulk send. Also used by the send action, so preview and send can't disagree. */
export async function getNotificationPlan(kind: NotificationKind, now: Date) {
  const candidates = await getCandidates(kind, now);
  const lastSent = await getLastSent(kind, candidates.map((c) => c.studentId));
  return planSends(candidates, lastSent, now);
}

export async function getNotificationHistory(limit = 50) {
  return db
    .select({
      id: notifications.id,
      createdAt: notifications.createdAt,
      type: notifications.type,
      message: notifications.message,
      readAt: notifications.readAt,
      studentName: students.name,
      studentCode: students.code,
      coachName: coaches.name,
    })
    .from(notifications)
    .innerJoin(students, eq(students.id, notifications.studentId))
    .innerJoin(coaches, eq(coaches.id, notifications.coachId))
    .innerJoin(centers, eq(centers.id, coaches.centerId))
    .where(eq(centers.slug, CURRENT_CENTER_SLUG))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(limit);
}

/** A learner's most recent in-app messages (what the coach sees on the student page). */
export async function getStudentNotifications(code: string, limit = 5) {
  return db
    .select({
      id: notifications.id,
      type: notifications.type,
      message: notifications.message,
      createdAt: notifications.createdAt,
      readAt: notifications.readAt,
    })
    .from(notifications)
    .innerJoin(students, eq(students.id, notifications.studentId))
    .where(eq(students.code, code))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(limit);
}
