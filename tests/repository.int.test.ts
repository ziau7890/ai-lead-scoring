/**
 * Integration tests against a real PostgreSQL database.
 * Skipped unless TEST_DATABASE_URL is set. Run with:
 *   TEST_DATABASE_URL=postgresql://... npx prisma migrate deploy && npm run test:db
 * Uses a dedicated database: rows are deleted between tests.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { LeadScoreResult } from "@/lib/lead-scoring/schema";

const url = process.env.TEST_DATABASE_URL;

vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({
    ANTHROPIC_API_KEY: "test",
    ANTHROPIC_MODEL: "claude-opus-5-5",
    DATABASE_URL: process.env.TEST_DATABASE_URL,
    NODE_ENV: "test",
  }),
}));

const result: LeadScoreResult = {
  score: 78,
  priority: "high",
  confidence: "medium",
  confidenceRationale: "Budget and timeline known.",
  summary: "Ops leader requesting a demo.",
  reasons: [{ factor: "buying_intent", impact: "positive", evidence: "Can we see a demo?", explanation: "Direct request." }],
  missingInformation: ["Who else is involved in the decision?"],
  recommendedNextAction: "Book a demo this week.",
  followUpEmail: { subject: "Your demo", body: "Hi Jane" },
  risks: [],
};
const meta = { model: "claude-opus-5-5", inputTokens: 1000, outputTokens: 500, latencyMs: 4200 };

describe.skipIf(!url)("lead score repository (Postgres)", async () => {
  const { getDb } = await import("@/lib/db");
  const repo = await import("@/lib/lead-scoring/repository");

  beforeAll(async () => {
    await getDb().$queryRaw`SELECT 1`;
  });
  beforeEach(async () => {
    await getDb().lead.deleteMany();
  });
  afterAll(async () => {
    await getDb().lead.deleteMany();
    await getDb().$disconnect();
  });

  it("saves a lead with its score and reads it back", async () => {
    const saved = await repo.saveScoredLead({ email: "jane@acme.io", company: "Acme" }, result, meta);
    expect(saved.result).toEqual(result);
    expect(saved.lead).toMatchObject({ email: "jane@acme.io", company: "Acme" });
    expect(saved.lead.name).toBeUndefined();

    const loaded = await repo.getLeadScore(saved.id);
    expect(loaded).toEqual(saved);
  });

  it("returns null for an unknown id", async () => {
    expect(await repo.getLeadScore("doesnotexist000000000")).toBeNull();
  });

  it("lists newest first with cursor pagination and priority filter", async () => {
    const ids: string[] = [];
    for (const score of [20, 50, 90]) {
      const s = await repo.saveScoredLead({ company: `Co ${score}` }, { ...result, score, priority: score >= 70 ? "high" : score >= 40 ? "medium" : "low" }, meta);
      ids.push(s.id);
    }

    const page1 = await repo.listLeadScores({ limit: 2 });
    expect(page1.items.map((i) => i.id)).toEqual([ids[2], ids[1]]);
    expect(page1.nextCursor).toBe(ids[1]);

    const page2 = await repo.listLeadScores({ limit: 2, cursor: page1.nextCursor! });
    expect(page2.items.map((i) => i.id)).toEqual([ids[0]]);
    expect(page2.nextCursor).toBeNull();

    const high = await repo.listLeadScores({ limit: 10, priority: "high" });
    expect(high.items.map((i) => i.result.score)).toEqual([90]);
  });

  it("deleting a lead cascades to its scores", async () => {
    const saved = await repo.saveScoredLead({ company: "Gone Inc" }, result, meta);
    await getDb().lead.delete({ where: { id: saved.leadId } });
    expect(await getDb().leadScore.count()).toBe(0);
  });
});
