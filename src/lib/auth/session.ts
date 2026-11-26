import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { centers, coaches } from "@/db/schema";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession, verifySession } from "./jwt";

export type Coach = { id: number; name: string; email: string; centerId: number; centerName: string };

export async function createSession(coachId: number, centerId: number) {
  const token = await signSession({ coachId, centerId });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function deleteSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/**
 * Data Access Layer entry point. Verifies the JWT, then loads the coach from the
 * DB, so a deleted coach or a center change takes effect at once rather than at
 * token expiry. The center always comes from the DB, never from the token.
 * Returns null when signed out. Cached per request.
 */
export const getCoach = cache(async (): Promise<Coach | null> => {
  const claims = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!claims) return null;
  const [row] = await db
    .select({
      id: coaches.id,
      name: coaches.name,
      email: coaches.email,
      centerId: coaches.centerId,
      centerName: centers.name,
    })
    .from(coaches)
    .innerJoin(centers, eq(centers.id, coaches.centerId))
    .where(eq(coaches.id, claims.coachId))
    .limit(1);
  return row ?? null;
});

/** Like getCoach, but sends signed-out visitors to /login. Use in data reads and actions. */
export async function requireCoach(): Promise<Coach> {
  const coach = await getCoach();
  if (!coach) redirect("/login");
  return coach;
}
