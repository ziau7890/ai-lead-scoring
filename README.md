# AI Lead Scoring

Next.js (App Router) + TypeScript + Tailwind feature that scores sales leads with Claude
(`@anthropic-ai/sdk`, server-side only), validates with Zod, and persists with Prisma/PostgreSQL.

## Status
- [x] Phase 1: Project structure and dependencies
- [ ] Phase 2: Zod validation and Claude API route (`app/api/lead-score/route.ts`)
- [ ] Phase 3: Prisma database integration
- [ ] Phase 4: Frontend form and result dashboard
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

## Scripts
`dev`, `build`, `start`, `lint`, `typecheck`, `test`, `db:generate`, `db:migrate`
