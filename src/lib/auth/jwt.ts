import { jwtVerify, SignJWT } from "jose";

/** Edge-safe (no Node APIs) so proxy.ts can use it too. */

export const SESSION_COOKIE = "upskill_session";
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export type SessionClaims = { coachId: number; centerId: number };

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be set (32+ characters). See .env.example.");
  return new TextEncoder().encode(s);
}

export async function signSession(claims: SessionClaims): Promise<string> {
  return new SignJWT({ cid: claims.centerId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(claims.coachId))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secret());
}

/** Returns the claims, or null if the token is missing, tampered with or expired. */
export async function verifySession(token: string | undefined): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    const coachId = Number(payload.sub);
    const centerId = Number(payload.cid);
    if (!Number.isInteger(coachId) || !Number.isInteger(centerId)) return null;
    return { coachId, centerId };
  } catch {
    return null;
  }
}
