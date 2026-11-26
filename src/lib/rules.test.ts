import { describe, expect, it } from "vitest";
import {
  activeDaysInWindow,
  courseStatus,
  earnedSkillIds,
  earnsSkills,
  isComplete,
  isEligible,
  completedCourseIds,
  percent,
  recommendNext,
  studentStatus,
  type CourseInfo,
  type EnrollmentInfo,
} from "./rules";

const DAY = 86_400_000;
const NOW = new Date("2026-11-26T12:00:00+05:30");
const ago = (ms: number) => new Date(NOW.getTime() - ms);

/* Same shape as the seed catalog: skills are numbered ids. */
const S = { html: 1, css: 2, frontend: 3, javascript: 4, react: 5, sql: 6, data: 7, dashboards: 8, research: 9, product: 10 };
const C = {
  web: { id: 1, code: "c1", title: "Web Foundations", totalLessons: 12, skillIds: [S.html, S.css, S.frontend], prerequisiteIds: [] },
  js: { id: 2, code: "c2", title: "JavaScript Essentials", totalLessons: 12, skillIds: [S.javascript, S.frontend], prerequisiteIds: [1] },
  react: { id: 3, code: "c3", title: "React Basics", totalLessons: 16, skillIds: [S.react, S.frontend], prerequisiteIds: [2] },
  sql: { id: 4, code: "c4", title: "SQL Fundamentals", totalLessons: 10, skillIds: [S.sql, S.data], prerequisiteIds: [] },
  dash: { id: 5, code: "c5", title: "Building Dashboards", totalLessons: 12, skillIds: [S.dashboards, S.sql], prerequisiteIds: [4] },
  ux: { id: 6, code: "c6", title: "User Research 101", totalLessons: 10, skillIds: [S.research, S.product], prerequisiteIds: [] },
} satisfies Record<string, CourseInfo>;
const COURSES: CourseInfo[] = Object.values(C);
const BY_ID = new Map(COURSES.map((c) => [c.id, c]));
const names = {
  skill: (id: number) => Object.entries(S).find(([, v]) => v === id)![0],
  course: (id: number) => BY_ID.get(id)!.title,
};

const enr = (course: CourseInfo, completedLessons: number, lastActivityAt: Date | null = NOW): EnrollmentInfo => ({
  courseId: course.id,
  completedLessons,
  enrolledAt: ago(30 * DAY),
  lastActivityAt,
});

/* ---------------------------------------------------------------- */

describe("progress", () => {
  it("rounds percent and clamps to 0..100", () => {
    expect(percent(10, 12)).toBe(83);
    expect(percent(15, 12)).toBe(100);
    expect(percent(-1, 12)).toBe(0);
    expect(percent(3, 0)).toBe(0);
  });

  it("is complete only at 100%", () => {
    expect(isComplete(12, 12)).toBe(true);
    expect(isComplete(11, 12)).toBe(false);
  });
});

describe("skill earned at 80%", () => {
  it("79% does not earn, 80% does", () => {
    expect(earnsSkills(79, 100)).toBe(false);
    expect(earnsSkills(80, 100)).toBe(true);
    expect(earnsSkills(8, 10)).toBe(true);
  });

  it("collects skills from every course >= 80%", () => {
    const earned = earnedSkillIds([enr(C.web, 12), enr(C.js, 10), enr(C.react, 4)], BY_ID);
    expect([...earned].sort((a, b) => a - b)).toEqual([S.html, S.css, S.frontend, S.javascript]);
  });
});

describe("at-risk = inactive for more than 3 days", () => {
  it("exactly 3 days is still on-track", () => {
    expect(courseStatus(enr(C.react, 4, ago(3 * DAY)), 16, NOW)).toBe("on-track");
  });

  it("3 days + 1ms is at-risk", () => {
    expect(courseStatus(enr(C.react, 4, ago(3 * DAY + 1)), 16, NOW)).toBe("at-risk");
  });

  it("a completed course is never at-risk", () => {
    expect(courseStatus(enr(C.web, 12, ago(40 * DAY)), 12, NOW)).toBe("completed");
  });

  it("falls back to enrolled date when there is no activity", () => {
    const fresh = { courseId: C.sql.id, completedLessons: 0, enrolledAt: ago(DAY), lastActivityAt: null };
    const stale = { ...fresh, enrolledAt: ago(4 * DAY) };
    expect(courseStatus(fresh, 10, NOW)).toBe("on-track");
    expect(courseStatus(stale, 10, NOW)).toBe("at-risk");
  });

  it("a learner is at-risk if any unfinished course is", () => {
    expect(studentStatus(["completed", "on-track"])).toBe("on-track");
    expect(studentStatus(["on-track", "at-risk"])).toBe("at-risk");
    expect(studentStatus([])).toBe("no-courses");
  });
});

