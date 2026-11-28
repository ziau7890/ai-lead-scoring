import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { listLeadScores, ListLeadScoresQuerySchema } from "@/lib/lead-scoring/repository";

/** GET /api/lead-scores?limit=20&cursor=<id>&priority=high */
export async function GET(request: NextRequest) {
  const parsed = ListLeadScoresQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries()),
  );
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters.",
          fields: z.flattenError(parsed.error).fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  try {
    return NextResponse.json(await listLeadScores(parsed.data));
  } catch (error) {
    logger.error("list lead scores failed", {}, error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Could not load lead scores." } },
      { status: 500 },
    );
  }
}
