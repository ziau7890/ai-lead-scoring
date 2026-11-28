import { describe, expect, it } from "vitest";
import { createSessionToken, passwordMatches, safeNextPath, verifySessionToken } from "@/lib/auth/session";

const SECRET = "s".repeat(40);

describe("session tokens", () => {
  it("round-trips a valid token", async () => {
    const t = await createSessionToken(SECRET, 3600);
    expect(await verifySessionToken(t, SECRET)).toBe(true);
  });

  it("rejects expired tokens", async () => {
    const t = await createSessionToken(SECRET, 60, Date.now() - 120_000);
    expect(await verifySessionToken(t, SECRET)).toBe(false);
  });

  it("rejects tokens signed with another secret", async () => {
    const t = await createSessionToken("x".repeat(40), 3600);
    expect(await verifySessionToken(t, SECRET)).toBe(false);
  });

  it("rejects a token whose expiry was extended", async () => {
    const t = await createSessionToken(SECRET, 60);
    const [exp, sig] = t.split(".");
    expect(await verifySessionToken(`${Number(exp) + 86_400}.${sig}`, SECRET)).toBe(false);
  });

  it("rejects missing or malformed tokens", async () => {
    for (const bad of [undefined, "", "abc", "123.", "123.short", "x.y.z"]) {
      expect(await verifySessionToken(bad, SECRET)).toBe(false);
    }
  });
});

describe("passwordMatches", () => {
  it("compares exactly", async () => {
    expect(await passwordMatches("correct horse", "correct horse")).toBe(true);
    expect(await passwordMatches("correct hors", "correct horse")).toBe(false);
    expect(await passwordMatches("", "correct horse")).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("only allows same-site relative paths", () => {
    expect(safeNextPath("/leads?priority=high")).toBe("/leads?priority=high");
    expect(safeNextPath("https://evil.com")).toBe("/");
    expect(safeNextPath("//evil.com")).toBe("/");
    expect(safeNextPath("/\\evil.com")).toBe("/");
    expect(safeNextPath(null)).toBe("/");
  });
});
