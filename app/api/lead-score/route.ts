import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { LeadScoringError } from "@/lib/lead-scoring/errors";
import { saveScoredLead } from "@/lib/lead-scoring/repository";
import { LeadInputSchema } from "@/lib/lead-scoring/schema";
import { scoreLead } from "@/lib/lead-scoring/score-lead";
import { logger, REQUEST_ID_HEADER, requestIdFrom } from "@/lib/logger";
import { limiters } from "@/lib/limiters";
import { clientIp } from "@/lib/rate-limit";

// POST handlers are always dynamic and run on the Node.js runtime by default,
// so no `runtime`/`dynamic` segment config is needed (and `dynamic` is not allowed
// with Cache Components enabled).
// Claude responses can take a while; allow up to 60s on platforms that honor this.
export const maxDuration = 60;

const MAX_BODY_BYTES = 32 * 1024;

type ErrorBody = {
  error: { code: string; message: string; fields?: Record<string, string[]> };
};

export async function POST(request: NextRequest) {
  const requestId = requestIdFrom(request.headers);
  const baseHeaders = { [REQUEST_ID_HEADER]: requestId };
  const errorResponse = (status: number, body: ErrorBody["error"], headers: Record<string, string> = {}) =>
    NextResponse.json<ErrorBody>({ error: body }, { status, headers: { ...baseHeaders, ...headers } });

  // 0. Rate limit before doing any paid work.
  const rl = limiters.score(clientIp(request.headers));
  if (!rl.ok) {
    logger.warn("lead score rate limited", { requestId });
    return errorResponse(
      429,
      { code: "RATE_LIMITED", message: "You're scoring leads too quickly. Wait a moment and try again." },
      { "retry-after": String(rl.retryAfterSeconds) },
    );
  }

  // 1. Content type and size guards.
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return errorResponse(415, { code: "UNSUPPORTED_MEDIA_TYPE", message: "Send the lead as application/json." });
  }
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_BODY_BYTES) {
    return errorResponse(413, { code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." });
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
    return errorResponse(413, { code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." });
  }

  // 2. Parse JSON.
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return errorResponse(400, { code: "INVALID_JSON", message: "Request body is not valid JSON." });
  }

  // 3. Validate with Zod.
  const parsed = LeadInputSchema.safeParse(json);
  if (!parsed.success) {
    return errorResponse(400, {
      code: "VALIDATION_ERROR",
      message: "Some lead fields are invalid.",
      fields: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    });
  }

  // 4. Score with Claude.
  let scored;
  try {
    scored = await scoreLead(parsed.data);
  } catch (error) {
    if (error instanceof LeadScoringError) {
      logger.error("lead scoring failed", { requestId, code: error.code, status: error.status }, error.cause ?? error);
      return errorResponse(error.status, { code: error.code, message: error.publicMessage });
    }
    logger.error("lead scoring crashed", { requestId }, error);
    return errorResponse(500, { code: "INTERNAL_ERROR", message: "Something went wrong while scoring the lead." });
  }

  const { result, meta } = scored;
  logger.info("lead scored", {
    requestId,
    score: result.score,
    priority: result.priority,
    confidence: result.confidence,
    model: meta.model,
    inputTokens: meta.inputTokens,
    outputTokens: meta.outputTokens,
    latencyMs: meta.latencyMs,
  });

  // 5. Persist. The score has already been paid for, so a database failure
  //    still returns it (with saved: false) instead of throwing it away.
  try {
    const stored = await saveScoredLead(parsed.data, result, meta);
    return NextResponse.json(
      { id: stored.id, leadId: stored.leadId, saved: true, result, meta },
      { status: 201, headers: baseHeaders },
    );
  } catch (error) {
    logger.error("failed to save scored lead", { requestId }, error);
    return NextResponse.json({ id: null, leadId: null, saved: false, result, meta }, { status: 200, headers: baseHeaders });
  }
}

