import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthConfig } from "@/lib/auth/config";
import { createSessionToken, passwordMatches, SESSION_COOKIE } from "@/lib/auth/session";
import { logger, requestIdFrom } from "@/lib/logger";
import { limiters } from "@/lib/limiters";
import { clientIp } from "@/lib/rate-limit";

const BodySchema = z.object({ password: z.string().min(1).max(200) });

export async function POST(request: NextRequest) {
  const requestId = requestIdFrom(request.headers);
  const config = getAuthConfig();
  if (config.mode !== "enabled") {
    return NextResponse.json(
      { error: { code: "AUTH_NOT_ENABLED", message: config.mode === "disabled" ? "Sign-in is disabled." : "The app is not configured yet." } },
      { status: config.mode === "disabled" ? 400 : 503 },
    );
  }

  const rl = limiters.login(clientIp(request.headers));
  if (!rl.ok) {
    logger.warn("login rate limited", { requestId });
    return NextResponse.json(
      { error: { code: "RATE_LIMITED", message: "Too many attempts. Try again in a minute." } },
      { status: 429, headers: { "retry-after": String(rl.retryAfterSeconds) } },
    );
  }

  const body = BodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success || !(await passwordMatches(body.data.password, config.password))) {
    logger.warn("login failed", { requestId });
    return NextResponse.json({ error: { code: "INVALID_CREDENTIALS", message: "Incorrect password." } }, { status: 401 });
  }

  const token = await createSessionToken(config.secret, config.ttlSeconds);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: config.secureCookies,
    sameSite: "lax",
    path: "/",
    maxAge: config.ttlSeconds,
  });
  logger.info("login succeeded", { requestId });
  return response;
}
