"use server";

import { refresh } from "next/cache";
import { db } from "@/db";
import { enrollments, notifications } from "@/db/schema";
import { isNotificationKind } from "@/lib/notifications";
import { requireCoach } from "@/lib/auth/session";
import { getEnrollContext, getNotificationPlan } from "@/lib/queries";
import { completedCourseIds, isEligible } from "@/lib/rules";

export type EnrollResult = { ok: true; message: string } | { ok: false; error: string };

/**
 * Enrolls a student in a course. Re-checks every rule on the server — the
 * button can be bypassed with a direct POST, so the UI is never trusted.
 * Only students currently in the signed-in coach's center can be enrolled.
 */
export async function enrollAction(studentCode: string, courseCode: string): Promise<EnrollResult> {
  if (typeof studentCode !== "string" || typeof courseCode !== "string") {
    return { ok: false, error: "Invalid request." };
  }
  // Outside try/catch: a signed-out caller is redirected to /login, not shown a generic error.
  await requireCoach();

  try {
    const ctx = await getEnrollContext(studentCode, courseCode);
    if (!ctx) return { ok: false, error: "Student not found in this center." };
    const { student, course, catalog, enrolls } = ctx;
    if (!course) return { ok: false, error: "Course not found." };

    if (enrolls.some((e) => e.courseId === course.id)) {
      return { ok: false, error: `${student.name} is already enrolled in ${course.title}.` };
    }
    const completed = completedCourseIds(enrolls, catalog.coursesById);
    if (!isEligible(course, completed)) {
      const missing = course.prerequisiteIds.filter((p) => !completed.has(p)).map(catalog.names.course);
      return { ok: false, error: `Finish ${missing.join(", ")} first.` };
    }

    const inserted = await db
      .insert(enrollments)
      .values({ studentId: student.id, courseId: course.id })
      .onConflictDoNothing()
      .returning({ id: enrollments.id });
    if (inserted.length === 0) {
      return { ok: false, error: `${student.name} is already enrolled in ${course.title}.` };
    }

    refresh();
    return { ok: true, message: `Enrolled ${student.name} in ${course.title}.` };
  } catch (err) {
    console.error("enrollAction failed", err);
    return { ok: false, error: "Could not enroll right now. Please try again." };
  }
}

/* ---------- Notifications ---------- */

export type SendResult = { ok: true; sent: number; skipped: number } | { ok: false; error: string };

/**
 * Bulk-sends one kind of in-app notification to everyone the preview lists.
 * The plan is rebuilt here (never taken from the client), so the cooldown
 * always applies. Inserting the rows is the delivery: each learner's app
 * reads its inbox by student id.
 */
export async function sendNotificationsAction(kind: string): Promise<SendResult> {
  if (!isNotificationKind(kind)) return { ok: false, error: "Unknown notification type." };
  const coach = await requireCoach(); // outside try/catch so the /login redirect isn't swallowed
  try {
    const { send, skipped } = await getNotificationPlan(kind, new Date());
    if (send.length === 0) return { ok: true, sent: 0, skipped: skipped.length };

    await db.insert(notifications).values(
      send.map((s) => ({
        studentId: s.studentId,
        coachId: coach.id,
        courseId: s.courseId,
        type: kind,
        message: s.message,
      })),
    );

    refresh();
    return { ok: true, sent: send.length, skipped: skipped.length };
  } catch (err) {
    console.error("sendNotificationsAction failed", err);
    return { ok: false, error: "Could not send right now. Please try again." };
  }
}
