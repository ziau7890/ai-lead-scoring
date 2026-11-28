import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { LeadScoreMeta } from "./score-lead";
import {
  PRIORITIES,
  ScoreReasonSchema,
  type Lead,
  type LeadScoreResult,
  type Priority,
} from "./schema";

/** A stored scoring run, shaped for API responses. */
export interface StoredLeadScore {
  id: string;
  leadId: string;
  createdAt: string;
  lead: Lead;
  result: LeadScoreResult;
  meta: LeadScoreMeta;
}

const leadScoreInclude = { lead: true } satisfies Prisma.LeadScoreInclude;
type LeadScoreRow = Prisma.LeadScoreGetPayload<{ include: typeof leadScoreInclude }>;

const ReasonsSchema = z.array(ScoreReasonSchema);

function nullToUndefined<T>(value: T | null): T | undefined {
  return value ?? undefined;
}

function toStored(row: LeadScoreRow): StoredLeadScore {
  const { lead } = row;
  return {
    id: row.id,
    leadId: row.leadId,
    createdAt: row.createdAt.toISOString(),
    lead: {
      name: nullToUndefined(lead.name),
      email: nullToUndefined(lead.email),
      company: nullToUndefined(lead.company),
      jobTitle: nullToUndefined(lead.jobTitle),
      companySize: nullToUndefined(lead.companySize) as Lead["companySize"],
      industry: nullToUndefined(lead.industry),
      budget: nullToUndefined(lead.budget),
      timeline: nullToUndefined(lead.timeline),
      source: nullToUndefined(lead.source),
      message: nullToUndefined(lead.message),
      previousInteractions: nullToUndefined(lead.previousInteractions),
    },
    result: {
      score: row.score,
      priority: row.priority,
      confidence: row.confidence,
      confidenceRationale: row.confidenceRationale,
      summary: row.summary,
      // JSON column: validate on the way out rather than trusting a cast.
      reasons: ReasonsSchema.catch([]).parse(row.reasons),
      missingInformation: row.missingInformation,
      recommendedNextAction: row.recommendedNextAction,
      followUpEmail: { subject: row.followUpSubject, body: row.followUpBody },
      risks: row.risks,
    },
    meta: {
      model: row.model,
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
      latencyMs: row.latencyMs,
    },
  };
}

/** Saves the lead and its score in a single atomic write. */
export async function saveScoredLead(
  lead: Lead,
  result: LeadScoreResult,
  meta: LeadScoreMeta,
): Promise<StoredLeadScore> {
  const row = await getDb().leadScore.create({
    data: {
      lead: { create: { ...lead } },
      score: result.score,
      priority: result.priority,
      confidence: result.confidence,
      confidenceRationale: result.confidenceRationale,
      summary: result.summary,
      reasons: result.reasons as Prisma.InputJsonValue,
      missingInformation: result.missingInformation,
      recommendedNextAction: result.recommendedNextAction,
      followUpSubject: result.followUpEmail.subject,
      followUpBody: result.followUpEmail.body,
      risks: result.risks,
      model: meta.model,
      inputTokens: meta.inputTokens,
      outputTokens: meta.outputTokens,
      latencyMs: meta.latencyMs,
    },
    include: leadScoreInclude,
  });
  return toStored(row);
}

export async function getLeadScore(id: string): Promise<StoredLeadScore | null> {
  const row = await getDb().leadScore.findUnique({ where: { id }, include: leadScoreInclude });
  return row ? toStored(row) : null;
}

export const ListLeadScoresQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().min(1).max(64).optional(),
  priority: z.enum(PRIORITIES).optional(),
});
export type ListLeadScoresQuery = z.infer<typeof ListLeadScoresQuerySchema>;

/** Newest first, cursor-paginated. */
export async function listLeadScores(
  query: ListLeadScoresQuery,
): Promise<{ items: StoredLeadScore[]; nextCursor: string | null }> {
  const where: Prisma.LeadScoreWhereInput = query.priority ? { priority: query.priority as Priority } : {};
  const rows = await getDb().leadScore.findMany({
    where,
    include: leadScoreInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > query.limit;
  const page = hasMore ? rows.slice(0, query.limit) : rows;
  return {
    items: page.map(toStored),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  };
}
