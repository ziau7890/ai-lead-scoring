import { describe, expect, it } from "vitest";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

describe("createRateLimiter", () => {
  it("allows up to the limit per window, then blocks", () => {
    const check = createRateLimiter({ limit: 2, windowMs: 60_000 });
    const t = 1_000_000;
    expect(check("a", t).ok).toBe(true);
    expect(check("a", t).ok).toBe(true);
    const blocked = check("a", t + 1000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(59);
    expect(check("b", t).ok).toBe(true); // keys are independent
    expect(check("a", t + 60_000).ok).toBe(true); // new window
  });

  it("bounds memory", () => {
    const check = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 3 });
    for (const k of ["a", "b", "c", "d"]) check(k, 0);
    expect(check("a", 1).ok).toBe(true); // "a" was evicted, so it starts fresh
  });
});

describe("clientIp", () => {
  it("uses the first x-forwarded-for entry", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(clientIp(new Headers({ "x-real-ip": "5.6.7.8" }))).toBe("5.6.7.8");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});
