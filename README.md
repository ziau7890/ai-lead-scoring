# AI Lead Scoring

Next.js (App Router) + TypeScript + Tailwind feature that scores sales leads with Claude
(`@anthropic-ai/sdk`, server-side only), validates with Zod, and persists with Prisma/PostgreSQL.

## Status
- [x] Phase 1: Project structure and dependencies
- [x] Phase 2: Zod validation and Claude API route (`app/api/lead-score/route.ts`)
- [x] Phase 3: Prisma database integration
- [x] Phase 4: Frontend form and result dashboard
- [x] Phase 5: Testing, security, production hardening

## Layout
```
app/                      Next.js App Router (pages + app/api/lead-score/route.ts)
components/lead-scoring/  React UI for the form and result dashboard
lib/env.ts                Zod-validated server env (server-only)
lib/anthropic.ts          Server-only Anthropic client
lib/lead-scoring/         Schemas, prompt, scoring service
lib/generated/prisma/     Generated Prisma client (git-ignored)
prisma/schema.prisma      Database schema
prisma.config.ts          Prisma 7 config (reads DATABASE_URL)
tests/                    Vitest tests
```

## Setup
```bash
npm install                      # also runs `prisma generate`
cp .env.example .env.local       # Next.js reads this
cp .env.example .env             # Prisma CLI reads this
# fill in ANTHROPIC_API_KEY and DATABASE_URL
npm run dev
```

## Database
```bash
# Local Postgres via Docker (or use any PostgreSQL 14+)
docker run -d --name lead-scoring-db -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:16
# .env and .env.local: DATABASE_URL="postgresql://postgres:postgres@localhost:5432/lead_scoring?schema=public"
npm run db:migrate          # dev: create/apply migrations
npm run db:deploy           # prod/CI: apply committed migrations only
```
Tables: `Lead` (submitted fields) and `LeadScore` (one row per Claude run, cascades on lead delete).
Each `POST /api/lead-score` creates a new `Lead` + `LeadScore` in one atomic write.
If the database write fails, the API still returns the score with `saved: false` so the Claude result isn't lost.

## Scripts
`dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:db`, `db:generate`, `db:migrate`, `db:deploy`

`test:db` runs the Postgres integration tests; it needs `TEST_DATABASE_URL` pointing at a disposable, migrated database (rows are deleted).

## API: `POST /api/lead-score`

Request (JSON). Every field is optional, but at least one of `email`, `company`, `message` is required.
`companySize` is one of `1-10`, `11-50`, `51-200`, `201-500`, `501-1000`, `1001-5000`, `5000+`.
Unknown fields (including any sensitive personal attributes) are stripped before scoring.

```bash
curl -s -X POST http://localhost:3000/api/lead-score \
  -H 'content-type: application/json' \
  -d '{
    "name": "Jane Doe",
    "email": "jane@acme.io",
    "company": "Acme Logistics",
    "jobTitle": "VP Operations",
    "companySize": "201-500",
    "industry": "Logistics",
    "budget": "$40k/year approved",
    "timeline": "Want to go live next quarter",
    "source": "Demo request form",
    "message": "Our dispatch team loses hours to manual lead routing. Can we see a demo?",
    "previousInteractions": "Attended our webinar last month; downloaded the ROI guide."
  }' | jq
```

Response `201`: `{ id, leadId, saved: true, result: { score, priority, confidence, confidenceRationale, summary, reasons[], missingInformation[], recommendedNextAction, followUpEmail: { subject, body }, risks[] }, meta: { model, inputTokens, outputTokens, latencyMs } }`

(`200` with `id: null, saved: false` if scoring worked but saving failed.)

Errors return `{ error: { code, message, fields? } }`:
`400 VALIDATION_ERROR | INVALID_JSON`, `413 PAYLOAD_TOO_LARGE`, `415 UNSUPPORTED_MEDIA_TYPE`,
`422 MODEL_REFUSED`, `429 UPSTREAM_RATE_LIMITED`, `500 CONFIGURATION_ERROR`, `502 MODEL_OUTPUT_INVALID | MODEL_OUTPUT_TRUNCATED`,
`503 UPSTREAM_UNAVAILABLE`, `504 UPSTREAM_TIMEOUT`.

### How scoring works
- `lib/lead-scoring/score-lead.ts` calls Claude with **structured outputs** (`output_config.format` built from the Zod schema), so the response is schema-constrained JSON, then re-validated with Zod.
- `priority` is derived from `score` in code (70+ high, 40-69 medium, below 40 low) so they never disagree.
- The system prompt forbids using or inferring sensitive attributes and requires every reason to cite evidence from the lead. Missing data goes to `missingInformation` instead of being guessed.
- Lead data is wrapped in `<lead>` tags and treated as untrusted (prompt-injection attempts are flagged under `risks`).
- Server-side fallback (`fallbacks: "default"`) retries on a fallback model if the primary model declines.

