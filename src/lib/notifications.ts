/**
 * Notification rules — pure functions (no DB, `now` passed in).
 * Messages go to the learner's in-app inbox (by student id), so every learner is
 * reachable. The only reason to skip someone is the cooldown.
 */

export const NOTIFICATION_KINDS = ["at_risk_nudge", "recommendation"] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** Don't send the same kind of message to the same learner twice within this window. */
export const COOLDOWN_MS = 24 * 60 * 60 * 1000;

export const KIND_LABEL: Record<NotificationKind, string> = {
  at_risk_nudge: "At-risk nudge",
  recommendation: "Recommended course",
};

export const isNotificationKind = (v: unknown): v is NotificationKind =>
  typeof v === "string" && (NOTIFICATION_KINDS as readonly string[]).includes(v);

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
const dayWord = (n: number) => (n === 1 ? "1 day" : `${n} days`);

export function atRiskMessage(input: {
  name: string;
  courseTitle: string;
  daysIdle: number;
  percent: number;
  otherAtRisk: number;
}): string {
  const more = input.otherAtRisk > 0 ? ` (and ${input.otherAtRisk} more course${input.otherAtRisk > 1 ? "s" : ""})` : "";
  return (
    `Hi ${firstName(input.name)}, it's been ${dayWord(input.daysIdle)} since you opened ${input.courseTitle}${more}. ` +
    `You're ${input.percent}% in. One short lesson today gets you back on track.`
  );
}

export function recommendationMessage(input: { name: string; courseTitle: string; reason: string }): string {
  return `Hi ${firstName(input.name)}, your next course: ${input.courseTitle}. ${input.reason} Tap to enroll.`;
}

/* ---------- Planning a bulk send ---------- */

export function sinceLabel(then: Date, now: Date): string {
  const mins = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  return `${Math.floor(mins / 60)}h ago`;
}

export type Candidate = {
  studentId: number;
  code: string;
  name: string;
  courseId: number | null;
  message: string;
};

export type SkippedSend = Candidate & { detail: string };

/** Splits candidates into who gets the message now and who is still cooling down. */
export function planSends(
  candidates: Candidate[],
  lastSentAt: Map<number, Date>,
  now: Date,
): { send: Candidate[]; skipped: SkippedSend[] } {
  const send: Candidate[] = [];
  const skipped: SkippedSend[] = [];

  for (const c of candidates) {
    const last = lastSentAt.get(c.studentId);
    if (last && now.getTime() - last.getTime() < COOLDOWN_MS) {
      skipped.push({ ...c, detail: `Already sent ${sinceLabel(last, now)}` });
    } else {
      send.push(c);
    }
  }
  return { send, skipped };
}