describe("active days in the last 7", () => {
  it("counts distinct calendar days, not events", () => {
    expect(activeDaysInWindow([ago(1000), ago(2000), ago(DAY)], NOW)).toBe(2);
  });

  it("includes 6 days ago and excludes 7 days ago", () => {
    expect(activeDaysInWindow([ago(6 * DAY)], NOW)).toBe(1);
    expect(activeDaysInWindow([ago(7 * DAY)], NOW)).toBe(0);
  });

  it("buckets days in IST, not UTC", () => {
    // 19:00 UTC on the 25th is 00:30 IST on the 26th -> same day as NOW
    expect(activeDaysInWindow([new Date("2026-11-25T19:00:00Z"), NOW], NOW)).toBe(1);
  });

  it("ignores future events and empty input", () => {
    expect(activeDaysInWindow([new Date(NOW.getTime() + DAY)], NOW)).toBe(0);
    expect(activeDaysInWindow([], NOW)).toBe(0);
  });
});

describe("eligibility = all prerequisites complete", () => {
  it("no prerequisites -> eligible", () => {
    expect(isEligible(C.sql, new Set())).toBe(true);
  });

  it("prerequisite at 83% (skill earned, not complete) -> not eligible", () => {
    const done = completedCourseIds([enr(C.web, 12), enr(C.js, 10)], BY_ID);
    expect(isEligible(C.js, done)).toBe(true);
    expect(isEligible(C.react, done)).toBe(false);
  });

  it("partial prerequisites -> not eligible", () => {
    const multi: CourseInfo = { ...C.dash, id: 99, prerequisiteIds: [C.sql.id, C.web.id] };
    const done = completedCourseIds([enr(C.sql, 10)], BY_ID);
    expect(isEligible(multi, done)).toBe(false);
  });
});

describe("recommendNext", () => {
  const rec = (enrollments: EnrollmentInfo[], goalSkillIds: number[], courses = COURSES) =>
    recommendNext({ courses, enrollments, goalSkillIds, names });

  it("prefers a course that teaches an open goal", () => {
    const r = rec([enr(C.web, 12), enr(C.js, 12)], [S.react]);
    expect(r?.course.code).toBe("c3");
    expect(r?.reason).toContain("Teaches your goal react");
    expect(r?.reason).toContain("JavaScript Essentials");
  });

  it("never recommends an ineligible course, even if it matches the goal", () => {
    // Goal is react but JS is only 83% -> React Basics is locked
    const r = rec([enr(C.web, 12), enr(C.js, 10)], [S.react]);
    expect(r?.course.code).not.toBe("c3");
  });

  it("recommends a stepping stone toward a locked goal course", () => {
    const r = rec([], [S.dashboards]);
    expect(r?.course.code).toBe("c4");
    expect(r?.reason).toContain("Unlocks Building Dashboards");
  });

  it("never recommends a course already enrolled in", () => {
    const r = rec([enr(C.ux, 5)], [S.product]);
    expect(r?.course.code).not.toBe("c6");
  });

  it("does not count goals already earned", () => {
    // sql is earned, so SQL-teaching courses get no goal credit
    const r = rec([enr(C.sql, 10)], [S.sql]);
    expect(r?.reason).toContain("You've earned all your goal skills");
  });

  it("falls back to unlocks + new skills when no goal course is open (seed: Aisha)", () => {
    const r = rec([enr(C.web, 12), enr(C.js, 10), enr(C.react, 4)], [S.react, S.frontend]);
    expect(r?.course.code).toBe("c4");
    expect(r?.reason).toContain("already in progress");
    expect(r?.reason).toContain("unlocks Building Dashboards");
  });

  it("handles a learner with no goals", () => {
    expect(rec([], [])?.reason).toContain("No goals set yet");
  });

  it("returns null when nothing is eligible", () => {
    expect(rec([], [], [C.js, C.react])).toBeNull();
  });
});
