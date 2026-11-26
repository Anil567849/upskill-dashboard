/**
 * Seeds the database from /json. Safe to re-run: it wipes all tables first.
 *
 * Seed dates are old (latest activity 2026-10-05), so every timestamp is shifted
 * forward by the same number of days until the latest activity lands on today.
 * Shift is in whole days, so gaps between dates stay exactly as in the JSON. See docs/db-design.md.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { db } from "../src/db";
import { hashPassword } from "../src/lib/auth/password";
import {
  activityEvents,
  centerMemberships,
  centers,
  coaches,
  coursePrerequisites,
  courseSkills,
  courses,
  enrollments,
  skills,
  studentGoals,
  students,
} from "../src/db/schema";

type CourseJson = { id: string; title: string; skillsTaught: string[]; prerequisites: string[] };
type StudentJson = { id: string; name: string; goals: string[] };
type EnrollmentJson = { studentId: string; courseId: string; enrolledAt: string };
type ProgressJson = {
  studentId: string;
  courseId: string;
  completedLessons: number;
  totalLessons: number;
  lastActiveAt: string;
};

const read = <T>(file: string): T =>
  JSON.parse(readFileSync(join(process.cwd(), "json", file), "utf8")) as T;

const SKILL_NAMES: Record<string, string> = {
  html: "HTML",
  css: "CSS",
  sql: "SQL",
  javascript: "JavaScript",
};
const skillName = (slug: string) =>
  SKILL_NAMES[slug] ?? slug.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

/** Demo login. Override with SEED_COACH_EMAIL / SEED_COACH_PASSWORD. */
export const DEMO_COACH = {
  name: "Demo Coach",
  email: (process.env.SEED_COACH_EMAIL ?? "coach@upskill.dev").toLowerCase(),
  password: process.env.SEED_COACH_PASSWORD ?? "Coach@123",
};

function must<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message);
  return value;
}

async function main() {
  const courseRows = read<CourseJson[]>("courses.json");
  const studentRows = read<StudentJson[]>("students.json");
  const enrollmentRows = read<EnrollmentJson[]>("enrollments.json");
  const progressRows = read<ProgressJson[]>("progress.json");

  // ---- Validate the input before touching the DB ----
  const totalLessonsByCourse = new Map<string, number>();
  for (const p of progressRows) {
    const known = totalLessonsByCourse.get(p.courseId);
    if (known !== undefined && known !== p.totalLessons) {
      throw new Error(`Course ${p.courseId} has conflicting totalLessons (${known} vs ${p.totalLessons})`);
    }
    if (p.completedLessons < 0 || p.completedLessons > p.totalLessons) {
      throw new Error(`Bad progress for ${p.studentId}/${p.courseId}`);
    }
    totalLessonsByCourse.set(p.courseId, p.totalLessons);
  }

  // ---- Date shift: move everything forward by whole days so the latest activity
  // lands today (or yesterday, if its time of day hasn't come yet). Whole days keep
  // each event on the same relative calendar day, so "active days" stays correct.
  const DAY_MS = 86_400_000;
  const latest = Math.max(...progressRows.map((p) => Date.parse(p.lastActiveAt)));
  const offsetMs = Math.floor((Date.now() - latest) / DAY_MS) * DAY_MS;
  const shift = (iso: string) => new Date(Date.parse(iso) + offsetMs);

  // ---- Reset ----
  await db.execute(sql`
    TRUNCATE notifications, activity_events, enrollments, student_goals, center_memberships, students,
             coaches, centers, course_prerequisites, course_skills, courses, skills
    RESTART IDENTITY CASCADE
  `);

  // ---- Center + coach (single org today) ----
  const [center] = await db
    .insert(centers)
    .values({ slug: "main", name: "Main Center" })
    .returning({ id: centers.id });
  await db.insert(coaches).values({
    centerId: center.id,
    name: DEMO_COACH.name,
    email: DEMO_COACH.email,
    passwordHash: await hashPassword(DEMO_COACH.password),
  });

  // ---- Skills (unique set from courses + goals) ----
  const skillSlugs = [...new Set([...courseRows.flatMap((c) => c.skillsTaught), ...studentRows.flatMap((s) => s.goals)])];
  const insertedSkills = await db
    .insert(skills)
    .values(skillSlugs.map((slug) => ({ slug, name: skillName(slug) })))
    .returning({ id: skills.id, slug: skills.slug });
  const skillId = new Map(insertedSkills.map((s) => [s.slug, s.id]));

  // ---- Courses ----
  const insertedCourses = await db
    .insert(courses)
    .values(
      courseRows.map((c) => ({
        code: c.id,
        title: c.title,
        totalLessons: must(totalLessonsByCourse.get(c.id), `No totalLessons for ${c.id}`),
      })),
    )
    .returning({ id: courses.id, code: courses.code });
  const courseId = new Map(insertedCourses.map((c) => [c.code, c.id]));

  await db.insert(courseSkills).values(
    courseRows.flatMap((c) =>
      c.skillsTaught.map((slug) => ({ courseId: courseId.get(c.id)!, skillId: skillId.get(slug)! })),
    ),
  );

  const prereqs = courseRows.flatMap((c) =>
    c.prerequisites.map((p) => ({
      courseId: courseId.get(c.id)!,
      prerequisiteCourseId: must(courseId.get(p), `Unknown prerequisite ${p} on ${c.id}`),
    })),
  );
  if (prereqs.length) await db.insert(coursePrerequisites).values(prereqs);

  // ---- Students, memberships, goals ----
  const insertedStudents = await db
    .insert(students)
    .values(studentRows.map((s) => ({ code: s.id, name: s.name })))
    .returning({ id: students.id, code: students.code });
  const studentId = new Map(insertedStudents.map((s) => [s.code, s.id]));

  const firstEnrollment = (code: string) =>
    Math.min(...enrollmentRows.filter((e) => e.studentId === code).map((e) => Date.parse(e.enrolledAt)));
  await db.insert(centerMemberships).values(
    studentRows.map((s) => {
      const first = firstEnrollment(s.id);
      return {
        studentId: studentId.get(s.id)!,
        centerId: center.id,
        startedAt: Number.isFinite(first) ? new Date(first + offsetMs) : new Date(),
      };
    }),
  );

  await db.insert(studentGoals).values(
    studentRows.flatMap((s) => s.goals.map((g) => ({ studentId: studentId.get(s.id)!, skillId: skillId.get(g)! }))),
  );

  // ---- Enrollments + progress + activity ----
  const progressByKey = new Map(progressRows.map((p) => [`${p.studentId}:${p.courseId}`, p]));
  for (const e of enrollmentRows) {
    const p = progressByKey.get(`${e.studentId}:${e.courseId}`);
    const [enrollment] = await db
      .insert(enrollments)
      .values({
        studentId: must(studentId.get(e.studentId), `Unknown student ${e.studentId}`),
        courseId: must(courseId.get(e.courseId), `Unknown course ${e.courseId}`),
        enrolledAt: shift(e.enrolledAt),
        completedLessons: p?.completedLessons ?? 0,
      })
      .returning({ id: enrollments.id });
    if (p) await db.insert(activityEvents).values({ enrollmentId: enrollment.id, occurredAt: shift(p.lastActiveAt) });
  }

  console.log(
    `Seeded: ${insertedSkills.length} skills, ${insertedCourses.length} courses, ` +
      `${insertedStudents.length} students, ${enrollmentRows.length} enrollments. ` +
      `Dates shifted by ${offsetMs / DAY_MS} days.\n` +
      `Coach login: ${DEMO_COACH.email} / ${DEMO_COACH.password}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
