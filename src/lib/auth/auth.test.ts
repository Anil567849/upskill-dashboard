import { beforeAll, describe, expect, it } from "vitest";
import { SignJWT } from "jose";
import { DUMMY_HASH, hashPassword, verifyPassword } from "./password";
import { signSession, verifySession } from "./jwt";

const SECRET = "test-secret-that-is-definitely-longer-than-32-chars";
beforeAll(() => {
  process.env.AUTH_SECRET = SECRET;
});

describe("password hashing", () => {
  it("verifies the right password and rejects a wrong one", async () => {
    const hash = await hashPassword("Coach@123");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(hash).not.toContain("Coach@123");
    expect(await verifyPassword("Coach@123", hash)).toBe(true);
    expect(await verifyPassword("coach@123", hash)).toBe(false);
  });

  it("salts: same password, different hashes", async () => {
    expect(await hashPassword("x")).not.toBe(await hashPassword("x"));
  });

  it("never verifies the dummy hash or a malformed one", async () => {
    expect(await verifyPassword("", DUMMY_HASH)).toBe(false);
    expect(await verifyPassword("anything", "!")).toBe(false);
  });
});

describe("session JWT", () => {
  it("round-trips coach and center ids", async () => {
    const token = await signSession({ coachId: 7, centerId: 3 });
    expect(await verifySession(token)).toEqual({ coachId: 7, centerId: 3 });
  });

  it("rejects missing, tampered and wrongly-signed tokens", async () => {
    const token = await signSession({ coachId: 7, centerId: 3 });
    const [h, p, s] = token.split(".");
    const forgedPayload = Buffer.from(JSON.stringify({ sub: "1", cid: 1 })).toString("base64url");
    expect(await verifySession(undefined)).toBeNull();
    expect(await verifySession(`${h}.${forgedPayload}.${s}`)).toBeNull();
    expect(await verifySession(`${h}.${p}.${s.slice(0, -2)}xx`)).toBeNull();
    const otherKey = await new SignJWT({ cid: 3 })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("7")
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("another-secret-that-is-also-32-chars-long!!"));
    expect(await verifySession(otherKey)).toBeNull();
  });

  it("rejects an expired token", async () => {
    const expired = await new SignJWT({ cid: 3 })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("7")
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(SECRET));
    expect(await verifySession(expired)).toBeNull();
  });
});
