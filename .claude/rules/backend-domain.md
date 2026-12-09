---
paths:
  - "backend/src/**/*.ts"
---

# Backend domain rules

The reasons behind each rule are in `docs/DECISIONS.md`.

## Order status

- Only `paymentStatus` is stored: `unpaid | processing | failed | paid | expired | refunding | refunded`. `orderStatus` is computed in code, never stored:
  - `unpaid | processing | failed` → `awaiting_payment`
  - `paid | refunding` → `confirmed`
  - `expired | refunded` → `cancelled`
- Transitions, enforced in one state-machine function (anything else is rejected):
  - `unpaid → processing` (Pay)
  - `processing → paid | failed` (provider result)
  - `failed → processing` (customer retries: new attempt)
  - `unpaid | failed → expired` (deadline)
  - `paid → refunding → refunded`, or `refunding → paid` if the refund fails
  - `processing → expired` is **not** allowed: a payment that fails after the deadline goes `processing → failed → expired`, two transitions in one transaction
- Side effects, in the **same transaction** as the transition:
  - `processing → paid`: `customer.completedOrdersCount += 1`, outbox row `confirmation_email`
  - `refunding → paid` (failed refund): nothing (no counter change, no email)
  - `→ expired`: `customer.abandonedOrdersCount += 1`, release stock (`inStock += qty` per item), release coupon (`expired = false`)
  - `→ refunded`: nothing else (no counter change, no restock, coupon stays used)
- Apply every transition with a conditional update: `UPDATE ... WHERE id = $1 AND payment_status = <expected>`. Zero rows updated means another process won: handle it, never overwrite.

## Expiry

- `expiresAt = createdAt + 10 min`, fixed; failed attempts don't extend it.
- Compare times in SQL against `now()` (database clock), never against the app's clock.
- The API rejects Pay after `expiresAt`. A `processing` order at the deadline is not expired: it waits for the provider. If that answer is `failed` and the deadline has passed, the order goes `processing → failed → expired`: two transitions in one transaction, with the expiry side effects.
- Overdue means `expires_at <= now()`: the exact complement of Pay's `expires_at > now()`.
- `OrderExpiryService.expireIfOverdue(tx, orderId)` (`orders/services/order-expiry.service.ts`) is the single `→ expired` path, for the sweeper and the webhook's `processing → failed → expired`: a conditional `UPDATE … SET payment_status = 'expired', updated_at = now() WHERE id AND payment_status = ANY(<sources of expired in the state machine>) AND expires_at <= now()` (raw SQL skips `@updatedAt`); 0 rows → `false`, no side effects. Then, in lock order: `ProductsService.releaseStock` (sorted by product id), `CouponsService.release`, `CustomersService.incrementAbandonedOrders`.
- The worker's sweeper (`orders/jobs/order-expiry.job.ts`, `OrderExpiryService.expireOverdue()`) expires overdue `unpaid` / `failed` orders, at most 500 per tick, oldest first, one transaction per order; a failing order is logged and doesn't stop the rest. It runs every 10 s on `@Cron` (`waitForCompletion`) in every worker, never as a BullMQ repeatable job: expiry must work when Redis is down or has lost its data. Each order moves with a conditional update, so N workers never double-apply.

## Order creation and quote

