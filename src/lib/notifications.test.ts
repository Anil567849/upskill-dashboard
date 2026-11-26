import { describe, expect, it } from "vitest";
import {
  atRiskMessage,
  COOLDOWN_MS,
  isNotificationKind,
  planSends,
  recommendationMessage,
  sinceLabel,
  type Candidate,
} from "./notifications";

const NOW = new Date("2026-11-26T12:00:00+05:30");
const ago = (ms: number) => new Date(NOW.getTime() - ms);

const cand = (id: number): Candidate => ({ studentId: id, code: `s${id}`, name: `Student ${id}`, courseId: 1, message: "hi" });

describe("planSends", () => {
  it("sends to everyone never messaged before", () => {
    const { send, skipped } = planSends([cand(1), cand(2)], new Map(), NOW);
    expect(send.map((s) => s.code)).toEqual(["s1", "s2"]);
    expect(skipped).toEqual([]);
  });

  it("skips learners messaged within the cooldown, sends again after it", () => {
    const last = new Map([
      [1, ago(COOLDOWN_MS - 1)], // still cooling down
      [2, ago(COOLDOWN_MS)], // exactly 24h -> allowed
    ]);
    const { send, skipped } = planSends([cand(1), cand(2)], last, NOW);
    expect(send.map((s) => s.code)).toEqual(["s2"]);
    expect(skipped).toEqual([{ ...cand(1), detail: "Already sent 23h ago" }]);
  });
});

describe("messages", () => {
  it("at-risk nudge uses first name, days idle, progress", () => {
    const m = atRiskMessage({ name: "Rohan Mehta", courseTitle: "Building Dashboards", daysIdle: 7, percent: 25, otherAtRisk: 0 });
    expect(m).toBe(
      "Hi Rohan, it's been 7 days since you opened Building Dashboards. You're 25% in. One short lesson today gets you back on track.",
    );
  });

  it("mentions other stalled courses and singular day", () => {
    const m = atRiskMessage({ name: "Aisha", courseTitle: "React Basics", daysIdle: 1, percent: 10, otherAtRisk: 2 });
    expect(m).toContain("1 day since");
    expect(m).toContain("(and 2 more courses)");
  });

  it("recommendation carries the course and reason", () => {
    const m = recommendationMessage({ name: "Aisha Rahman", courseTitle: "SQL Fundamentals", reason: "Adds SQL." });
    expect(m).toBe("Hi Aisha, your next course: SQL Fundamentals. Adds SQL. Tap to enroll.");
  });
});

describe("helpers", () => {
  it("sinceLabel", () => {
    expect(sinceLabel(ago(10_000), NOW)).toBe("just now");
    expect(sinceLabel(ago(5 * 60_000), NOW)).toBe("5 min ago");
    expect(sinceLabel(ago(3 * 3_600_000), NOW)).toBe("3h ago");
  });

  it("isNotificationKind rejects unknown input", () => {
    expect(isNotificationKind("at_risk_nudge")).toBe(true);
    expect(isNotificationKind("spam")).toBe(false);
    expect(isNotificationKind(undefined)).toBe(false);
  });
});
