// Client-safe shared types for API requests/responses. No server imports here.
import type { Lead, LeadScoreResult } from "./schema";

export interface LeadScoreMeta {
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

/** POST /api/lead-score success body. */
export interface ScoreLeadResponse {
  id: string | null;
  leadId: string | null;
  saved: boolean;
  result: LeadScoreResult;
  meta: LeadScoreMeta;
}

/** A stored scoring run (GET /api/lead-scores, GET /api/lead-scores/:id). */
export interface StoredLeadScore {
  id: string;
  leadId: string;
  createdAt: string;
  lead: Lead;
  result: LeadScoreResult;
  meta: LeadScoreMeta;
}

export interface LeadScoreListResponse {
  items: StoredLeadScore[];
  nextCursor: string | null;
}

export interface ApiErrorBody {
  error: { code: string; message: string; fields?: Record<string, string[] | undefined> };
}
