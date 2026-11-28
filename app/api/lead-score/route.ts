import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { LeadScoringError } from "@/lib/lead-scoring/errors";
import { saveScoredLead } from "@/lib/lead-scoring/repository";
import { LeadInputSchema } from "@/lib/lead-scoring/schema";
import { scoreLead } from "@/lib/lead-scoring/score-lead";

// POST handlers are always dynamic and run on the Node.js runtime by default,
// so no `runtime`/`dynamic` segment config is needed (and `dynamic` is not allowed
// with Cache Components enabled).
// Claude responses can take a while; allow up to 60s on platforms that honor this.
export const maxDuration = 60;

const MAX_BODY_BYTES = 32 * 1024;

type ErrorBody = {
  error: { code: string; message: string; fields?: Record<string, string[]> };
};

function errorResponse(status: number, body: ErrorBody["error"]) {
  return NextResponse.json<ErrorBody>({ error: body }, { status });
}

export async function POST(request: NextRequest) {
  // 1. Content type and size guards.
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return errorResponse(415, { code: "UNSUPPORTED_MEDIA_TYPE", message: "Send the lead as application/json." });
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
      console.error("[lead-score]", error.code, error.cause ?? "");
      return errorResponse(error.status, { code: error.code, message: error.publicMessage });
    }
    console.error("[lead-score] unexpected error", error);
    return errorResponse(500, { code: "INTERNAL_ERROR", message: "Something went wrong while scoring the lead." });
  }

  // 5. Persist. The score has already been paid for, so a database failure
  //    still returns it (with saved: false) instead of throwing it away.
  const { result, meta } = scored;
  try {
    const stored = await saveScoredLead(parsed.data, result, meta);
    return NextResponse.json(
      { id: stored.id, leadId: stored.leadId, saved: true, result, meta },
      { status: 201 },
    );
  } catch (error) {
    console.error("[lead-score] failed to save scored lead", error);
    return NextResponse.json({ id: null, leadId: null, saved: false, result, meta }, { status: 200 });
  }
}
