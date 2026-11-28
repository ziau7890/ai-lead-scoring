# AI Lead Scoring

Next.js (App Router) + TypeScript + Tailwind feature that scores sales leads with Claude
(`@anthropic-ai/sdk`, server-side only), validates with Zod, and persists with Prisma/PostgreSQL.

## Status
- [x] Phase 1: Project structure and dependencies
- [x] Phase 2: Zod validation and Claude API route (`app/api/lead-score/route.ts`)
- [x] Phase 3: Prisma database integration
- [x] Phase 4: Frontend form and result dashboard
- [ ] Phase 5: Testing, security, production hardening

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

> These endpoints return lead contact details and have no authentication yet. Phase 5 adds access control; don't expose them publicly before then.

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
