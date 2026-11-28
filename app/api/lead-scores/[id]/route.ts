import { NextResponse, type NextRequest } from "next/server";
import { logger } from "@/lib/logger";
import { getLeadScore } from "@/lib/lead-scoring/repository";

const ID_PATTERN = /^[a-z0-9]{20,40}$/i;

/** GET /api/lead-scores/:id */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID_PATTERN.test(id)) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Lead score not found." } }, { status: 404 });
  }

  try {
    const stored = await getLeadScore(id);
    if (!stored) {
      return NextResponse.json({ error: { code: "NOT_FOUND", message: "Lead score not found." } }, { status: 404 });
    }
    return NextResponse.json(stored);
  } catch (error) {
    logger.error("get lead score failed", {}, error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Could not load the lead score." } },
      { status: 500 },
    );
  }
}
