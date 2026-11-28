import { describe, expect, it } from "vitest";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import {
  LeadInputSchema,
  LeadScoreResultSchema,
  priorityForScore,
} from "@/lib/lead-scoring/schema";

describe("LeadInputSchema", () => {
  it("accepts a lead with only an email", () => {
    const r = LeadInputSchema.safeParse({ email: "  Jane@Acme.com " });
    expect(r.success).toBe(true);
    expect(r.data?.email).toBe("jane@acme.com");
  });

  it("accepts a lead with only a company or only a message", () => {
    expect(LeadInputSchema.safeParse({ company: "Acme" }).success).toBe(true);
    expect(LeadInputSchema.safeParse({ message: "Need a demo" }).success).toBe(true);
  });

  it("rejects a lead with none of email, company, message", () => {
    const r = LeadInputSchema.safeParse({ name: "Jane", jobTitle: "CTO" });
    expect(r.success).toBe(false);
  });

  it("treats empty strings as missing", () => {
    const r = LeadInputSchema.safeParse({ email: "", company: "", message: "   " });
    expect(r.success).toBe(false);
  });

  it("rejects an invalid email", () => {
    expect(LeadInputSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  });

  it("rejects an unknown company size", () => {
    expect(LeadInputSchema.safeParse({ company: "Acme", companySize: "huge" }).success).toBe(false);
  });

  it("strips unknown and sensitive fields", () => {
    const r = LeadInputSchema.safeParse({ company: "Acme", age: 52, gender: "f", religion: "x" });
    expect(r.success).toBe(true);
    expect(r.data).toEqual({ company: "Acme" });
  });

  it("enforces length limits", () => {
    expect(LeadInputSchema.safeParse({ message: "x".repeat(5001) }).success).toBe(false);
  });
});

describe("LeadScoreResultSchema", () => {
  const valid = {
    score: 82,
    priority: "high",
    confidence: "medium",
    confidenceRationale: "Budget and timeline stated; authority unclear.",
    summary: "Mid-size SaaS company requesting a demo this quarter.",
    reasons: [
      { factor: "buying_intent", impact: "positive", evidence: "requested a demo", explanation: "Direct intent." },
    ],
    missingInformation: ["Who signs off on the purchase?"],
    recommendedNextAction: "Book a discovery call this week.",
    followUpEmail: { subject: "Your demo request", body: "Hi Jane, ..." },
    risks: [],
  };

  it("accepts a valid result", () => {
    expect(LeadScoreResultSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects out-of-range or fractional scores", () => {
    expect(LeadScoreResultSchema.safeParse({ ...valid, score: 101 }).success).toBe(false);
    expect(LeadScoreResultSchema.safeParse({ ...valid, score: -1 }).success).toBe(false);
    expect(LeadScoreResultSchema.safeParse({ ...valid, score: 50.5 }).success).toBe(false);
  });

  it("rejects unknown factors", () => {
    const bad = { ...valid, reasons: [{ ...valid.reasons[0], factor: "age" }] };
    expect(LeadScoreResultSchema.safeParse(bad).success).toBe(false);
  });

  it("converts to a JSON schema the API accepts (objects closed, all fields required)", () => {
    const format = betaZodOutputFormat(LeadScoreResultSchema);
    const schema = format.schema as { additionalProperties?: boolean; required?: string[] };
    expect(format.type).toBe("json_schema");
    expect(schema.additionalProperties).toBe(false);
    expect(schema.required).toContain("score");
  });
});

describe("priorityForScore", () => {
  it("maps score bands", () => {
    expect(priorityForScore(0)).toBe("low");
    expect(priorityForScore(39)).toBe("low");
    expect(priorityForScore(40)).toBe("medium");
    expect(priorityForScore(69)).toBe("medium");
    expect(priorityForScore(70)).toBe("high");
    expect(priorityForScore(100)).toBe("high");
  });
});
