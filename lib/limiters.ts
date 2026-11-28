import { getAuthConfig } from "@/lib/auth/config";
import { createRateLimiter } from "@/lib/rate-limit";

type Limiter = ReturnType<typeof createRateLimiter>;
let score: Limiter | undefined;
let login: Limiter | undefined;

/** Per-process limiters, created lazily from config. */
export const limiters = {
  score: (key: string) => (score ??= createRateLimiter({ limit: getAuthConfig().limits.scorePerMinute, windowMs: 60_000 }))(key),
  login: (key: string) => (login ??= createRateLimiter({ limit: getAuthConfig().limits.loginPerMinute, windowMs: 60_000 }))(key),
  /** Test hook. */
  reset() {
    score = undefined;
    login = undefined;
  },
};
