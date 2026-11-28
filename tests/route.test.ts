import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { LeadScoringError } from "@/lib/lead-scoring/errors";
import { limiters } from "@/lib/limiters";

const scoreLead = vi.fn();
vi.mock("@/lib/lead-scoring/score-lead", () => ({ scoreLead: (...args: unknown[]) => scoreLead(...args) }));
const saveScoredLead = vi.fn();
vi.mock("@/lib/lead-scoring/repository", () => ({
  saveScoredLead: (...args: unknown[]) => saveScoredLead(...args),
}));

const { POST } = await import("@/app/api/lead-score/route");

function req(body: unknown, headers: Record<string, string> = { "content-type": "application/json" }) {
  return new NextRequest("http://localhost/api/lead-score", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const fakeResult = {
  result: { score: 75, priority: "high" },
  meta: { model: "claude-opus-5-5", inputTokens: 1, outputTokens: 1, latencyMs: 1 },
};

describe("POST /api/lead-score", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    limiters.reset();
    scoreLead.mockReset();
    saveScoredLead.mockReset();
    saveScoredLead.mockResolvedValue({ id: "score_1", leadId: "lead_1" });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("scores, saves, and returns 201 for a valid lead", async () => {
    scoreLead.mockResolvedValue(fakeResult);
    const res = await POST(req({ email: "jane@acme.com", message: "Need pricing" }));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ id: "score_1", leadId: "lead_1", saved: true, ...fakeResult });
    expect(scoreLead).toHaveBeenCalledWith({ email: "jane@acme.com", message: "Need pricing" });
    expect(saveScoredLead).toHaveBeenCalledWith(
      { email: "jane@acme.com", message: "Need pricing" },
      fakeResult.result,
      fakeResult.meta,
    );
  });

  it("still returns the score if saving fails", async () => {
    scoreLead.mockResolvedValue(fakeResult);
    saveScoredLead.mockRejectedValue(new Error("db down"));
    const res = await POST(req({ company: "Acme" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: null, leadId: null, saved: false, ...fakeResult });
  });

  it("400s on validation errors without calling Claude", async () => {
    const res = await POST(req({ name: "Jane" }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.fields.email).toBeDefined();
    expect(scoreLead).not.toHaveBeenCalled();
    expect(saveScoredLead).not.toHaveBeenCalled();
  });

  it("400s on malformed JSON", async () => {
    const res = await POST(req("{not json"));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("INVALID_JSON");
  });

  it("415s on the wrong content type", async () => {
    const res = await POST(req("email=a@b.co", { "content-type": "application/x-www-form-urlencoded" }));
    expect(res.status).toBe(415);
  });

  it("413s on oversized bodies", async () => {
    const res = await POST(req({ message: "x".repeat(40_000) }));
    expect(res.status).toBe(413);
  });

  it("maps scoring errors to safe responses", async () => {
    scoreLead.mockRejectedValue(new LeadScoringError("UPSTREAM_RATE_LIMITED", 429, "Too many requests."));
    const res = await POST(req({ company: "Acme" }));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: { code: "UPSTREAM_RATE_LIMITED", message: "Too many requests." } });
  });

  it("hides unexpected error details", async () => {
    scoreLead.mockRejectedValue(new Error("secret internal detail"));
    const res = await POST(req({ company: "Acme" }));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret");
  });

  it("rate limits per client before calling Claude", async () => {
    vi.stubEnv("RATE_LIMIT_SCORE_PER_MINUTE", "2");
    limiters.reset();
    scoreLead.mockResolvedValue(fakeResult);
    const h = { "content-type": "application/json", "x-forwarded-for": "7.7.7.7" };
    await POST(req({ company: "Acme" }, h));
    await POST(req({ company: "Acme" }, h));
    const res = await POST(req({ company: "Acme" }, h));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
    expect(scoreLead).toHaveBeenCalledTimes(2);
    // another client is unaffected
    const other = await POST(req({ company: "Acme" }, { ...h, "x-forwarded-for": "8.8.8.8" }));
    expect(other.status).toBe(201);
  });

  it("returns a request id header", async () => {
    scoreLead.mockResolvedValue(fakeResult);
    const res = await POST(req({ company: "Acme" }, { "content-type": "application/json", "x-request-id": "req_abcdef123" }));
    expect(res.headers.get("x-request-id")).toBe("req_abcdef123");
  });
});
