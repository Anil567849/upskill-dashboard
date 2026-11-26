import "server-only";
import { and, asc, eq, gte, inArray, isNull, max } from "drizzle-orm";
import { db } from "@/db";
import {
  activityEvents,
  centerMemberships,
  centers,
  coursePrerequisites,
  courseSkills,
  courses,
  enrollments,
  skills,
  studentGoals,
  students,
} from "@/db/schema";
import {
  ACTIVE_WINDOW_DAYS,
  activeDaysInWindow,
  courseStatus,
  earnedSkillIds,
  percent,
  recommendNext,
  studentStatus,
  type CourseInfo,
  type CourseStatus,
  type EnrollmentInfo,
  type Recommendation,
} from "./rules";

/** Single org today. A coach's center would come from their session. */
export const CURRENT_CENTER_SLUG = "main";

/* ---------- Shared catalog (small; loaded whole) ---------- */

export async function getCatalog() {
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
}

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

/* ---------- Student picker ---------- */

export type StudentSummary = {
  code: string;
  name: string;
  status: ReturnType<typeof studentStatus>;
  atRiskCount: number;
};

/** Students whose current center is the coach's center, at-risk first. */
export async function getStudentSummaries(now: Date): Promise<StudentSummary[]> {
  const [rows, catalog] = await Promise.all([
    db
      .select({ id: students.id, code: students.code, name: students.name })
      .from(students)
      .innerJoin(
        centerMemberships,
        and(eq(centerMemberships.studentId, students.id), isNull(centerMemberships.endedAt)),
      )
      .innerJoin(centers, eq(centers.id, centerMemberships.centerId))
      .where(eq(centers.slug, CURRENT_CENTER_SLUG))
      .orderBy(asc(students.name)),
    getCatalog(),
  ]);
  const enrolls = await getEnrollments(rows.map((r) => r.id));

  const summaries = rows.map((s) => {
    const statuses = enrolls
      .filter((e) => e.studentId === s.id)
      .map((e) => courseStatus(e, catalog.coursesById.get(e.courseId)?.totalLessons ?? 0, now));
    return {
      code: s.code,
      name: s.name,
      status: studentStatus(statuses),
      atRiskCount: statuses.filter((st) => st === "at-risk").length,
    };
  });

  const rank = { "at-risk": 0, "on-track": 1, "no-courses": 2 } as const;
  return summaries.sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name));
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

  const windowStart = new Date(now.getTime() - (ACTIVE_WINDOW_DAYS + 1) * 86_400_000);
  const [catalog, enrolls, goalRows, activityRows] = await Promise.all([
    getCatalog(),
    getEnrollments([student.id]),
    db
      .select({ skillId: studentGoals.skillId })
      .from(studentGoals)
      .where(eq(studentGoals.studentId, student.id)),
    db
      .select({ at: activityEvents.occurredAt })
      .from(activityEvents)
      .innerJoin(enrollments, eq(enrollments.id, activityEvents.enrollmentId))
      .where(and(eq(enrollments.studentId, student.id), gte(activityEvents.occurredAt, windowStart))),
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
        lastActiveAt: e.lastActivityAt ?? e.enrolledAt,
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
