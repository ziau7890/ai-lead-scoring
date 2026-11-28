import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/auth/login/route";
import { verifySessionToken } from "@/lib/auth/session";
import { limiters } from "@/lib/limiters";

const SECRET = "x".repeat(40);

function login(password: unknown) {
  return POST(
    new NextRequest("http://app.test/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "9.9.9.9" },
      body: JSON.stringify({ password }),
    }),
  );
}

beforeEach(() => {
  vi.stubEnv("APP_PASSWORD", "a-long-password");
  vi.stubEnv("SESSION_SECRET", SECRET);
  vi.stubEnv("RATE_LIMIT_LOGIN_PER_MINUTE", "3");
  limiters.reset();
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/auth/login", () => {
  it("sets an httpOnly session cookie on the right password", async () => {
    const res = await login("a-long-password");
    expect(res.status).toBe(200);
    const cookie = res.cookies.get("ls_session");
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("lax");
    expect(await verifySessionToken(cookie?.value, SECRET)).toBe(true);
  });

  it("rejects a wrong password", async () => {
    const res = await login("nope");
    expect(res.status).toBe(401);
    expect(res.cookies.get("ls_session")).toBeUndefined();
  });

  it("rate limits repeated attempts", async () => {
    for (let i = 0; i < 3; i++) await login("nope");
    const res = await login("a-long-password");
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
  });
});