- `POST /api/orders` (+ `Idempotency-Key`, a UUID) → `201`, for a new order and for a replay. Validation first (body schema; missing or non-UUID key → `400`), then **lock → look up → act** in one transaction (`orders/services/order-creation.service.ts`):
  1. find the customer by email (lowercased);
  2. `pg_advisory_xact_lock(hashtextextended('<customerId>:<key>', 0))` via `$executeRaw` (`$queryRaw` can't read the `void` result);
  3. look up `(customerId, idempotencyKey)`: same `requestHash` → return that order; different → `IDEMPOTENCY_KEY_REUSED` (`422`);
  4. price from scratch with `OrderPricingService` (never trust client totals or the quote);
  5. `ProductsService.reserveStock(tx, items)`: one conditional decrement per product (`WHERE in_stock >= q OR allow_selling_when_out_of_stock`) in sorted id order; try them all, then `OUT_OF_STOCK` listing every short id;
  6. `CouponsService.reserve(tx, …)`: `SET expired = true WHERE id AND customer_id AND expired = false`; 0 rows → `COUPON_NOT_AVAILABLE`;
  7. insert the order and items with the snapshot, `idempotencyKey` and `requestHash`; `createdAt` and `expiresAt` (+10 min) both from the database's `now()`.

  Any error rolls back the whole transaction. Don't catch `P2002` here: after the lock, a unique violation is a bug. `requestHash` = SHA-256 of email, `couponCode` and items sorted by `productId`. After creation an order is immutable except for `paymentStatus`. No `expectedTotalMinor`: the customer sees the final total before paying.
- `OrderView` (`orders/services/order.view.ts`) never includes the customer id, email, idempotency key or request hash. `lastAttempt` = the newest attempt (`createdAt desc, id desc`) as `{ type, status, failureReason } | null`; never an attempt's `idempotencyKey` or `simulatedOutcome`.
- Request schema (`orders/http/dto/order-request.dto.ts`, shared by quote and creation): strict objects (unknown keys → `400`); `email` trimmed, lowercased, ≤ 254 chars; `items` 1–50, `productId` trimmed and non-empty, `quantity` integer 1–99, repeated `productId` → `400`; `couponCode` optional, trimmed, uppercased, 1–50 chars.
- Pricing service (`orders/services/order-pricing.service.ts`) takes the db client (`Prisma.TransactionClient`): loads customer, products, coupon, calls `priceOrder`. No stock check there: creation reserves stock with the conditional UPDATE.
- `POST /api/orders/quote { email, items, couponCode? }` → `200`: the pricing service plus an advisory stock check (`OUT_OF_STOCK` lists all short ids, skips `allowSellingWhenOutOfStock`). **No writes**, no reservations. Never returns the customer's name, id or other coupons.
- Order reads (`orders/services/order-query.service.ts`), no writes:
  - `GET /api/orders/:id` → `200 OrderView`; non-UUID id → `400`; unknown → `404 ORDER_NOT_FOUND` (`details.orderId`).
  - `GET /api/orders?email=` → `200 OrderSummaryView[]` (`[]` for a customer with no orders), sorted `createdAt desc, id desc`, at most 50 (no pagination, documented limitation). Same `emailSchema` as the request body; missing or invalid email → `400`; unknown email → `404 CUSTOMER_NOT_FOUND`.
  - `OrderSummaryView` (`orders/services/order-summary.view.ts`): `id, createdAt, expiresAt, paymentStatus, orderStatus, currency, totalMinor, itemCount`; `itemCount` = Σ `quantity` (units, not lines).
- Errors about products list every affected id, not just the first (`PRODUCT_NOT_FOUND`, `OUT_OF_STOCK`, `PRICE_NOT_AVAILABLE`: `details.productIds`).

## Pricing (pure functions in `orders/domain/pricing.ts`; never in the frontend)

- Currency = `customer.orderCurrency`; VAT country = `customer.deliveryCountry`.
- VAT: destination standard rate from a constant map `{ GB: 2000, IE: 2300 }` (basis points).
- Line subtotal = price × qty → line discount = `Math.round(subtotal * coupon.discountPercentBps / 10000)` on eligible lines only → net = Σ → VAT = `Math.round(net * vatRateBps / 10000)` once per order → total = net + VAT.
- A product with no `ProductPrice` row for the currency can't be ordered.

## Coupons

- One per order, entered by code, looked up by exact `(customerId, code)`. Codes are trimmed and uppercased by the API and the seed; never use Prisma's `mode: 'insensitive'`.
- Unknown, another customer's, expired and used coupons all give the same `COUPON_NOT_AVAILABLE` with no details (no probing of codes without auth).
- Eligible = belongs to the customer, not `expired`, and its category matches at least one line (`null` = all lines). The discount applies only to matching lines.
- Never list a customer's coupons in the API.

## Pay, refund, webhook

- `POST /api/orders/:id/pay` and `/refund`, body strict `{ simulatedOutcome: 'success' | 'failure' }` (+ `Idempotency-Key`) → `202 OrderView`, for a new request and for a replay. `orders/services/payment-request.service.ts`: `pay()` and `refund()` share one private method, one transaction:
  1. `SELECT payment_status FROM orders WHERE id = $1 FOR UPDATE` (serialises concurrent requests for the order; without it a simultaneous duplicate gets `409` instead of a replay); no row → `ORDER_NOT_FOUND`;
  2. look up the attempt by `(orderId, idempotencyKey)`: same `type` and `simulatedOutcome` → replay (current `OrderView`); otherwise `IDEMPOTENCY_KEY_REUSED` (`422`);
  3. conditional `UPDATE orders SET payment_status = <target>, updated_at = now() WHERE id AND payment_status = ANY(sourcesOf(<target>))`; Pay (`→ processing`, from `unpaid | failed`) also requires `expires_at > now()`; Refund is `paid → refunding`. 0 rows → `409 ORDER_NOT_PAYABLE` / `ORDER_NOT_REFUNDABLE`, `details: { paymentStatus }`;
  4. insert `PaymentAttempt` (`type: payment | refund`, `pending`, `amountMinor = totalMinor`: full payments and refunds only) and outbox row `payment_requested` / `refund_requested { attemptId }`.
- `POST /webhooks/payments { eventId, attemptId, outcome: 'succeeded' | 'failed' }` → `200` (`orders/http/payment-webhooks.controller.ts`, `orders/services/payment-settlement.service.ts`). Schema not strict (providers add fields); `eventId` from `pgStringSchema`, 1–255 chars, not trimmed; `attemptId` a UUID. Processed synchronously (one short transaction).
  1. Before the transaction: unknown `attemptId` → `400 PAYMENT_ATTEMPT_NOT_FOUND`.
  2. In one transaction: `processedWebhookEvent.createMany({ skipDuplicates: true })`; count 0 → duplicate, `200`, stop.
  3. `settle(tx, attemptId, result)`: `UPDATE payment_attempts SET status, failure_reason, completed_at = now() WHERE id AND status = 'pending' RETURNING order_id, type`. 0 rows → `false`, no effects; if the stored outcome differs from the reported one, log an error (manual review: possible charge on a failed order).
  4. Order transition from the explicit map in `orders/domain/settlement-transitions.ts` (payment `processing → paid | failed`, refund `refunding → refunded | paid`; never `sourcesOf('paid')`, which includes both): `assertTransition`, then `UPDATE orders … WHERE id AND payment_status = <from>`. 0 rows → `InvariantViolationError` (rolls back).
  5. Only `processing → paid` adds `completedOrdersCount + 1` and the `confirmation_email` outbox row. After `processing → failed`: `OrderExpiryService.expireIfOverdue(tx, orderId)`.
- `failure_reason`: `declined` (webhook), `provider_rejected` / `provider_unavailable` (worker, via `PaymentSettlementService.fail(attemptId, reason)`, same `settle` in its own transaction).
- Confirmation emails go to the customer's **current** email. Email never delays or changes payment status.
- `simulatedOutcome` (`success | failure`) is acted on only by `MockPaymentProvider`. The one domain read is the replay comparison in `PaymentRequestService` (same request = same body). Never return it from the API. Mock webhooks are not signed (documented limitation).
- Without authentication, orders are looked up by email or id (documented production gap).

## Idempotency

- Mutating endpoints require an `Idempotency-Key`, stored as a unique column on the row the request creates (`Order`, `PaymentAttempt`).
  - Retry with the same key → return the existing row.
  - Missing key → `400`. Same key, different body (request hash mismatch for creation; different `type` or `simulatedOutcome` for Pay/Refund) → `422`.
  - Lock → look up → act: take a lock first (advisory lock on `(customer, key)` for creation; the order row `FOR UPDATE` for Pay/Refund), then look up the key, then act. The unique index is only a safety net; never catch its `P2002`.
- Lock order, everywhere: attempt → order → products (sorted by id) → coupon → customer. Settlement locks the attempt, then its order; Pay/Refund lock the order and only insert a new attempt. The sweeper expires each order in its own transaction.
- Provider calls use the attempt id as the idempotency key, so retries reuse it.
- Workers re-check state before acting (e.g. skip an attempt that is no longer `pending`).

## Outbox, queues, retries

- The API never calls the payment provider or the mailer, and never enqueues jobs. **The relay in the worker is the only publisher**: on a `@Cron` tick every ~1 s in every worker (not a BullMQ repeatable job) it selects unpublished rows with `FOR UPDATE SKIP LOCKED` (`$queryRaw`), enqueues each with `jobId = outbox id`, then sets `published_at`.
- Outbox payloads hold ids only (`{ attemptId }`, `{ orderId }`); the worker reads current data.
- Timers (`@Cron`) only trigger a check against the database; a deadline or any state is never held in a timer (no `setTimeout` per order).
- Queues (`src/queues/`, names in `queue-names.ts`, options in `queues.module.ts`), both with `removeOnFail: false` and completed jobs kept for a day (`removeOnComplete: { age: 86400 }`) so a re-enqueued duplicate is ignored:
  - `payment-requests`: 5 attempts, exponential backoff from 1 s;
  - `email`: 5 attempts, exponential backoff from 2 s;
  - `mock-provider-webhooks` (the simulated provider's own queue, filled by `MockPaymentProvider`, not the relay): 10 attempts, exponential backoff from 1 s, 2 s delay, `jobId` = the idempotency key.
- Two kinds of retry, never mix them:
  - customer retry after a decline = new Pay request = new `PaymentAttempt` row; declines are never retried automatically;
  - technical retry (timeout, network, 5xx, 429) = BullMQ retries the **same job** for the **same attempt** (`attempts` + exponential `backoff`; counter `job.attemptsMade` in Redis). Permanent errors (4xx) throw `UnrecoverableError` (attempt `failed`, `provider_rejected`). When retries run out: attempt `failed` (`provider_unavailable`), order `processing → failed` (then `failed → expired` in the same transaction if past the deadline).
  - `orders/jobs/payment-request.processor.ts` (concurrency 10): skip an attempt that is no longer `pending`; only `provider.request()` sits in the `try`; log every failed call as `call n/max`; `ProviderRejectedError` → `fail(provider_rejected)` + `UnrecoverableError`; any other error → on the last call (`job.attemptsMade + 1 >= job.opts.attempts`) `fail(provider_unavailable)`, always rethrow. Save `providerReference` after the `try`. Never give up in `@OnWorkerEvent('failed')`: it fires once, after the job is in the failed set, so a crash there leaves the order `processing` for good.
- `orders/jobs/confirmation-email.processor.ts` (concurrency 10): `ConfirmationEmailService.build(orderId)` (`orders/services/`, plus `confirmation-email.view.ts`) reads the order and the customer's current name and email and builds plain text. Amounts are formatted with `Intl.NumberFormat` (order currency, locale from `deliveryCountry`); display only, never a calculation. It returns `null` when the order is missing, and the processor then throws `UnrecoverableError` (a bug). `idempotencyKey = order-confirmation/<orderId>`. Only `mailer.send()` sits in the `try`. Log every failed call as `call n/max`. `MailerRejectedError` → `UnrecoverableError`. On the last call or a rejection, log an error that the job goes to the failed set (DLQ). Always rethrow. Nothing else happens on failure (email never changes the order), and there is no `@OnWorkerEvent('failed')`. The email is sent even if the order was refunded since.
- Exhausted email jobs stay in BullMQ's failed set (the DLQ). `src/scripts/retry-failed-emails.ts` (`npm run email:retry-failed`) replays it with `job.retry('failed', { resetAttemptsMade: true, resetAttemptsStarted: true })`; without the reset a replayed job gets a single call.

## Module structure

Folders by feature; inside a feature, subfolders by who uses the code. Where a file lives and where it's registered are separate: feature modules export services only, and the two entry-point modules register controllers and processors.

```
src/
├── main.ts, worker.ts          entry points
├── config/, prisma/            shared infrastructure
├── validation/strings.ts       shared Zod schemas, plain Zod only (pgStringSchema: rejects NUL, which Postgres text can't store)
├── errors/domain-error.ts      DomainError and its codes (no HTTP)
├── errors/invariant-violation.error.ts  InvariantViolationError: a bug, answered 500 (no HTTP)
├── errors/http/                DomainError → status map, validation exception, global exception filter (API only)
├── api/api.module.ts           imports feature modules; lists every controller (http/)
├── api/configure-api.ts        configureApi(app): /api prefix, validation pipe, exception filter; used by main.ts and integration tests
├── worker/worker.module.ts     imports feature modules, QueuesModule and ScheduleModule.forRoot(); lists every processor and job (jobs/)
├── queues/                     queue names + QueuesModule (BullMQ connection, queues, job options); imported only by WorkerModule
├── orders/                     orders, payment attempts, state machine, pricing
├── products/                   products, prices, stock reservation
├── customers/                  customer lookup by email, order counters, coupons
├── outbox/                     outbox writes (services/) and the relay (jobs/)
├── payment-provider/           PaymentProvider abstract class (DI token) + errors, MockPaymentProvider, jobs/ (mock webhook sender); imported only by WorkerModule
├── mailer/                     Mailer abstract class (DI token) + errors, MockMailer; imported only by WorkerModule
└── scripts/                    one-off operator scripts run with tsx (npm scripts), excluded from the build; plain BullMQ/Prisma, no Nest context
```

Inside a feature, e.g. `orders/`:

```
orders/
├── orders.module.ts   providers and exports only: no controllers, no processors
├── domain/            pure logic: no Nest, no Prisma, no I/O (pricing.ts, order-state-machine.ts, their .spec.ts)
├── services/          use cases: transactions, DB access through PrismaService, outbox writes
├── http/              controllers + dto/; registered only in ApiModule
└── jobs/              BullMQ processors and the expiry sweeper; registered only in WorkerModule
```

- Create a subfolder only when it gets a file; when it exists, it has the same name and meaning in every feature.
- Feature modules depend one way: `orders/` may import `products/`, `customers/` and `outbox/`; none of them imports `orders/`. No `forwardRef`, and no `index.ts` barrels for modules or providers.
- Every request string that reaches the database starts from `pgStringSchema` (`src/validation/strings.ts`), so a NUL character (U+0000, `\0`; not JS `null`) gives `400`, not a `500` from Postgres.
- Import rules:
  - `domain/` imports only types, `src/errors/domain-error.ts` and `src/errors/invariant-violation.error.ts`.
  - `services/` may import `domain/`, `prisma/`, `src/errors/domain-error.ts`, `src/errors/invariant-violation.error.ts`, and other features' services (through their modules' exports); never `http/`, `jobs/` or `src/errors/http/`.
  - `http/` and `jobs/` import `services/` (and `dto/`); never each other.
  - `orders/jobs/` may import `payment-provider/` (the abstract `PaymentProvider` and its errors), never `MockPaymentProvider`. `payment-provider/` never imports `orders/`.
  - `orders/jobs/` may import `mailer/` (the abstract `Mailer` and its errors), never `MockMailer`. `mailer/` never imports `orders/`.
  - `jobs/` may import `src/queues/` (queue names, `job-calls.ts`: `callCount`, `isLastCall`, `errorMessage`).
  - `http/` and `jobs/` may import `src/validation/`; `validation/` imports only `zod`.
  - `ApiModule` never references `jobs/`; `WorkerModule` never references any `http/` folder, `src/errors/http/` included.
- API conventions (reasons in `docs/DECISIONS.md`, "API conventions"):
  - Routes are under `/api`, except `/health` and `/webhooks/*`.
  - Validate with Zod schemas on the parameter (`@Body({ schema })`, `@Param('id', { schema })`); the global `StandardSchemaValidationPipe` answers `400 VALIDATION_ERROR`.
  - Business errors: throw `DomainError(code, details?)`, never an `HttpException`. A new code needs a status in `src/errors/http/domain-error-http.ts` (the compiler enforces it).
  - A broken invariant (a bug, e.g. `assertTransition` on a forbidden transition) throws `InvariantViolationError`, never a `DomainError`: the filter logs it and answers `500 INTERNAL_ERROR` without details.
  - Every error body is `{ code, message, details? }`; unknown errors are `500 INTERNAL_ERROR` without internals.
  - Response types are `<Name>View`, returned by services and built from an explicit Prisma `select` (a new column never reaches the API by accident); never return a full row. `Dto` names are only for request schemas in `http/dto/`.
    - A View that is the payload of a `select` (no mapper) is defined in the service file.
    - A View built by a mapper lives with its mapper in a sibling `services/<name>.view.ts` (e.g. `quote.view.ts`: `QuoteView`, `toQuoteView`), never in `http/`.
  - No pagination on the catalog (documented limitation).
- No repository layer: services use `PrismaService` directly. Services own the transactions; helpers that take part in one receive the transaction client (`tx: Prisma.TransactionClient`) as a parameter, e.g. `reserveStock(tx, items)`.
  - A method that takes the db client (`db` / `tx`) uses only it for queries, never `this.prisma`: a query through `this.prisma` runs outside the caller's transaction and doesn't roll back with it.
- BullMQ processors (`@Processor`) are registered only in `WorkerModule`. `ApiModule` registers no queues and no processors, and never imports `QueuesModule` or `ScheduleModule`.
- `PrismaService` disconnects in `onApplicationShutdown`, not `onModuleDestroy`, so BullMQ jobs, cron ticks and HTTP requests in flight finish first.
- External services sit behind interfaces (`PaymentProvider`, `Mailer`); mocks implement the same interface as real adapters would.
- `PrismaClient` is created once per process (`PrismaService`): `new PrismaClient({ adapter: new PrismaPg({ connectionString, options: '-c timezone=UTC' }) })`, imported from `src/generated/prisma/client`. Keep the UTC session pin: in a session with another time zone the adapter shifts `timestamptz` values by the offset, so deadlines would be off by hours (`docs/DECISIONS.md`, "Schema conventions" #3).
- Raw SQL uses the database's snake_case names (`orders.payment_status`, `products.in_stock`).
- Prisma errors: neither a unique violation `P2002` nor a CHECK violation `P2039` is ever caught (both mean a bug). Duplicate webhooks stop at `createMany` + `skipDuplicates` (`ON CONFLICT DO NOTHING`), not at a caught `P2002`.