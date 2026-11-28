import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { getAnthropicClient } from "@/lib/anthropic";
import { getServerEnv } from "@/lib/env";
import { LeadScoringError } from "./errors";
import { buildLeadUserMessage, LEAD_SCORING_SYSTEM_PROMPT } from "./prompt";
import {
  LeadScoreResultSchema,
  priorityForScore,
  type Lead,
  type LeadScoreResult,
} from "./schema";

export interface LeadScoreMeta {
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

export interface ScoredLead {
  result: LeadScoreResult;
  meta: LeadScoreMeta;
}

/**
 * Scores a validated lead with Claude using structured outputs.
 * The response is constrained to LeadScoreResultSchema's JSON schema by the API,
 * then re-validated with Zod (which also enforces 0-100 and the other constraints).
 */
export async function scoreLead(lead: Lead): Promise<ScoredLead> {
  const started = Date.now();

  let response;
  try {
    const { ANTHROPIC_MODEL } = getServerEnv();
    const client = getAnthropicClient();
    response = await client.beta.messages.parse({
      model: ANTHROPIC_MODEL,
      max_tokens: 16000,
      // If the model declines for policy reasons, let the API retry on its default fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: {
        effort: "medium",
        format: betaZodOutputFormat(LeadScoreResultSchema),
      },
      system: [
        {
          type: "text",
          text: LEAD_SCORING_SYSTEM_PROMPT,
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [{ role: "user", content: buildLeadUserMessage(lead) }],
    });
  } catch (error) {
    throw toLeadScoringError(error);
  }

  if (response.stop_reason === "refusal") {
    throw new LeadScoringError(
      "MODEL_REFUSED",
      422,
      "This lead could not be scored automatically. Please review it manually.",
    );
  }
  if (response.stop_reason === "max_tokens") {
    throw new LeadScoringError(
      "MODEL_OUTPUT_TRUNCATED",
      502,
      "The scoring response was incomplete. Please try again.",
    );
  }

  const parsed = response.parsed_output;
  if (!parsed) {
    throw new LeadScoringError(
      "MODEL_OUTPUT_INVALID",
      502,
      "The scoring response was not in the expected format. Please try again.",
    );
  }

  // Priority is derived from score so the two can never disagree.
  const result: LeadScoreResult = { ...parsed, priority: priorityForScore(parsed.score) };

  return {
    result,
    meta: {
      model: response.model,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      latencyMs: Date.now() - started,
    },
  };
}

function toLeadScoringError(error: unknown): LeadScoringError {
  if (error instanceof LeadScoringError) return error;

  // Most specific first. All SDK HTTP errors extend Anthropic.APIError.
  if (error instanceof Anthropic.APIConnectionTimeoutError) {
    return new LeadScoringError("UPSTREAM_TIMEOUT", 504, "Scoring timed out. Please try again.", { cause: error });
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new LeadScoringError("UPSTREAM_UNAVAILABLE", 503, "Scoring service is unreachable. Please try again.", { cause: error });
  }
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new LeadScoringError("CONFIGURATION_ERROR", 500, "Scoring is not configured correctly.", { cause: error });
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new LeadScoringError("UPSTREAM_RATE_LIMITED", 429, "Too many scoring requests. Please wait and try again.", { cause: error });
  }
  if (error instanceof Anthropic.BadRequestError || error instanceof Anthropic.NotFoundError) {
    return new LeadScoringError("CONFIGURATION_ERROR", 500, "Scoring request was rejected. Check the server configuration.", { cause: error });
  }
  if (error instanceof Anthropic.APIError) {
    return new LeadScoringError("UPSTREAM_UNAVAILABLE", 503, "Scoring service is temporarily unavailable.", { cause: error });
  }
  // Structured-output parse failures surface as AnthropicError from the zod helper.
  if (error instanceof Anthropic.AnthropicError) {
    return new LeadScoringError("MODEL_OUTPUT_INVALID", 502, "The scoring response was not in the expected format. Please try again.", { cause: error });
  }
  if (error instanceof Error && error.message.startsWith("Invalid server environment")) {
    return new LeadScoringError("CONFIGURATION_ERROR", 500, "Scoring is not configured correctly.", { cause: error });
  }
  return new LeadScoringError("UPSTREAM_UNAVAILABLE", 503, "Scoring failed unexpectedly.", { cause: error });
}
