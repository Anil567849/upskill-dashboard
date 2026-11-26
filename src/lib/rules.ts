/**
 * Business rules — pure functions, no DB access, `now` always passed in.
 * Every rule from the brief lives here so it is defined once and easy to test.
 */

export const SKILL_EARNED_AT = 0.8; // a skill is earned when its course is >= 80% complete
export const AT_RISK_AFTER_MS = 3 * 24 * 60 * 60 * 1000; // inactive for more than 3 days
export const ACTIVE_WINDOW_DAYS = 7;
/** Calendar days are counted in the org's time zone (seed data is IST). */
export const APP_TIME_ZONE = "Asia/Kolkata";

export type CourseInfo = {
  id: number;
  code: string;
  title: string;
  totalLessons: number;
  skillIds: number[];
  prerequisiteIds: number[];
};

export type EnrollmentInfo = {
  courseId: number;
  completedLessons: number;
  enrolledAt: Date;
  /** Latest activity event, or null if none yet. */
  lastActivityAt: Date | null;
};

export type CourseStatus = "completed" | "on-track" | "at-risk";

/* ---------- Progress ---------- */

export function progress(completedLessons: number, totalLessons: number): number {
  if (totalLessons <= 0) return 0;
  return Math.min(1, Math.max(0, completedLessons / totalLessons));
}

export const percent = (completedLessons: number, totalLessons: number) =>
  Math.round(progress(completedLessons, totalLessons) * 100);

export const isComplete = (completedLessons: number, totalLessons: number) =>
  totalLessons > 0 && completedLessons >= totalLessons;

export const earnsSkills = (completedLessons: number, totalLessons: number) =>
  progress(completedLessons, totalLessons) >= SKILL_EARNED_AT;

/* ---------- Activity / status ---------- */

export const lastActiveAt = (e: Pick<EnrollmentInfo, "enrolledAt" | "lastActivityAt">) =>
  e.lastActivityAt ?? e.enrolledAt;

export function courseStatus(
  e: Pick<EnrollmentInfo, "completedLessons" | "enrolledAt" | "lastActivityAt">,
  totalLessons: number,
  now: Date,
): CourseStatus {
  if (isComplete(e.completedLessons, totalLessons)) return "completed";
  const idleMs = now.getTime() - lastActiveAt(e).getTime();
  return idleMs > AT_RISK_AFTER_MS ? "at-risk" : "on-track";
}

/** Learner-level status: at-risk if any unfinished course is at-risk. */
export function studentStatus(statuses: CourseStatus[]): "on-track" | "at-risk" | "no-courses" {
  if (statuses.length === 0) return "no-courses";
  return statuses.includes("at-risk") ? "at-risk" : "on-track";
}

