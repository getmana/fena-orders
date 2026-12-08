# CLAUDE.md

Orders module for an e-commerce app (Fena full-stack assessment). Customers and products exist as seed data; this project adds order creation, simulated payments, automatic expiry, confirmation emails and full refunds. It runs locally but is designed for production: several API instances, background workers, restarts and temporary failures.

**Before changing behaviour, read `docs/DECISIONS.md`** (business rules and why) and `docs/ARCHITECTURE.md` (components and flows). Detailed rules live in `.claude/rules/` and load when you touch matching files: `backend-domain.md`, `prisma.md`, `frontend.md`, `testing.md`.

## Layout

- `backend/`: NestJS 12, TypeScript 6, compiled to **CommonJS**. Prisma 7 on Postgres, BullMQ on Redis. Two entry points, one codebase:
  - `src/main.ts`: API (HTTP), `ApiModule`
  - `src/worker.ts`: worker (no HTTP), `WorkerModule`
- `backend/prisma/`: `schema.prisma` (source of truth for the data model), `migrations/`, `seed.ts`, `seed-data.json`. `backend/prisma.config.ts` holds the Prisma config.
- `frontend/`: Next.js (App Router), React, TypeScript.
- `docs/`: architecture, decisions, production readiness, AI usage.
- `docker-compose.yml`: Postgres and Redis only; the apps run on the host.

## Commands

- Infrastructure (repo root): `docker compose up -d --wait`. `docker compose down` keeps data; `down -v` deletes it.
- Backend (`backend/`):
  - `npm install`: also generates the Prisma Client (`postinstall`)
  - `npm run db:setup`: apply committed migrations, then seed (fresh database)
  - `npm run start:dev`: API on port 3001
  - `npm run start:worker`: worker in watch mode (builds into `dist-worker/` so it can run next to `start:dev`)
  - `npm run start:worker:prod`: worker from `dist/worker.js` (after `npm run build`)
  - `npm run build`, `npm run lint`
  - `npm run typecheck`: type-checks `src/`, `test/` and `prisma/`; nothing else checks test types (the build covers `src/` only, oxlint runs lint rules, not the compiler)
  - tests: see `.claude/rules/testing.md`
- Frontend: TODO once scaffolded.

## Local ports and environment

| Service | Port |
|---|---|
| Next.js | 3000 |
| Nest API (`PORT`) | 3001 |
| Postgres (host port; 5432 inside the container) | 55432 |
| Redis | 6379 |

- `backend/.env` and `frontend/.env` come from their `.env.example` files. Never commit a real `.env`.
- The frontend reads `API_URL` server-side only. Never put anything secret in a `NEXT_PUBLIC_` variable: it ships to the browser.

## Rules that apply everywhere

- When a requirement is unclear, ask instead of inventing a business rule, then record the answer in `docs/DECISIONS.md`.
- Money is integer minor units; money-related rates and percentages (VAT, coupon discounts) are integer basis points. Never floats in money calculations. Dev-only settings such as MOCK_*_FAILURE_RATE are probabilities from 0 to 1 and may be floats.
- Processes are stateless: state lives in Postgres or Redis, never in memory or module-level variables. A timer (`@Cron`) may trigger a check against the database, but never holds a deadline or state (no `setTimeout` per order).
- Every side effect (payment request, refund request, email) goes through the outbox, written in the same DB transaction as the state change.
- Next.js holds no business logic and never touches the database: all data goes through the Nest API via `/api/*`.
- The API validates every request itself, even when the frontend already prevents the case.
- When a rule changes, update `docs/DECISIONS.md` and the matching `.claude/rules/` file in the same change.
- Prefer simple and explicit over clever. Explain non-obvious decisions in a comment or in `docs/DECISIONS.md`.

## Gotchas

- Prisma 7 doesn't chain steps: `migrate dev` runs neither `prisma generate` nor the seed.
- Never edit a migration that has already been applied: Prisma checks applied migrations by checksum.
- `tsconfig.build.json` excludes `prisma/` and `prisma.config.ts`; the build must emit `dist/main.js`, not `dist/src/main.js`.
- Run Claude Code from the repo root: the `paths` in `.claude/rules/` are relative to it.

## Not decided yet

- How the cart and the display currency are held and persisted on the client (React context, a small store, localStorage). Ask before choosing.
