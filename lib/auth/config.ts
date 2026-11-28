import { z } from "zod";

/**
 * Auth/security settings. Read directly from process.env (no "server-only")
 * because proxy.ts needs them too. Nothing here is ever sent to the browser.
 */
const schema = z.object({
  APP_PASSWORD: z.string().min(12, "APP_PASSWORD must be at least 12 characters").optional(),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters").optional(),
  AUTH_DISABLED: z.enum(["true", "false"]).default("false"),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(24 * 30).default(12),
  RATE_LIMIT_SCORE_PER_MINUTE: z.coerce.number().int().min(1).max(1000).default(10),
  RATE_LIMIT_LOGIN_PER_MINUTE: z.coerce.number().int().min(1).max(100).default(5),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export type AuthConfig =
  | { mode: "disabled"; ttlSeconds: number; limits: Limits }
  | { mode: "enabled"; password: string; secret: string; ttlSeconds: number; limits: Limits; secureCookies: boolean }
  | { mode: "misconfigured"; reason: string; limits: Limits };

interface Limits {
  scorePerMinute: number;
  loginPerMinute: number;
}

export function getAuthConfig(env: Record<string, string | undefined> = process.env): AuthConfig {
  const parsed = schema.safeParse(env);
  const fallbackLimits = { scorePerMinute: 10, loginPerMinute: 5 };
  if (!parsed.success) {
    return {
      mode: "misconfigured",
      reason: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      limits: fallbackLimits,
    };
  }
  const e = parsed.data;
  const limits = { scorePerMinute: e.RATE_LIMIT_SCORE_PER_MINUTE, loginPerMinute: e.RATE_LIMIT_LOGIN_PER_MINUTE };
  const ttlSeconds = e.SESSION_TTL_HOURS * 3600;

  if (e.AUTH_DISABLED === "true") {
    // Never allow an open app in production.
    if (e.NODE_ENV === "production") {
      return { mode: "misconfigured", reason: "AUTH_DISABLED=true is not allowed in production", limits };
    }
    return { mode: "disabled", ttlSeconds, limits };
  }
  if (!e.APP_PASSWORD || !e.SESSION_SECRET) {
    return { mode: "misconfigured", reason: "APP_PASSWORD and SESSION_SECRET are required", limits };
  }
  return {
    mode: "enabled",
    password: e.APP_PASSWORD,
    secret: e.SESSION_SECRET,
    ttlSeconds,
    limits,
    secureCookies: e.NODE_ENV === "production",
  };
}