const dayKey = (d: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/** Distinct calendar days with activity among today and the previous 6 days. */
export function activeDaysInWindow(
  activity: Date[],
  now: Date,
  days = ACTIVE_WINDOW_DAYS,
  timeZone = APP_TIME_ZONE,
): number {
  const window = new Set<string>();
  for (let i = 0; i < days; i++) window.add(dayKey(new Date(now.getTime() - i * 86_400_000), timeZone));
  const active = new Set<string>();
  for (const t of activity) {
    if (t.getTime() > now.getTime()) continue;
    const key = dayKey(t, timeZone);
    if (window.has(key)) active.add(key);
  }
  return active.size;
}

/* ---------- Skills & eligibility ---------- */

export function earnedSkillIds(enrollments: EnrollmentInfo[], coursesById: Map<number, CourseInfo>): Set<number> {
  const earned = new Set<number>();
  for (const e of enrollments) {
    const course = coursesById.get(e.courseId);
    if (course && earnsSkills(e.completedLessons, course.totalLessons)) {
      course.skillIds.forEach((s) => earned.add(s));
    }
  }
  return earned;
}

export function completedCourseIds(enrollments: EnrollmentInfo[], coursesById: Map<number, CourseInfo>): Set<number> {
  const done = new Set<number>();
  for (const e of enrollments) {
    const course = coursesById.get(e.courseId);
    if (course && isComplete(e.completedLessons, course.totalLessons)) done.add(course.id);
  }
  return done;
}

/** Eligible only when every prerequisite is complete for this student. */
export const isEligible = (course: CourseInfo, completed: Set<number>) =>
  course.prerequisiteIds.every((p) => completed.has(p));

/* ---------- Recommendation ---------- */

export type Recommendation = {
  course: CourseInfo;
  reason: string;
};

type Names = { skill: (id: number) => string; course: (id: number) => string };

const list = (items: string[]) =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

/**
 * Picks one course to enroll in next. Only courses the student is not enrolled in
 * and is eligible for are considered. Ranking, highest first:
 *   1. teaches goal skills the student has not earned yet
 *   2. is a prerequisite of a course that teaches such a goal (a stepping stone)
 *   3. unlocks more courses
 *   4. teaches more new skills
 *   5. course code (stable tie-break)
 */
export function recommendNext(input: {
  courses: CourseInfo[];
  enrollments: EnrollmentInfo[];
  goalSkillIds: number[];
  names: Names;
}): Recommendation | null {
  const { courses, enrollments, goalSkillIds, names } = input;
  const byId = new Map(courses.map((c) => [c.id, c]));
  const enrolled = new Set(enrollments.map((e) => e.courseId));
  const completed = completedCourseIds(enrollments, byId);
  const earned = earnedSkillIds(enrollments, byId);
  const openGoals = new Set(goalSkillIds.filter((g) => !earned.has(g)));

  // Course -> courses that list it as a prerequisite.
  const dependents = new Map<number, CourseInfo[]>();
  for (const c of courses) {
    for (const p of c.prerequisiteIds) dependents.set(p, [...(dependents.get(p) ?? []), c]);
  }

  // Not-yet-enrolled courses that teach an open goal; and every course on the path to them.
  const goalCourses = courses.filter((c) => !enrolled.has(c.id) && c.skillIds.some((s) => openGoals.has(s)));
  const leadsToGoal = new Map<number, CourseInfo>(); // stepping stone -> goal course it leads to
  for (const goal of goalCourses) {
    const stack = [...goal.prerequisiteIds];
    const seen = new Set<number>();
    while (stack.length) {
      const id = stack.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      if (!leadsToGoal.has(id)) leadsToGoal.set(id, goal);
      stack.push(...(byId.get(id)?.prerequisiteIds ?? []));
    }
  }

  const candidates = courses
    .filter((c) => !enrolled.has(c.id) && isEligible(c, completed))
    .map((c) => ({
      course: c,
      goalHits: c.skillIds.filter((s) => openGoals.has(s)),
      leadsTo: leadsToGoal.get(c.id),
      unlocks: (dependents.get(c.id) ?? []).filter((d) => !enrolled.has(d.id)),
      newSkills: c.skillIds.filter((s) => !earned.has(s)),
    }));

  if (candidates.length === 0) return null;

  candidates.sort(
    (a, b) =>
      b.goalHits.length - a.goalHits.length ||
      Number(Boolean(b.leadsTo)) - Number(Boolean(a.leadsTo)) ||
      b.unlocks.length - a.unlocks.length ||
      b.newSkills.length - a.newSkills.length ||
      a.course.code.localeCompare(b.course.code),
  );

  const top = candidates[0];
  const prereqNote = top.course.prerequisiteIds.length
    ? ` You've completed ${list(top.course.prerequisiteIds.map(names.course))}.`
    : " No prerequisites needed.";

  let reason: string;
  if (top.goalHits.length) {
    reason = `Teaches your goal ${list(top.goalHits.map(names.skill))}.${prereqNote}`;
  } else if (top.leadsTo) {
    const goals = top.leadsTo.skillIds.filter((s) => openGoals.has(s)).map(names.skill);
    reason = `Unlocks ${top.leadsTo.title}, which teaches your goal ${list(goals)}.${prereqNote}`;
  } else {
    const parts: string[] = [];
    if (top.newSkills.length) parts.push(`Adds ${list(top.newSkills.map(names.skill))}`);
    if (top.unlocks.length) parts.push(`unlocks ${list(top.unlocks.map((u) => u.title))}`);
    const goalInProgress = [...openGoals].some((g) =>
      [...enrolled].some((id) => byId.get(id)?.skillIds.includes(g)),
    );
    const lead =
      goalSkillIds.length === 0
        ? "No goals set yet."
        : openGoals.size === 0
          ? "You've earned all your goal skills."
          : goalInProgress
            ? "Your goal courses are already in progress."
            : "No open course teaches your goals yet.";
    reason = `${lead} ${parts.length ? `${parts.join(", and ")}.` : ""}${prereqNote}`.replace(/\s+/g, " ").trim();
  }

  return { course: top.course, reason };
}
