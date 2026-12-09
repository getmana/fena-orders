# Decisions, assumptions and limitations

The brief leaves some requirements open on purpose. This file records what was decided, why, and what was left out. Format: **decision**, then the reason and the alternative considered where it matters.

## Data model

1. **Existing ids are kept.** Customers and products keep the string ids from the provided data. Tables owned by the Orders module use **UUIDv7** (`@default(uuid(7))`, Prisma ≥ 5.18): time-ordered, so they index well, and not enumerable like sequential numbers.
2. **Customer email is unique**, stored trimmed and lowercased; lookups are case-insensitive. An order needs an existing customer with that email.
3. **Coupons are their own table with a `customerId` foreign key** (one customer, many coupons), `@@unique([customerId, code])`. In the source data each coupon belongs to one customer, so no junction table is needed. The brief's coupons have no id, so each gets a generated UUIDv7. The percentage is stored as `discountPercentBps` (basis points: 15% = `1500`; the seed multiplies `discountPercentage` by 100), which also holds values like 12.5% without floats.
4. **Prices are a `ProductPrice` child table** `(productId, currency, amountMinor)` with primary key `(productId, currency)`. In the source, `priceList` is a nested value object, not an entity. A missing price means the product can't be bought in that currency. Alternative: two columns on `Product`. The table was chosen so that adding a currency doesn't add columns. A new currency still needs an enum migration plus VAT and payment work.
5. **Seed data keeps the brief's original shape** (`seed-data.json` with nested `priceList` and `discountCoupons`). The seed script is the only adapter between that shape and the schema. It upserts, so running it twice is safe. The demo customers and products are listed in the README.
6. **`completedOrdersCount` and `abandonedOrdersCount` are kept.** They're updated with an atomic increment **in the same transaction as the status transition**, mapped from `paymentStatus`:
   - `processing → paid` → `completedOrdersCount + 1` (not `refunding → paid` after a failed refund: see "Payments, outbox and idempotency" #8)
   - `expired` → `abandonedOrdersCount + 1`
   - `refunded` → no change (the count means "ever paid")

   Why not derive them from orders: the seeded counts include history that doesn't exist in the `orders` table.
7. **Money is stored as integer minor units; money-related rates and percentages (VAT, coupon discounts) as integer basis points.** Never floats in money calculations. Dev-only settings such as `MOCK_*_FAILURE_RATE` are probabilities from 0 to 1.

## Schema conventions

1. **Prisma 7** (the current stable major; Prisma 8 is still a release candidate). The database URL lives in `prisma.config.ts`, the generator is `prisma-client` with an explicit `output` and `moduleFormat = "cjs"` (NestJS compiles to CommonJS), and `PrismaClient` is created with the `@prisma/adapter-pg` driver adapter. Prisma 7's `migrate dev` no longer runs `prisma generate` or the seed, so `package.json` has a `postinstall` script that generates the client and a `db:setup` script (`migrate deploy` + `db seed`) for a fresh database.
2. **camelCase in TypeScript, snake_case in Postgres** through `@map` / `@@map` (e.g. `totalMinor` → `total_minor`, `Order` → `orders`). The raw SQL this project needs (`FOR UPDATE SKIP LOCKED`, conditional updates, `CHECK` constraints) then reads as ordinary Postgres, without quoted camelCase names.
3. **Timestamps are `timestamptz`**, so comparisons with `now()` don't depend on the server's time zone. **`PrismaService` also pins every database session to UTC** (`options: '-c timezone=UTC'` on the `@prisma/adapter-pg` adapter). In a session with another time zone (a server or database default), the adapter stores and reads `timestamptz` values shifted by that offset, so `expiresAt` and other deadlines would be off by hours. Pinning the session makes this independent of how the host or the database is configured.
4. **`ProcessedWebhookEvent.attemptId` is a real foreign key**: a webhook for an unknown attempt is rejected (`400`) before any transaction.
5. **The outbox index is a plain `(publishedAt, createdAt)`.** A partial index on unpublished rows would be smaller at scale; noted for production.
6. **Database errors:** no code catches a unique violation (Prisma `P2002`). Idempotency replays are found by a lookup under a lock (see "Payments, outbox and idempotency" #1), and a duplicate webhook is stopped by `INSERT … ON CONFLICT DO NOTHING` (Prisma `createMany` with `skipDuplicates`), which inserts nothing instead of failing (#6). A `P2002` therefore means a bug, like a `CHECK` violation (`P2039`); neither is caught.

## Code structure

1. **Folders by feature, following the NestJS feature-module convention:** `orders/`, `products/`, `customers/`, `outbox/`, `payment-provider/`, `mailer/`, plus shared `config/` and `prisma/`. The names follow the brief's vocabulary ("products", "customers").
2. **Inside a feature, subfolders by who uses the code:** `domain/` (pure logic: pricing, state machine, no Nest or Prisma), `services/` (use cases: transactions, database access, outbox writes), `http/` (controllers and DTOs, used only by the API process) and `jobs/` (processors and the expiry sweeper, used only by the worker process). A subfolder exists only when it has files, and it means the same thing in every feature.
3. **Where a file lives and where it's registered are separate.** Feature modules export services only. `ApiModule` registers every controller and `WorkerModule` every processor, so the worker never loads HTTP code and the API never runs jobs. Imports go one way: `http/` and `jobs/` depend on `services/`, which depends on `domain/`; never the reverse.

   Alternatives considered: separate top-level `api/` and `worker/` trees holding all controllers and processors (clear process split, but one feature's code ends up in three places); full hexagonal layout with ports and adapters (the same idea with more ceremony than four features need); one folder per use case (good in large codebases, but these use cases share the state machine and transactions).
4. **No repository layer: services use `PrismaService` directly**, as in the NestJS Prisma recipe. Prisma's client is already a typed data-access layer, there is one ORM, and the logic that matters is tested against a real database (transactions, row locks and unique indexes can't be tested with mocks). The separation that matters is kept differently: pricing and the state machine are pure functions with unit tests, and services own the transactions, passing the transaction client to helpers such as `reserveStock(tx, items)`. A method that receives the transaction client queries only through it, never through `this.prisma`: such a query would run on another connection, outside the transaction, and survive a rollback. Alternative considered: an ambient transaction held in `AsyncLocalStorage` (e.g. `@nestjs-cls/transactional`), which keeps signatures clean but hides which queries take part in a transaction and adds a dependency. Alternative: service → repository → Prisma, worth it when the ORM may change or a large domain needs unit tests with mocked data access; here it would double the files and mostly forward calls.

## API conventions

1. **Validation uses Zod through Nest's `StandardSchemaValidationPipe`**, bound globally. The type of a validated parameter is inferred from its schema, so there are no DTO classes or decorator metadata to keep in sync, and the same schemas can later describe the API in Swagger or be shared with the frontend. Alternative: `class-validator` DTOs, Nest's older default, which need a class plus decorators per field and have `null` pitfalls (`@IsOptional()` lets `null` through).
2. **Every route is under `/api`**, except `/health` (load balancers and probes expect a fixed root path) and `/webhooks/*` (the provider is configured with a fixed URL). The prefix matches the Next.js `/api/*` path, so the frontend forwards requests unchanged, and it separates application routes from infrastructure ones.
3. **Every error response is `{ code, message, details? }`.** `code` is stable and machine-readable; the frontend branches on it, never on `message`. One global exception filter (`src/errors/http/`) builds it:
   - a `DomainError` gets its status from a `Record<DomainErrorCode, …>`, so a new code without a status fails to compile; `details` is the error's own details:

     | Status | Codes |
     |---|---|
     | `400` | `PAYMENT_ATTEMPT_NOT_FOUND` (webhook for an attempt we never issued) |
     | `404` | `PRODUCT_NOT_FOUND`, `CUSTOMER_NOT_FOUND`, `ORDER_NOT_FOUND` |
     | `409` | `OUT_OF_STOCK`, `ORDER_NOT_PAYABLE`, `ORDER_NOT_REFUNDABLE` |
     | `422` | `PRICE_NOT_AVAILABLE`, `COUPON_NOT_AVAILABLE`, `COUPON_NOT_APPLICABLE`, `IDEMPOTENCY_KEY_REUSED` |

   - failed validation is `400 VALIDATION_ERROR` with `details = [{ path, message }]` (`path` like `items.0.quantity`, at most 20 entries);
   - any other `HttpException` (unknown route, malformed JSON, health `503`) keeps its status, with the status name as `code` (`NOT_FOUND`, `BAD_REQUEST`, `SERVICE_UNAVAILABLE`);
   - anything else is logged with its stack and answered `500 INTERNAL_ERROR`, with no internal details. This includes `InvariantViolationError` (`src/errors/`), thrown when our own code breaks an invariant, e.g. a `paymentStatus` transition the state machine forbids. Every transition runs as a conditional update over the statuses the state machine allows, so a client can't cause one; it means a bug, not a request to fix. It is deliberately not a `DomainError`, so it isn't part of the API's error vocabulary.

   `DomainError` itself knows nothing about HTTP, so domain code and the worker never depend on the HTTP layer.
4. **Responses are `<Name>View` types returned by services, never full rows.** A View built directly from an explicit Prisma `select` (e.g. `ProductView`) stays in its service file: the type is the select's payload, so there is nothing else to keep. A View built by a mapper from several records (e.g. `QuoteView`) lives with its mapper in a sibling `services/<name>.view.ts`, so the service keeps only the use case and the response shape changes in one place. Not in `http/`: services return Views, and `services/` never imports from `http/`.

## Orders

1. **An order is a financial record.** It keeps **foreign keys** to what the system still acts on (`customerId` for counters and listing, `productId` to release stock, `couponId` to release the coupon) and **snapshot fields** for history: currency, delivery country, VAT rate, coupon terms (`couponCode`, `couponPercentBps`, `couponCategory`), product name, category and unit price per line.
2. **Computed amounts are stored**, not only their inputs: per line `subtotalMinor` and `discountMinor`; per order `subtotalMinor`, `discountMinor`, `vatMinor`, `totalMinor`. Discounts and VAT are results of rounding, and an order must keep the numbers it was charged with even if the pricing code changes. Net (`subtotal − discount`) is not stored because it's a plain subtraction. Alternative: store inputs only and recompute on read. That's smaller, but an old order could show a different total after a code change.
3. **The customer's email is not copied to the order.** Confirmation emails go to the customer's current email.
4. **One line per product:** `OrderItem` has primary key `(orderId, productId)`. The API rejects a request with repeated product ids with `400`. The frontend cart, keyed by product id, can't produce one, but the API validates anyway because any client can call it.
   **Request caps** (shared by `POST /orders/quote` and `POST /orders`): 1 to 50 lines, quantity an integer from 1 to 99, email at most 254 characters (the practical limit for an address), coupon code 1 to 50 characters. Unknown keys are rejected with `400`. `email` is trimmed and lowercased; `productId` is trimmed, and the repeated-id check runs after trimming. The caps bound the work one request can cause and stop obvious mistakes (a quantity of 10 000); they're business-tunable constants in the request schema.
5. **Database `CHECK` constraints**: amounts ≥ 0, `quantity > 0`, `discount ≤ subtotal`, `subtotal = unit price × quantity`, `total = subtotal − discount + vat`, coupon snapshot all-or-nothing, no discount without a coupon, coupon percentage in (0, 100%], `completedAt` set exactly when an attempt has an outcome. They're a last safety net against bugs, not input validation: user errors are rejected earlier with `400`, and a violated constraint means a bug in our code. Prisma's schema can't express them, so they were written by hand at the end of the first migration (`prisma/migrations/<timestamp>_init/migration.sql`, created with `prisma migrate dev --create-only`). That migration is their only source; a later change to a constraint goes into a new migration. No constraint is put on `products.in_stock`: negative stock is a valid backorder, and the products table belongs to the product module.
6. **Deletes:** `Restrict` from orders to customers, products and coupons, and from attempts to orders, because financial records must keep their references; `Cascade` only from an order to its items and from a product to its prices.
7. **Time comparisons happen in SQL** (`expires_at <= now()` in the sweeper, `expires_at > now()` in the Pay update), so the database clock is the single reference across instances. The two are exact complements: at the deadline instant Pay is refused and the order can expire, so an order is never in a state where it can neither be paid nor expired.
8. **Left out on purpose:**
   - `orderStatus` (computed in code);
   - status timestamps such as `paidAt`;
   - a human-readable order number;
   - a `version` column (transitions already use conditional updates on `paymentStatus`).

## Payments, outbox and idempotency

1. **Idempotency keys are stored on the row the request creates** (option B), not in a generic table:
   - `POST /orders`: `Order.idempotencyKey` + `Order.requestHash`, `@@unique([customerId, idempotencyKey])`;
   - `POST /orders/:id/pay` and `/refund`: `PaymentAttempt.idempotencyKey`, `@@unique([orderId, idempotencyKey])`.

   **Order creation is lock → look up → act**, in one transaction:
   1. find the customer by email;
   2. `pg_advisory_xact_lock(hashtextextended('<customerId>:<key>', 0))`: a transaction-scoped lock on this key, released at commit or rollback;
   3. look up the order by `(customerId, key)`: same request hash → return it (`201`, a replay); different hash → `422 IDEMPOTENCY_KEY_REUSED`;
   4. otherwise price, reserve stock and the coupon, and insert the order.

   Why: two identical requests that arrive at once both pass step 3 if nothing serialises them, then both reserve stock and the coupon. With the lock, the second waits at step 2 until the first commits, then finds its order at step 3 (Read Committed: each statement sees what was committed before it started) and replays it. A duplicate gets the same order, never a `409` or a `422` caused by its own twin's reservation. The unique index on `(customer_id, idempotency_key)` stays as a safety net: after the lock, a `P2002` means a bug and isn't caught. The 64-bit hash can collide; that only makes two unrelated requests wait for each other, because step 3 uses the real key.

   Rejected alternatives:
   - *Let the second insert hit the unique index, then look the order up again after the failure.* The first failure is often not the unique index: the duplicate first blocks on the same stock or coupon row and fails with `OUT_OF_STOCK` or `COUPON_NOT_AVAILABLE` once the first commits. To replay correctly it would have to catch every error, start a new transaction (the failed one is aborted) and look up the key. The duplicate also does all the work only to throw it away.
   - *Lock the customer row* (`SELECT … FOR UPDATE`). It works, but it serialises all of a customer's orders, not only duplicates, and it puts the customer row first in the lock order, while counters lock it last (see #10).

   **Pay and refund** follow the same idea with a row lock, because the order already exists: `SELECT … FOR UPDATE` the order first, then look up the attempt by `(orderId, key)`, then run the conditional status update. Without the row lock, a simultaneous duplicate would miss the attempt (not committed yet), then find the status already changed by its twin and get `409` instead of a replay. A found attempt is a replay only if it is the same request: same `type` (a Pay key sent to Refund is not) and same `simulatedOutcome`. Then the endpoint answers `202` with the order's current view. Anything else is `422 IDEMPOTENCY_KEY_REUSED`. Pay/Refund keys are scoped to the order. The lookup comes before the status check, so a replay still works after the order has moved on (e.g. to `processing` or `paid`). A different key while the order can't move gets `409 ORDER_NOT_PAYABLE` / `ORDER_NOT_REFUNDABLE` with `details.paymentStatus`.

   Missing or non-UUID key → `400 VALIDATION_ERROR`. Keys are lowercased (UUIDs are case-insensitive). Same key with a different body (request hash mismatch) → `422`, which also stops a guessed key from returning another customer's order. The request hash is SHA-256 of the validated email, coupon code and items sorted by product id. Validation errors are not stored, so the client can fix the request and retry. The frontend creates a key per user action (`crypto.randomUUID()`) and reuses it only for retries of that same action.

   Alternative considered (option A): a generic `IdempotencyKey` table that saves the first response and replays it, with an in-progress lock and 24-hour cleanup (Stripe's approach). It's one mechanism for every endpoint, but it's much more code. Every mutating endpoint here creates exactly one row, so B is enough. Keys need no cleanup because they're part of the record.

   The official `@nestjs/idempotency` package implements option A and was rejected for two reasons. A duplicate that arrives while the first request is still running gets `409 IDEMPOTENCY_KEY_IN_USE`, not the order. Its record is also written after the handler, outside the business transaction, so a crash between the two can let a retry create a second order.
2. **`PaymentAttempt` holds both payments and refunds** (`type: payment | refund`), because they share the same lifecycle: requested → answered by webhook. Fields: `status` (`pending | succeeded | failed`), `amountMinor`, `currency`, `idempotencyKey`, `simulatedOutcome`, `providerReference`, `failureReason`, `createdAt`, `completedAt`. **The attempt id is the idempotency key sent to the provider**, so every technical retry of that request reuses it. Alternative: a separate `Refund` table, with clearer names but duplicated logic.
3. **Two kinds of retry, counted in different places:**
   - **Customer retry** (after a declined payment): a new Pay request, a new `PaymentAttempt` row with a new key. Only the customer starts it; declined payments are never retried automatically. The number of attempts is the number of rows for the order. The 10-minute expiry is the only limit.
   - **Technical retry** (timeout, network error, 5xx, 429 when calling the provider): BullMQ retries the **same job** for the **same attempt** with the **same key**, using the job options `attempts` and exponential `backoff`. The counter is BullMQ's `job.attemptsMade`, stored in Redis, not in Postgres. Permanent errors (4xx, `ProviderRejectedError`) mark the attempt `failed` with reason `provider_rejected` and throw `UnrecoverableError`, which stops retries at once. On the job's **last call** (`job.attemptsMade + 1 >= job.opts.attempts`, the same rule BullMQ uses), a temporary error marks the attempt `failed` with reason `provider_unavailable` and moves the order to `failed` (then `failed → expired` in the same transaction if past the deadline), and the error is rethrown so the job ends in the failed set. That's a local shortcut; production would ask the provider for the real status (reconciliation).

   **Why not `@OnWorkerEvent('failed')`:** that event fires once, after BullMQ has already moved the job to the failed set. If the handler crashed (e.g. Postgres briefly down), nothing would run it again and the order would stay `processing` for good. Deciding inside `process()` makes a failure to record the outcome fail the call itself, visibly. Only the provider call is inside the `try`: saving `providerReference` comes after it, so an error in our own database is retried and never marks the payment failed (the webhook settles it anyway).
4. **Outbox:** `OutboxMessage (id, type, payload, createdAt, publishedAt)`. The payload holds ids only (`{ attemptId }` or `{ orderId }`), and the worker reads current data when it runs. **The relay is the only publisher**: every ~1 s it selects unpublished rows with `FOR UPDATE SKIP LOCKED`, adds each to its queue with `jobId = outbox id`, and sets `publishedAt`. Alternative rejected: also enqueueing right after commit. It saves up to a second but adds a second code path. Alternative rejected: the `@nestjs/outbox` package. It supports Prisma, but it has no BullMQ transport, it brings its own tables, and its retries and dead letters would duplicate BullMQ's.
5. **Duplicate jobs:** the relay can publish a row twice if it crashes after enqueueing and before saving `publishedAt`. Protections:
   - BullMQ ignores a job whose id already exists, but only while that job is still stored. So completed jobs are kept for a day (`removeOnComplete: { age: 86400 }`).
   - Payment and refund jobs skip attempts that are no longer `pending`, and the provider deduplicates by the attempt id.
   - Confirmation emails carry a stable idempotency key (see #14), so a provider that deduplicates by key sends a duplicate job's email once. The mock mailer doesn't deduplicate.
6. **Webhooks** (`POST /webhooks/payments { eventId, attemptId, outcome }`) are deduplicated by the provider's event id in `ProcessedWebhookEvent (eventId PK, attemptId, receivedAt)`. An unknown `attemptId` gets `400 PAYMENT_ATTEMPT_NOT_FOUND` before any transaction. The body schema is not strict, because real providers add fields to their events. The event is inserted with `ON CONFLICT DO NOTHING` (`createMany` + `skipDuplicates`) **in the same transaction** as the state change: inserting 0 rows means a duplicate, which stops there with `200`. A concurrent duplicate waits on the unique index until its twin commits, then inserts nothing. A crash rolls back both the event and the change, so the provider's resend is processed cleanly. The attempt is updated only `WHERE status = 'pending'`, and the order only if that update changed a row, so late or out-of-order events are harmless. If the attempt was already settled with the other outcome (e.g. the worker gave up with `provider_unavailable`, then the provider reports success), an error is logged for manual review: money may have moved on an order we consider failed. The order moves through an explicit map per attempt type: payment `processing → paid | failed`, refund `refunding → refunded | paid`. It is not derived from the state machine's sources, because `→ paid` has two of them. A webhook decline stores `failure_reason = 'declined'`. If the outcome is `failed` and the deadline has passed, the order goes `processing → failed → expired` in the same transaction (see #9). The worker uses the same settlement path when provider retries run out (#3).

   **The webhook is processed synchronously**, because it is one short transaction. At high volume: store the event, answer `200`, and process it from a queue.
7. **Simulation:** `simulatedOutcome` is used for both payments and refunds ("Pay: simulate success / failure", "Refund: simulate success / failure"), so the `refunding → paid` path can be demonstrated. The column is required (`NOT NULL`): both the Pay and the Refund action always offer the two outcomes, so every attempt has one. Only `MockPaymentProvider` acts on it. The one place domain code reads it is the idempotency replay check (#1), because it is part of the request body. It is never returned by the API.
8. **Side effects belong to a transition, not to the status reached.** `completedOrdersCount + 1` and the `confirmation_email` outbox row happen only on `processing → paid`. `refunding → paid` (a failed refund) has no side effects: the order was already counted and confirmed when it was first paid, so re-applying them would count it twice and send a second confirmation.
9. **A payment that fails after the deadline goes `processing → failed → expired`**, as two transitions in one transaction; `processing → expired` stays forbidden in the state machine. This keeps one invariant with no exception: an order with a payment in flight is never expired directly, so the sweeper or a bug can never expire an order whose payment might still succeed. The expiry side effects (counter, stock, coupon) then run through the one `failed → expired` path the sweeper also uses.
10. **Lock order, everywhere: attempt → order → products (sorted by id) → coupon → customer.** Every transaction that locks more than one of these takes them in this order, so two transactions can never wait on each other in a cycle (deadlock). Settlement (webhook or worker) locks the attempt first, then its order. Pay and Refund lock the order and only insert a new attempt, never locking an existing one, so there is no cycle. Order creation takes its advisory key lock first; the new order row itself conflicts with nobody. The sweeper expires each order in its own transaction, so it never holds two orders' locks at once.
11. **The relay and the expiry sweeper are triggered by `@Cron` (`@nestjs/schedule`) in every worker process**, not by BullMQ repeatable jobs: the relay every ~1 s, the sweeper every 10 s. Why: expiry releases stock and coupons, so it must keep working when Redis is down or has lost its data. A repeatable job's schedule lives in Redis and would stop with it. A timer in each process only triggers a check; the deadline and the state stay in Postgres (`expires_at`, `published_at`), so a restart loses nothing. While Redis is down, the relay's enqueue doesn't fail at once: it waits for the connection, until the interactive transaction times out and rolls back. The rows stay unpublished and a later tick tries again. Operationally, stop the workers before Redis: while Redis is down, a worker can hang on shutdown.

    Running in N workers at once is safe: the relay selects rows with `FOR UPDATE SKIP LOCKED`, so concurrent ticks split the rows instead of publishing one twice; the sweeper moves each order with a conditional update (`WHERE payment_status IN ('unpaid','failed') AND expires_at <= now()`), so a second worker updates zero rows and applies no side effects. The cost is one query per tick per worker, which is negligible here.

    Alternative considered: BullMQ job schedulers (repeatable jobs), which run each tick once across the cluster, but tie expiry to Redis being up and intact.
12. **`OrderView.lastAttempt`** is the order's newest attempt (`createdAt desc, id desc`) as `{ type, status, failureReason }`, or `null`. The frontend uses it to explain the status, e.g. why a payment failed. It never includes `simulatedOutcome` or the attempt's key.
13. **`MockPaymentProvider`** (`src/payment-provider/`, behind the abstract class `PaymentProvider`, which is also the DI token) behaves like a provider that answers by webhook. At `MOCK_PROVIDER_FAILURE_RATE` it throws `ProviderUnavailableError` **before accepting anything**, so a temporary failure has no effect. Otherwise it adds a job to its own queue, `mock-provider-webhooks`, with a 2 s delay, `jobId` = the idempotency key (a repeated key is one payment: BullMQ ignores an existing job id), event id `evt_<key>` and reference `mock_<key>`. The job POSTs to `PAYMENT_WEBHOOK_URL` with a 5 s timeout; any non-2xx answer is retried (10 attempts, exponential from 1 s), like a real provider resending a webhook. This queue is the simulated provider's own infrastructure, not one of our side effects, so "the relay is the only publisher" still holds for everything the domain does. `PaymentProviderModule` is imported only by the worker.

14. **Confirmation email** (`orders/jobs/confirmation-email.processor.ts`, `email` queue, concurrency 10). The job reads the order (lines, coupon, VAT, totals) and the customer's **current** name and email when it runs, and builds plain text. Amounts are formatted with `Intl.NumberFormat` in the order's currency and the delivery country's locale; this is display only, nothing is calculated. Rules:
    - **Idempotency key `order-confirmation/<orderId>`**: stable across BullMQ retries and duplicate jobs. Resend-style providers deduplicate a key for 24 h, so this also covers the case the job id can't: a worker that crashes after `send()` and before the job completes, so BullMQ runs the stalled job again.
    - **Sent even if the order was refunded since**: it confirms a payment that happened.
    - **Email never changes the order.** Only `mailer.send()` sits in the `try`. Every failed call is logged as `call n/max`. A temporary error (`MailerUnavailableError`) is retried. A permanent one (`MailerRejectedError`) throws `UnrecoverableError`. Both the last call and a rejection log an error saying the job goes to the failed set (the DLQ), where it stays for alerting and manual replay. There is nothing to record on failure, so there is no `@OnWorkerEvent('failed')` handler.
    - A missing order throws `UnrecoverableError`: the outbox row is written in the same transaction as the order, so this means a bug.
    - `Mailer` is an abstract class (also the DI token) in `src/mailer/`; `MockMailer` fails at `MOCK_MAILER_FAILURE_RATE` and otherwise logs the whole email. `MailerModule` is imported only by the worker, and `mailer/` never imports `orders/`.

## Pricing and VAT

1. **The order currency is the customer's `orderCurrency`**, and the VAT country is their `deliveryCountry`. The catalog currency switcher only affects display.
2. **VAT is the destination country's standard rate:** GB 20% (`2000` bps), IE 23% (`2300` bps), kept as a constant in the backend pricing code. This mirrors real cross-border B2C rules: UK VAT is collected at the point of sale for goods up to £135, and EU VAT through IOSS for goods up to €150. The rate doesn't depend on currency (a GB customer paying in EUR pays 20%).
3. **Calculation order:**
   - line subtotal = unit price × quantity
   - line discount = round(line subtotal × coupon %), on eligible lines only
   - net = Σ (line subtotal − line discount)
   - VAT = round(net × rate bps / 10 000), **once per order**, rounded half-up
   - total = net + VAT

   The discount comes before VAT because HMRC charges VAT on the discounted price for simple percentage discounts. VAT is computed once per order so the invoice has one VAT line and fewer rounding differences.
4. **The order stores a snapshot**: VAT rate, unit prices, discounts and totals. Later changes to prices, coupons or rates don't affect existing orders.
5. **Pricing happens only on the backend.** The frontend displays what the API returns and never calculates prices.

## Coupons

1. **Eligible** means all of:
   - the coupon belongs to the ordering customer;
   - it is not `expired`;
   - its category matches at least one cart line (a `null` category applies to all lines).

   The discount applies only to the matching lines.
2. **One coupon per order, chosen by typing its code.** The customer's coupons are never listed, because without authentication that would show anyone who knows an email all of that customer's codes. Seed codes are listed in the README for reviewers.
3. **Codes are case-insensitive for the customer, stored uppercase.** The API trims and uppercases the typed code and the seed uppercases stored codes, so the lookup is an exact match on `(customerId, code)` and uses the unique index. Prisma's `mode: 'insensitive'` is not used: it compiles to `ILIKE`/`lower()`, which skips that index and would treat `_` and `%` as wildcards.
4. **Every unusable coupon gives the same `422 COUPON_NOT_AVAILABLE`**, with no details: unknown code, another customer's code, expired and already used. Without authentication, separate errors would let anyone with an email probe which codes exist, who owns them and whether they were used. A coupon that exists for this customer but matches no cart line is different, because it reveals nothing new: `COUPON_NOT_APPLICABLE`.
5. **Single use, reserved when the order is created:** a conditional `UPDATE ... SET expired = true WHERE expired = false` in the order-creation transaction. If zero rows are updated, the coupon isn't available. The coupon is released (`expired = false`) in the same transaction that moves the order to `expired`, and stays used after a refund. Reserving at creation stops two unpaid orders from both using the same coupon.

## Stock

1. **Stock is reserved when the order is created** with a conditional decrement:
   `in_stock = in_stock - q WHERE in_stock >= q OR allow_selling_when_out_of_stock`.
   If zero rows are updated, the product is out of stock and the order is rolled back. `allowSellingWhenOutOfStock` lets stock go negative (a backorder).
2. Products are updated in **sorted id order**, so two concurrent multi-item orders can't deadlock.
3. **Stock is released when the order expires**, in the same transaction. **There is no restock on refund**: returning goods to sale is a warehouse process, outside this module.

## Checkout flow

1. **The cart lives on the client only** and holds `[{ productId, quantity }]`. Prices, names and email are never stored in it. **TBD:** how the cart and the chosen display currency are held and persisted on the client (React context, a small store, localStorage).
2. **Catalog pages** are Server Components cached with ISR, and each product carries prices in all currencies. The currency switcher and price display are small client components. The server never reads the currency from a cookie or `searchParams`, because either would make the route dynamic and uncacheable.
3. **Cart page:** editable quantities, prices in the display currency marked "excl. VAT", and a "Proceed to checkout" link. No backend call.
4. **Checkout page:** the customer enters their email, and the page calls `POST /api/orders/quote { email, items, couponCode? }`. The quote saves nothing, reserves nothing and starts no timer. It returns the breakdown in the customer's currency, or errors (unknown email, ineligible coupon, out of stock, no price in that currency). It answers `200` (it creates nothing). Its stock check is advisory: order creation checks again with the conditional decrement. Errors are checked in this order, and only the first is returned: validation `400` → unknown customer `404` → unknown products `404` (all listed) → unavailable coupon `422` → no price / coupon matches no line `422` → out of stock `409` (all short products listed; products that allow backorders are never short). The response holds the breakdown, the currency, delivery country and VAT rate, and the applied coupon's terms; never the customer's name or id, or their other coupons. Applying or removing a coupon, or changing a quantity, re-quotes. The switcher is hidden from this point.
5. **Place order:** `POST /api/orders` with an `Idempotency-Key`. In one transaction the backend re-prices from scratch (the quote is never trusted), reserves stock and the coupon, and saves the order and its snapshot. `createdAt` and `expiresAt` (+10 min) both come from the database's `now()`. There is no `expectedTotalMinor` check: the customer sees the final total on the order page before paying.
6. **After creation, an order is immutable** except for `paymentStatus`.

## Testing approach

The brief asks for tests of the scenarios that matter most, not for a coverage percentage. The tests target the places where a bug would cost money or lose data, and the guarantees the architecture claims (no double use of stock or coupons, no duplicate effects, side effects that survive failures). Simple CRUD and framework wiring are not tested.

1. **Unit tests** (Jest, no database):
   - **Pricing**: discount only on eligible lines, VAT on the discounted net, half-up rounding, GB 20% vs IE 23%, a product without a price in the customer's currency, VAT rounded once per order; a coupon that matches no line is rejected. Pricing errors cost money directly.
   - **State machine**: a table of allowed and forbidden transitions. Every other flow relies on it.
2. **Integration tests** (Jest with the Nest testing module, against real Postgres and Redis). Mocks can't show that transactions, row locks, unique indexes and CHECK constraints behave as designed; a real database can:
   - **Order creation**: two orders racing for the last unit (one wins); two orders using the same coupon at once (one wins); an idempotent retry returns the same order; the same key with a different body gets `422`.
   - **Expiry**: an overdue unpaid order expires and releases its stock and coupon, and increments `abandonedOrdersCount`; a `processing` order is left alone.
   - **Pay, refund and webhook**: success marks the order paid, increments `completedOrdersCount` and queues the email; a duplicate event has no second effect; a failure after the deadline expires the order; two simultaneous Pays with the same key both get `202` and create one attempt and one outbox row; a failed refund returns the order to `paid` without a second email or count.
   - **Email failure**: when the mailer always fails, the order stays paid and the job ends in the failed set.
   - **One HTTP smoke test** of the happy path: quote → place order → pay → webhook → paid.
   - **Outbox relay**: a row re-published after a relay crash (its `published_at` reset) ends up as one job in the queue. The relay's duplicate guard is BullMQ ignoring an existing `jobId`, which only a real Redis can show.
   - **Payment request, retries exhausted**: with a provider that always fails, the processor's last call marks the attempt `failed` (`provider_unavailable`) and the order `failed`. This is the path that keeps an order from staying in `processing` when the provider never answers.
3. **How:** each test builds its own data with small factory helpers and never relies on the seed. Integration tests run against a separate `fena_test` database (and Redis database 1). The committed migrations are applied before the run with `migrate deploy`, never `migrate reset`, which drops whatever database the URL points at. Tables are truncated between tests, and the helper refuses any database whose name doesn't end in `_test`. Test files run one at a time (one Jest worker), because they share that database. `backend/.env.test` is committed: it holds only the local docker-compose credentials. Workers and the relay are tested by calling their processing functions directly, not by waiting on timers.
4. **Not tested, deliberately:** the frontend (no tests beyond type-checking), the mock provider and mailer themselves, and framework wiring.

## Known limitations

- **No authentication.** Orders are looked up by email or id, so anyone who knows them can see the order. UUIDs are not an access control (RFC 9562 says not to use them as security capabilities). The quote endpoint also shows whether an email exists, plus its currency and country. Production: magic-link login or a signed per-order token.
- **Catalog prices are shown excluding VAT.** UK consumer law (the Price Marking Order) expects VAT-inclusive prices, but VAT depends on the delivery country, which is only known after the email. Production: ask for the delivery country up front, or show VAT-inclusive prices for an assumed country.
- **VAT is simplified:** no consignment thresholds or import VAT, no Northern Ireland rules, no B2B reverse charge, no reduced rates. Production: a `TaxRate(country, rateBps, validFrom)` table, because rates change.
- **`expired` on a coupon means both "expired by the business" and "used".** If the business expired a coupon while an order held it, releasing the coupon would bring it back. Production: a nullable `reservedByOrderId` column.
- **The order doesn't keep the email it was placed with.** If a customer's email changes, the confirmation for an order paid later goes to the new address.
- **Mock webhooks are not signed.** Anyone who can reach the webhook URL could fake a payment result. Production: verify the provider's signature (HMAC of the raw body) and reject old timestamps.
- **Exhausted provider retries mark the attempt `failed`** (`provider_unavailable`). In reality the outcome is unknown (the provider may have charged). Production: a reconciliation job asks the provider for the real status.
- **An order can still stay in `processing`** if Postgres is down through all of a payment job's retries (the outcome can't be recorded), or if Redis loses the job. A job in the failed set can be retried by hand, because its attempt is still `pending`. Production: reconciliation of attempts stuck in `pending`.
- **No catalog pagination.** `GET /api/products` returns every product; the catalog is a small, fixed seed. Production: cursor pagination ordered by id.
- **The order list has no pagination.** `GET /api/orders?email=` returns at most the 50 newest orders of the customer. Production: cursor pagination on `(createdAt, id)`.
- **The email travels in the query string** of `GET /api/orders?email=`, so it can end up in access and proxy logs. This goes away with authentication: the list then comes from the signed-in customer, not a URL parameter.
- **A confirmation email may rarely be sent twice** if a duplicate job runs more than 24 h after the first (beyond the provider's key deduplication window), or with a provider that doesn't deduplicate by key, like the mock.

## Still to decide

- Client-side state and persistence for the cart and display currency