import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { createSessionToken, SESSION_COOKIE } from "@/lib/auth/session";

const SECRET = "x".repeat(40);

function enableAuth() {
  vi.stubEnv("APP_PASSWORD", "a-long-password");
  vi.stubEnv("SESSION_SECRET", SECRET);
  vi.stubEnv("AUTH_DISABLED", "false");
}

function req(path: string, init: { method?: string; headers?: Record<string, string>; cookie?: string } = {}) {
  const headers = new Headers({ host: "app.test", ...init.headers });
  if (init.cookie) headers.set("cookie", `${SESSION_COOKIE}=${init.cookie}`);
  return new NextRequest(`http://app.test${path}`, { method: init.method ?? "GET", headers });
}

afterEach(() => vi.unstubAllEnvs());

describe("proxy", () => {
  it("redirects signed-out page requests to /login with next", async () => {
    enableAuth();
    const res = await proxy(req("/leads?priority=high"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://app.test/login?next=%2Fleads%3Fpriority%3Dhigh");
  });

  it("returns 401 JSON for signed-out API requests", async () => {
    enableAuth();
    const res = await proxy(req("/api/lead-scores"));
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("UNAUTHENTICATED");
  });

  it("lets valid sessions through and sets a request id", async () => {
    enableAuth();
    const token = await createSessionToken(SECRET, 3600);
    const res = await proxy(req("/api/lead-scores", { cookie: token }));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });

  it("keeps login and health public", async () => {
    enableAuth();
    expect((await proxy(req("/login"))).headers.get("x-middleware-next")).toBe("1");
    expect((await proxy(req("/api/health"))).headers.get("x-middleware-next")).toBe("1");
  });

  it("fails closed when auth is not configured", async () => {
    vi.stubEnv("APP_PASSWORD", "");
    vi.stubEnv("SESSION_SECRET", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await proxy(req("/api/lead-scores"));
    expect(res.status).toBe(503);
  });

  it("blocks cross-origin POSTs to the API", async () => {
    enableAuth();
    const token = await createSessionToken(SECRET, 3600);
    const res = await proxy(req("/api/lead-score", { method: "POST", cookie: token, headers: { origin: "https://evil.example" } }));
    expect(res.status).toBe(403);
    const same = await proxy(req("/api/lead-score", { method: "POST", cookie: token, headers: { origin: "http://app.test" } }));
    expect(same.headers.get("x-middleware-next")).toBe("1");
  });
});
