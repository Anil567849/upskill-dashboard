import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// See docs/db-design.md for the model and the reasoning behind it.

const id = () => integer("id").primaryKey().generatedAlwaysAsIdentity();
const tstz = (name: string) => timestamp(name, { withTimezone: true });

/* ---------- Shared catalog (same for all centers) ---------- */

export const skills = pgTable("skills", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
});

export const courses = pgTable(
  "courses",
  {
    id: id(),
    code: text("code").notNull().unique(),
    title: text("title").notNull(),
    totalLessons: integer("total_lessons").notNull(),
  },
  (t) => [check("courses_total_lessons_positive", sql`${t.totalLessons} > 0`)],
);

export const courseSkills = pgTable(
  "course_skills",
  {
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    skillId: integer("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "restrict" }),
  },
  (t) => [primaryKey({ columns: [t.courseId, t.skillId] }), index("course_skills_skill_idx").on(t.skillId)],
);

export const coursePrerequisites = pgTable(
  "course_prerequisites",
  {
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    prerequisiteCourseId: integer("prerequisite_course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
  },
  (t) => [
    primaryKey({ columns: [t.courseId, t.prerequisiteCourseId] }),
    check("course_prerequisites_no_self", sql`${t.courseId} <> ${t.prerequisiteCourseId}`),
  ],
);

/* ---------- Per-center ---------- */

export const centers = pgTable("centers", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
});

export const coaches = pgTable(
  "coaches",
  {
    id: id(),
    centerId: integer("center_id")
      .notNull()
      .references(() => centers.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
  },
  (t) => [index("coaches_center_idx").on(t.centerId)],
);

/* ---------- Learners (follow the learner across centers) ---------- */

export const students = pgTable("students", {
  id: id(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
});

export const centerMemberships = pgTable(
  "center_memberships",
  {
    id: id(),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    centerId: integer("center_id")
      .notNull()
      .references(() => centers.id, { onDelete: "restrict" }),
    startedAt: tstz("started_at").notNull().defaultNow(),
    endedAt: tstz("ended_at"),
  },
  (t) => [
    // Only one current center per learner.
    uniqueIndex("center_memberships_one_current")
      .on(t.studentId)
      .where(sql`${t.endedAt} IS NULL`),
    index("center_memberships_center_idx").on(t.centerId),
    check("center_memberships_dates", sql`${t.endedAt} IS NULL OR ${t.endedAt} >= ${t.startedAt}`),
  ],
);

export const studentGoals = pgTable(
  "student_goals",
  {
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    skillId: integer("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "restrict" }),
  },
  (t) => [primaryKey({ columns: [t.studentId, t.skillId] })],
);

export const enrollments = pgTable(
  "enrollments",
  {
    id: id(),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    enrolledAt: tstz("enrolled_at").notNull().defaultNow(),
    completedLessons: integer("completed_lessons").notNull().default(0),
  },
  (t) => [
    uniqueIndex("enrollments_student_course_unique").on(t.studentId, t.courseId),
    index("enrollments_course_idx").on(t.courseId),
    check("enrollments_completed_non_negative", sql`${t.completedLessons} >= 0`),
  ],
);

export const activityEvents = pgTable(
  "activity_events",
  {
    id: id(),
    enrollmentId: integer("enrollment_id")
      .notNull()
      .references(() => enrollments.id, { onDelete: "cascade" }),
    occurredAt: tstz("occurred_at").notNull(),
  },
  (t) => [index("activity_events_enrollment_time_idx").on(t.enrollmentId, t.occurredAt)],
);
