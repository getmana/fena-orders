---
paths:
  - "backend/**/*.spec.ts"
  - "backend/test/**"
  - "frontend/**/*.test.{ts,tsx}"
---

# Testing rules

The assessment values the **choice of scenarios** over coverage. Write only the tests listed below. If another test seems important, propose it and wait; don't add it unasked. The reasons for this list are in `docs/DECISIONS.md`, section "Testing approach".

## Scenarios

**Unit tests** (fast, no database), next to the code as `*.spec.ts`:
1. Pricing: discount only on eligible lines; VAT on the discounted net; half-up rounding; GB 20% vs IE 23%; a product without a price in the customer's currency; VAT rounded once per order; a coupon that matches no line is rejected.
2. State machine: a table of allowed and forbidden transitions.

**Integration tests** (real Postgres and Redis, Nest testing module) in `backend/test/` as `*.e2e-spec.ts`:
3. Order creation:
   - two orders racing for the last unit: exactly one succeeds;
   - two orders using the same coupon at once: exactly one succeeds;
   - same `Idempotency-Key` → the same order is returned;
   - same key with a different body → `422`.
4. Expiry:
   - an overdue `unpaid` order → `expired`, stock and coupon released, `abandonedOrdersCount` + 1;
   - two sweeps at once apply the effects only once;
   - a `processing` order is left alone.
5. Pay, refund and webhook:
   - success → `paid`, `completedOrdersCount` + 1, a `confirmation_email` outbox row;
   - the same event delivered twice → no second effect;
   - failure after the deadline → `expired`;
   - two simultaneous Pays with the same key → both `202`, one attempt, one outbox row;
   - failed refund → `paid` again, no second email row, `completedOrdersCount` unchanged.
6. Email failure: with the mock mailer always failing, the order stays `paid` and the job ends in the failed set. Build the testing module from `AppConfigModule`, `QueuesModule`, `OrdersModule`, the processor and a stub `Mailer` that always throws `MailerUnavailableError`, so a real BullMQ worker runs: ending in the failed set is BullMQ's own behaviour, so here (unlike item 9) the test can't call `process()` itself. Add the job with overridden options (a few attempts, a fixed backoff of milliseconds; the real ones take ~30 s), wait for it with `job.waitUntilFinished(queueEvents)`, and obliterate the email queue in `beforeEach`.
7. One HTTP smoke test of the happy path: quote → place order → pay → webhook → `paid`.
8. Outbox relay: a row published, then its `published_at` reset to `null` (a relay crash after enqueueing), then published again → exactly one job in the queue. Build the testing module from `AppConfigModule`, `QueuesModule`, `PrismaModule` and `OutboxRelay`, not `WorkerModule`, so no timers run; empty the test queues in `beforeEach` with `obliterate` (completed and failed jobs too).
9. Payment request, retries exhausted: with a provider that always fails (`ProviderUnavailableError`), `process()` called with a job on its last attempt → attempt `failed` (`provider_unavailable`), order `failed`. Build the testing module from `AppConfigModule`, `PrismaModule`, `OrdersModule`, the processor and a stub `PaymentProvider`; no BullMQ worker runs.

## How to write them

- Each test creates its own data with small factory helpers. Never rely on the seed.
- Shared test helpers live in `backend/test/helpers/`, are imported as `@test/helpers` (alias in `tsconfig.json`; `jest.config.ts` reads it, `test/jest-e2e.json` maps it by hand), and are used by both unit and integration tests. Only test code may import `@test/*`: the build doesn't rewrite the alias.
  - `@test/helpers` holds helpers safe for unit tests (no app, no database).
  - `@test/helpers/e2e` holds integration helpers: `createTestApp()` (`ApiModule` + `configureApi`, no port; close it in `afterAll`), `truncateAll(prisma)` (refuses any database whose name doesn't end in `_test`) and the factories `createCustomer`, `createProduct`, `createCoupon`. Never re-export them from `@test/helpers`: they load the generated Prisma client, which the unit Jest config can't resolve, so `npm test` would break and would need a database.
- Test the behaviour named above, through the module's public API, not private helpers.
- Race tests start both requests together (`Promise.all`) and assert on the outcome counts and the final database state.
- Workers and the relay are tested by calling their processing functions directly, not by waiting on timers. The exception is item 6, which needs BullMQ's retry and failed-set handling and so runs a real worker (still no timers).
- Every assertion that matters checks the database state, not only the HTTP response.

## Setup and commands

- Integration tests use a separate database, `fena_test` (same Postgres container), and Redis database 1, configured in `backend/.env.test`.
- `test/jest-e2e.json`:
  - `globalSetup` loads `.env.test` and runs `prisma migrate deploy`, which creates `fena_test` if it's missing and applies the migrations, CHECK constraints included. Never `migrate reset`: it drops the database it points at.
  - `setupFiles` loads `.env.test` with `override` in every test file, before app modules are imported, so a developer's shell or `backend/.env` can't point tests at the dev database.
  - `maxWorkers: 1`: test files share one database.
  - `moduleNameMapper` strips `.js` from relative imports (the generated Prisma Client imports `./x.js`).
- Call `truncateAll` in `beforeEach`, not after: a failed test leaves its data for inspection.
- Requires Node.js 24.9 or later (`.nvmrc`): Jest needs it to load Nest 12, which is ESM-only.
- Commands (from `backend/`):
  - unit tests: `npm test`
  - one file: `npm test -- path/to/file.spec.ts`
  - integration tests: `npm run test:e2e`
