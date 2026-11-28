import type { ScoreReason } from "@/lib/lead-scoring/schema";

export const FACTOR_LABELS: Record<ScoreReason["factor"], string> = {
  buying_intent: "Buying intent",
  problem_clarity: "Problem clarity",
  budget: "Budget",
  timeline: "Timeline",
  company_size: "Company size",
  industry_fit: "Industry fit",
  decision_authority: "Decision authority",
  lead_source: "Lead source",
  previous_interactions: "Previous interactions",
};

export function formatDate(iso: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}
