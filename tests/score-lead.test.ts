import { beforeEach, describe, expect, it, vi } from "vitest";
import Anthropic from "@anthropic-ai/sdk";
import { LeadScoringError } from "@/lib/lead-scoring/errors";

const parse = vi.fn();
vi.mock("@/lib/anthropic", () => ({
  getAnthropicClient: () => ({ beta: { messages: { parse } } }),
}));
vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({ ANTHROPIC_API_KEY: "test", ANTHROPIC_MODEL: "claude-opus-5-5", NODE_ENV: "test" }),
}));

const { scoreLead } = await import("@/lib/lead-scoring/score-lead");

const parsedOutput = {
  score: 35,
  priority: "high", // deliberately inconsistent with the score
  confidence: "low",
  confidenceRationale: "Little data.",
  summary: "Company name only.",
  reasons: [{ factor: "buying_intent", impact: "neutral", evidence: "none", explanation: "No intent stated." }],
  missingInformation: ["Budget?"],
  recommendedNextAction: "Send a qualifying email.",
  followUpEmail: { subject: "Hello", body: "Hi there" },
  risks: [],
};

function apiResponse(overrides: Record<string, unknown> = {}) {
  return {
    model: "claude-opus-5-5",
    stop_reason: "end_turn",
    usage: { input_tokens: 900, output_tokens: 400 },
    parsed_output: parsedOutput,
    ...overrides,
  };
}

describe("scoreLead", () => {
  beforeEach(() => {
    parse.mockReset();
  });

  it("sends a structured-output request with the lead wrapped in <lead> tags", async () => {
    parse.mockResolvedValue(apiResponse());
    await scoreLead({ company: "Acme" });
    const params = parse.mock.calls[0][0];
    expect(params.model).toBe("claude-opus-5-5");
    expect(params.output_config.format.type).toBe("json_schema");
    expect(params.fallbacks).toBe("default");
    expect(params.messages[0].content).toContain("<lead>");
    expect(params.messages[0].content).toContain("Company: Acme");
  });

  it("derives priority from score", async () => {
    parse.mockResolvedValue(apiResponse());
    const { result, meta } = await scoreLead({ company: "Acme" });
    expect(result.priority).toBe("low");
    expect(meta.inputTokens).toBe(900);
  });

  it("throws MODEL_REFUSED on refusal", async () => {
    parse.mockResolvedValue(apiResponse({ stop_reason: "refusal", parsed_output: null }));
    await expect(scoreLead({ company: "Acme" })).rejects.toMatchObject({ code: "MODEL_REFUSED", status: 422 });
  });

  it("throws MODEL_OUTPUT_TRUNCATED on max_tokens", async () => {
    parse.mockResolvedValue(apiResponse({ stop_reason: "max_tokens" }));
    await expect(scoreLead({ company: "Acme" })).rejects.toMatchObject({ code: "MODEL_OUTPUT_TRUNCATED" });
  });

  it("maps SDK rate-limit errors to 429", async () => {
    parse.mockImplementation(async () => {
      throw new Anthropic.RateLimitError(429, undefined, "rate limited", new Headers());
    });
    const err = await scoreLead({ company: "Acme" }).then(
      () => null,
      (e: unknown) => e,
    );
    expect(err instanceof LeadScoringError).toBe(true);
    expect((err as LeadScoringError).status).toBe(429);
  });

  it("maps auth errors to a generic configuration error", async () => {
    parse.mockImplementation(async () => {
      throw new Anthropic.AuthenticationError(401, undefined, "bad key sk-ant-xyz", new Headers());
    });
    const err = (await scoreLead({ company: "Acme" }).then(
      () => null,
      (e: unknown) => e,
    )) as LeadScoringError;
    expect(err.code).toBe("CONFIGURATION_ERROR");
    expect(err.publicMessage).not.toContain("sk-ant");
  });
});
