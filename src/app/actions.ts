"use server";

import { refresh } from "next/cache";
import { db } from "@/db";
import { enrollments } from "@/db/schema";
import { getEnrollContext } from "@/lib/queries";
import { completedCourseIds, isEligible } from "@/lib/rules";

export type EnrollResult = { ok: true; message: string } | { ok: false; error: string };

/**
 * Enrolls a student in a course. Re-checks every rule on the server — the
 * button can be bypassed with a direct POST, so the UI is never trusted.
 * (No auth in this demo; a real app would also check the coach's center here.)
 */
export async function enrollAction(studentCode: string, courseCode: string): Promise<EnrollResult> {
  if (typeof studentCode !== "string" || typeof courseCode !== "string") {
    return { ok: false, error: "Invalid request." };
  }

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
