import { describe, expect, it } from "vitest";
import { getAuthConfig } from "@/lib/auth/config";

const good = { APP_PASSWORD: "a-long-password", SESSION_SECRET: "x".repeat(32) };

describe("getAuthConfig", () => {
  it("is enabled with a password and secret", () => {
    const c = getAuthConfig({ ...good, NODE_ENV: "production" });
    expect(c.mode).toBe("enabled");
    if (c.mode === "enabled") expect(c.secureCookies).toBe(true);
  });

  it("fails closed when the password or secret is missing", () => {
    expect(getAuthConfig({ NODE_ENV: "production" }).mode).toBe("misconfigured");
    expect(getAuthConfig({ APP_PASSWORD: good.APP_PASSWORD }).mode).toBe("misconfigured");
  });

  it("rejects weak values", () => {
    expect(getAuthConfig({ ...good, APP_PASSWORD: "short" }).mode).toBe("misconfigured");
    expect(getAuthConfig({ ...good, SESSION_SECRET: "too-short" }).mode).toBe("misconfigured");
  });

  it("allows disabling auth only outside production", () => {
    expect(getAuthConfig({ AUTH_DISABLED: "true", NODE_ENV: "development" }).mode).toBe("disabled");
    expect(getAuthConfig({ AUTH_DISABLED: "true", NODE_ENV: "production" }).mode).toBe("misconfigured");
  });

  it("reads rate limits", () => {
    const c = getAuthConfig({ ...good, RATE_LIMIT_SCORE_PER_MINUTE: "3" });
    expect(c.limits.scorePerMinute).toBe(3);
  });
});
