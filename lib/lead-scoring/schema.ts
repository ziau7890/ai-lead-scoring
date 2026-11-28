import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Input                                                               */
/* ------------------------------------------------------------------ */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer`)
    // Treat "" the same as "not provided" so empty form fields don't count as data.
    .transform((v) => (v === "" ? undefined : v))
    .optional();

export const COMPANY_SIZES = [
  "1-10",
  "11-50",
  "51-200",
  "201-500",
  "501-1000",
  "1001-5000",
  "5000+",
] as const;

/**
 * Lead submitted for scoring.
 *
 * Only business-qualification fields are accepted. Unknown keys are stripped,
 * so sensitive attributes (age, gender, race, religion, health, disability, ...)
 * can never reach the model even if a client sends them.
 */
export const LeadInputSchema = z
  .object({
    name: optionalText(120),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .transform((v) => (v === "" ? undefined : v))
      .pipe(z.email("Enter a valid email address").optional())
      .optional(),
    company: optionalText(200),
    jobTitle: optionalText(150),
    companySize: z
      .enum(COMPANY_SIZES)
      .or(z.literal("").transform(() => undefined))
      .optional(),
    industry: optionalText(120),
    budget: optionalText(200),
    timeline: optionalText(200),
    source: optionalText(120),
    message: optionalText(5000),
    previousInteractions: optionalText(5000),
  })
  .refine((lead) => Boolean(lead.email || lead.company || lead.message), {
    message: "Provide at least an email, a company name, or a message",
    path: ["email"],
  });

/** What the client sends (before trimming/normalising). */
export type LeadInput = z.input<typeof LeadInputSchema>;
/** What the server works with after validation. */
export type Lead = z.output<typeof LeadInputSchema>;

/* ------------------------------------------------------------------ */
/* Output (Claude structured output)                                   */
/* ------------------------------------------------------------------ */

export const SCORING_FACTORS = [
  "buying_intent",
  "problem_clarity",
  "budget",
  "timeline",
  "company_size",
  "industry_fit",
  "decision_authority",
  "lead_source",
  "previous_interactions",
] as const;

export const PRIORITIES = ["low", "medium", "high"] as const;
export const CONFIDENCE_LEVELS = ["low", "medium", "high"] as const;

export const ScoreReasonSchema = z.object({
  factor: z.enum(SCORING_FACTORS),
  impact: z.enum(["positive", "negative", "neutral"]),
  evidence: z
    .string()
    .min(1)
    .describe("Quote or close paraphrase of the lead data that supports this point"),
  explanation: z.string().min(1).describe("Why this evidence moves the score"),
});

export const LeadScoreResultSchema = z.object({
  score: z.number().int().min(0).max(100).describe("Overall lead score, 0-100"),
  priority: z.enum(PRIORITIES),
  confidence: z.enum(CONFIDENCE_LEVELS),
  confidenceRationale: z.string().min(1),
  summary: z.string().min(1).describe("One or two sentence summary of the lead"),
  reasons: z.array(ScoreReasonSchema).min(1),
  missingInformation: z
    .array(z.string().min(1))
    .describe("Qualification questions still unanswered by the lead data"),
  recommendedNextAction: z.string().min(1),
  followUpEmail: z.object({
    subject: z.string().min(1),
    body: z.string().min(1),
  }),
  risks: z.array(z.string().min(1)),
});

export type ScoreReason = z.infer<typeof ScoreReasonSchema>;
export type LeadScoreResult = z.infer<typeof LeadScoreResultSchema>;
export type Priority = (typeof PRIORITIES)[number];

/** Score bands. Kept in code so priority is always consistent with score. */
export function priorityForScore(score: number): Priority {
  if (score >= 70) return "high";
  if (score >= 40) return "medium";
  return "low";
}
