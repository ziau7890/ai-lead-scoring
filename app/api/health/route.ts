import { connection, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";

const noStore = { "cache-control": "no-store" };

/** Readiness check: configuration + database. Public, and reveals no details. */
export async function GET() {
  // Opt out of build-time prerendering; this must run per request.
  await connection();

  try {
    getServerEnv();
  } catch (error) {
    logger.error("health check: invalid configuration", {}, error);
    return NextResponse.json({ status: "degraded", config: "invalid" }, { status: 503, headers: noStore });
  }

  try {
    await getDb().$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", config: "ok", database: "ok" }, { headers: noStore });
  } catch (error) {
    logger.error("health check: database unavailable", {}, error);
    return NextResponse.json({ status: "degraded", config: "ok", database: "unavailable" }, { status: 503, headers: noStore });
  }
}