## API: reading saved scores
- `GET /api/lead-scores?limit=20&cursor=<id>&priority=high|medium|low` returns `{ items: StoredLeadScore[], nextCursor }`, newest first.
- `GET /api/lead-scores/:id` returns one `StoredLeadScore` (`{ id, leadId, createdAt, lead, result, meta }`) or 404.


## UI
- `/` Score a lead: form (validated client-side with the same Zod schema as the API) and the result dashboard (score gauge, priority and confidence, next action, evidence-backed reasons, missing info, risks, copyable follow-up email).
- `/leads` Saved leads with priority filter and "Load more" pagination.
- `/leads/[id]` One saved lead: submitted details and its score.

Follows the OS light/dark setting and works at phone width.

### Trying the UI without an API key
```bash
npm run mock:claude                                   # terminal 1: fake Claude API on :4010
ANTHROPIC_API_KEY=test ANTHROPIC_BASE_URL=http://127.0.0.1:4010 npm run dev   # terminal 2
```
The mock always returns the same sample score. Remove `ANTHROPIC_BASE_URL` to use the real API.

## Security
- **Sign-in:** every page and API (except `/login`, `/api/auth/login`, `/api/health`) needs a session. `proxy.ts` checks a signed, httpOnly, SameSite=Lax cookie (HMAC-SHA256, expires after `SESSION_TTL_HOURS`). Sign-in uses one shared team password (`APP_PASSWORD`). If auth isn't configured the app **fails closed** (503); `AUTH_DISABLED=true` works only outside production. For per-user accounts, swap this for an identity provider (Auth.js, Clerk, your SSO); the proxy is the single place to change.
- **CSRF:** cross-origin `POST/PUT/PATCH/DELETE` to `/api/*` are rejected (Origin check) on top of SameSite cookies.
- **Rate limits:** scoring (`RATE_LIMIT_SCORE_PER_MINUTE`, default 10) and sign-in (`RATE_LIMIT_LOGIN_PER_MINUTE`, default 5) per client IP. In-memory and per instance; use Redis/Upstash behind `lib/rate-limit.ts` when running several instances. Client IP comes from `x-forwarded-for`, so run behind a proxy that sets it (Vercel, a load balancer).
- **Headers:** CSP (`frame-ancestors 'none'`, same-origin only), HSTS in production, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`; API responses are `Cache-Control: no-store`. `script-src` allows `'unsafe-inline'` because Next.js inlines hydration scripts; move to nonce-based CSP if you need stricter.
- **Secrets:** `ANTHROPIC_API_KEY` is read only in `server-only` modules and never reaches the browser.
- **Input limits:** 32 KB request bodies, per-field length limits, unknown fields stripped, lead text wrapped and treated as untrusted in the prompt.
- **Privacy:** sensitive attributes are never accepted, stored, or used. Logs contain ids, codes, scores, token counts and timings only, never lead contents.

## Observability
- JSON logs, one line per event (`lib/logger.ts`), with an `x-request-id` per request (also returned in the response header).
- `lead scored` events include score, priority, model, input/output tokens and latency, for cost and latency dashboards.
- `GET /api/health` returns `200 {status:"ok"}` or `503` when config or the database is broken. Point your uptime check at it.

## Testing
| Command | What it covers |
| --- | --- |
| `npm test` | Unit and route tests (schemas, prompt, Claude call with mocked SDK, API routes, auth, proxy, rate limits). Includes DB tests when `TEST_DATABASE_URL` is set. |
| `npm run test:db` | Repository tests against real Postgres. |
| `npm run eval:live` | **Costs money.** Real Claude calls checking fairness (names and sensitive details don't move the score), no guessing on sparse leads, and prompt-injection resistance. Needs `ANTHROPIC_API_KEY`. Run before changing the prompt or model. |

CI (`.github/workflows/ci.yml`) runs lint, type check, migrations, all tests against Postgres 16, and a production build on every push and PR.

## Deploying to production
1. Provision PostgreSQL and set the env vars from `.env.example` (`ANTHROPIC_API_KEY`, `DATABASE_URL`, `APP_PASSWORD`, `SESSION_SECRET`). Generate the secret with `openssl rand -base64 48`.
2. Run `npm run db:deploy` (applies committed migrations) as a release step, not `db:migrate`. On Vercel this happens automatically: the `vercel-build` script runs `prisma migrate deploy` before `next build`, using `DATABASE_URL_UNPOOLED` when set.
3. `npm run build && npm start` (Node 22), or deploy to Vercel. Scoring can take 5 to 20 seconds, so allow at least 60s function duration (`maxDuration` is already set on the route).
4. Use a pooled connection string (e.g. PgBouncer/Prisma Accelerate/Neon pooler) on serverless platforms.
5. Point uptime monitoring at `/api/health`, and alert on `level:"error"` log lines and on 429/5xx rates.
6. Set a monthly spend limit for the Anthropic API key in the Claude Console.
