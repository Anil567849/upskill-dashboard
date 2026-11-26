"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { coaches } from "@/db/schema";
import { DUMMY_HASH, verifyPassword } from "@/lib/auth/password";
import { createSession, deleteSession } from "@/lib/auth/session";

export type LoginState = { error?: string; email?: string } | undefined;

/** Only allow same-site paths like "/students?x=1" (blocks "//evil.com" and full URLs). */
function safeNext(raw: FormDataEntryValue | null): string {
  const next = typeof raw === "string" ? raw : "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) return { error: "Enter your email and password.", email };
  if (email.length > 254 || password.length > 200) return { error: "Invalid email or password.", email };

  const [coach] = await db
    .select({ id: coaches.id, centerId: coaches.centerId, passwordHash: coaches.passwordHash })
    .from(coaches)
    .where(eq(coaches.email, email))
    .limit(1);

  // Always run one hash check so response time doesn't reveal whether the email exists.
  const ok = await verifyPassword(password, coach?.passwordHash ?? DUMMY_HASH);
  if (!coach || !ok) return { error: "Invalid email or password.", email };

  await createSession(coach.id, coach.centerId);
  redirect(safeNext(formData.get("next")));
}

export async function logoutAction() {
  await deleteSession();
  redirect("/login");
}
