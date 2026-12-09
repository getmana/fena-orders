# Production architecture

![Production architecture](./architecture.png)

The same diagram as Mermaid source (editable, rendered by GitHub):

```mermaid
flowchart RL
  user(["Customer browser"])
  next["Next.js frontend<br/>catalog: SSR, ISR<br/>orders: client-side<br/>/api proxied to Nest<br/>prod: Vercel"]
  lb["Load balancer<br/>TLS, routing"]
  subgraph app["Application: NestJS, one codebase, two entrypoints"]
    api["API service × N<br/>REST + payment webhook<br/>stateless"]
    worker["Worker service × N<br/>outbox relay · expiry sweeper (@Cron)<br/>payment requests · email sender"]
  end
  pg[("PostgreSQL<br/>orders, payment attempts,<br/>outbox, processed events")]
  redis[("Redis<br/>BullMQ queues, DLQ")]
  pay["Payment provider<br/>simulated"]
  mail["Email provider<br/>simulated"]
  mon["Logs, metrics, alerts<br/>DLQ size, stuck payments"]
  user -->|"pages,<br/>/api calls"| next
  next -->|"1. /api + Idempotency-Key<br/>catalog fetch<br/>8. poll status"| lb
  lb --> api
  api -->|"2. one tx: state change + outbox row"| pg
  worker -->|"3. relay outbox rows<br/>7. expire overdue orders"| pg
  worker <-->|"3. enqueue / consume jobs"| redis
  worker -->|"4. payment / refund request<br/>same idempotency key, retries"| pay
  lb -.-|"5. webhook with result ⟶"| pay
  worker -->|"6. send email<br/>retry + backoff"| mail
  app -.-> mon
  classDef impl fill:#E1F5EE,stroke:#0F6E56,color:#085041
  classDef sim fill:#FAEEDA,stroke:#854F0B,color:#633806,stroke-dasharray:5 3
  classDef prod fill:#F1EFE8,stroke:#888780,color:#444441,stroke-dasharray:2 2
  class next,api,worker,pg,redis impl
  class pay,mail sim
  class lb,mon prod
```

Legend: **green** = implemented and runs locally · **amber, dashed** = simulated locally · **grey, dotted** = production only, not in the local setup.

## Components and responsibilities

| Component | Responsibility |
|---|---|
| Next.js frontend | App Router. **Catalog pages** (product list, product page) are Server Components rendered on the server and cached with ISR: public, SEO-friendly, served from the CDN. Each product carries prices in all currencies; the currency switcher and the price display are small client components (how the choice is held on the client is TBD). The server never reads the currency from a cookie or the query string, because either would make the page uncacheable. **The cart** is client-only and holds product ids and quantities only (client state approach TBD). **Cart, checkout and order pages** are client components: checkout shows only prices returned by the API's quote endpoint; mutating requests carry an `Idempotency-Key` created once per user action; order pages poll status while a payment or refund is in progress; none of them are cached. All `/api/*` calls are rewritten (proxied) to the Nest API: same origin, no CORS, backend URL hidden. Next.js holds **no business logic and never accesses the database**. |
| Load balancer | In front of the Nest API instances: TLS termination and spreading traffic. Receives API traffic proxied by Next.js and the payment provider's webhooks. |
| API service | Stateless REST API: validation, pricing (VAT, coupons), quotes, order state machine. Every state change and its outbox row are written in **one DB transaction**. Never calls the payment provider, sends email or enqueues jobs itself: every side effect goes through the outbox. Idempotency keys are unique columns on the rows the requests create (orders, payment attempts). Receives payment webhooks and deduplicates them by provider event id in the same transaction as the state change. |
| Worker service | Same codebase and shared domain modules as the API, started from its own entry point as a Nest standalone application (no HTTP). Runs as a separate process and scales independently of the API. Runs: **outbox relay** (`@Cron` every ~1 s in every worker; the only publisher: moves outbox rows into the matching queue, `jobId = outbox id`), **payment requests** (calls the provider with the attempt id as the idempotency key and retries temporary errors with backoff), **email sender** (retries with backoff, exhausted jobs go to the DLQ), **expiry sweeper** (`@Cron` every 10 s in every worker, not a BullMQ repeatable job, so expiry doesn't depend on Redis: conditional `UPDATE` on overdue `unpaid` / `failed` orders, releasing their stock and coupon in the same transaction). Timers only trigger a check against the database; deadlines and state stay in Postgres, and `SKIP LOCKED` plus conditional updates make N workers safe. |
| PostgreSQL | Source of truth: customers, products and prices, coupons, orders and items with price snapshots, payment attempts, outbox, processed webhook events. |
| Redis | BullMQ storage: `payment-requests` and `email` queues (plus `mock-provider-webhooks`, the simulated provider's delayed webhooks, locally), job retry counters, failed jobs / DLQ. No schedules: the relay and the sweeper are triggered by timers in the worker. Requires AOF persistence and `maxmemory-policy noeviction`. |
| Payment provider | External in production. Accepts payment and refund requests with an idempotency key (a repeated key returns the original result instead of charging twice) and reports results asynchronously via webhook, which it resends until it gets a `2xx`. |
| Email provider | External in production (e.g. SES, SendGrid). Temporary failures are retried by the worker. |

## Main flows

1. **Customer action:** browser → Next.js (`/api` rewrite) → LB → API. Catalog pages are rendered by Next.js from the API's product endpoints and cached; the cache is refreshed on a short timer (or by tag when stock changes). Cached stock is only a hint. At checkout the page calls `POST /api/orders/quote` (prices, discount and VAT in the customer's currency; nothing is saved or reserved). **Place order** (`POST /api/orders` with an `Idempotency-Key`) re-prices from scratch and, in one transaction, reserves stock and the coupon and saves the order with its price snapshot. Pay and refund requests also carry an `Idempotency-Key`; a retry with the same key returns the row the first request created.
2. **State change:** in one transaction the API updates the order, creates a payment attempt (for Pay / refund) and inserts an outbox row (`payment_requested`, `refund_requested` or `confirmation_email`), then returns `202`. A crash can't leave a state change without its follow-up action.
3. **Outbox relay:** every ~1 s the worker reads unpublished rows (`FOR UPDATE SKIP LOCKED`, so several workers don't collide), enqueues them with the outbox id as the job id, and marks them published. If the relay crashes before marking a row, the row is enqueued again; BullMQ ignores the duplicate while the first job is still stored (completed jobs are kept for a day), and consumers re-check state before acting.
4. **Payment / refund request:** the worker calls the provider with the attempt id as the idempotency key. Temporary errors (timeout, network, 5xx, 429) are retried by BullMQ with exponential backoff and **the same key**; permanent errors (4xx) stop retries immediately. A decline is a valid result, never retried automatically: the customer can press Pay again, which creates a new attempt. If retries run out, the outcome is unknown; locally the attempt is marked `failed` (`provider_unavailable`), in production reconciliation settles it.
5. **Result:** the provider calls the webhook. In one transaction the API records the event id (a duplicate stops here), updates the attempt only if it's still `pending`, applies the order transition and writes an outbox row when an email is due.
6. **Email delivery:** the worker sends the email, retries temporary failures with backoff and moves jobs that run out of retries to the DLQ for alerting and manual replay (`npm run email:retry-failed` in `backend/`). Email never blocks or changes the payment.
7. **Expiry:** every 10 s each worker (a `@Cron` timer, so this works even when Redis is down) moves `unpaid` / `failed` orders past `expiresAt` to `expired`, releasing their stock and coupon in the same transaction. `processing` orders wait for the provider's answer. The API also refuses `Pay` after `expiresAt`.
8. **Status in UI:** the order page polls `GET /api/orders/:id` until the payment or refund leaves its in-progress state.

## Implemented vs simulated vs production-only

| | Local implementation | Production |
|---|---|---|
| API, worker | One Nest codebase (standard project layout) with two entry points: `main.ts` (`NestFactory.create`, HTTP, port 3001 locally) and `worker.ts` (`NestFactory.createApplicationContext`, no HTTP). Shared domain code lives in `OrdersModule`, imported by both `ApiModule` and `WorkerModule`. BullMQ processors are registered only in `WorkerModule`. Locally they run as two processes. | One Docker image deployed twice with different start commands (`node dist/main.js` / `node dist/worker.js`), each scaled horizontally. Job payloads and DB changes stay backward compatible so old and new versions can run side by side during a rolling deploy. Migrations run once as a separate deploy step. |
| PostgreSQL, Redis | Docker Compose | Managed services (e.g. RDS, ElastiCache) with backups and persistence |
| Payment provider | `MockPaymentProvider` behind a `PaymentProvider` interface. As required by the assessment, the customer simulates the outcome with clearly labelled buttons ("Pay: simulate success / failure", and the same for Refund). The choice is sent as `simulatedOutcome`, stored on the payment attempt and acted on only by the mock; the domain reads it only to check that a replayed request is the same request. The mock schedules a delayed job (2 s) on its own `mock-provider-webhooks` queue, keyed by the idempotency key, that POSTs the result to `PAYMENT_WEBHOOK_URL` (`http://localhost:3001/webhooks/payments`) and resends it on a non-2xx answer (10 attempts, exponential backoff), like a real provider. Mock webhooks are not signed. Technical failures are a dev setting, not a customer choice: `MOCK_PROVIDER_FAILURE_RATE` makes the provider call itself fail, to show the worker's retries. When retries run out, the attempt is marked `failed` with reason `provider_unavailable` (a local shortcut; production uses reconciliation). | Real provider integration behind the same interface; `simulatedOutcome` is rejected by the API, and a migration makes its column nullable again (or drops it), since it is `NOT NULL` locally. Signed webhooks (HMAC of the raw body, timestamp check) to the public URL behind the load balancer. With a redirect-based provider such as Pay by Bank, Pay would instead create a checkout session synchronously and return a redirect URL; the customer approves the payment at their bank, returns to the order page, and the result still arrives by webhook. |
| Email provider | Mock mailer that logs emails, with a configurable failure rate (`MOCK_MAILER_FAILURE_RATE`) to show retries and the DLQ; `npm run email:retry-failed` replays the DLQ | Real provider that deduplicates by idempotency key; an alert on DLQ size |
| Frontend hosting | `next dev` on port 3000; the `/api` rewrite points at the local Nest API on port 3001 | Vercel: built-in CDN and Next.js functions, with the function region close to the backend (e.g. London / Dublin for UK and IE customers). Self-hosting is possible but needs a reverse proxy, a shared cache across instances and a shared Server Actions encryption key. |
| Load balancer | Not needed: one API instance on localhost | Required in front of the Nest API instances (built into most managed container platforms) |
| Order access | Orders are looked up by customer email or order id (authentication is out of scope), so anyone who knows them can see the orders | Must be fixed before launch: customer authentication (e.g. magic-link login) or a signed access token per order |
| VAT rates | Constant map in the backend (GB 20%, IE 23%); catalog prices shown excluding VAT | `TaxRate` table with effective dates; VAT-inclusive catalog prices as consumer law expects |
| Monitoring | Logs only | Metrics and alerts (DLQ size, payments stuck in `processing`, queue lag) |
| Payment reconciliation | Not implemented. The mock answers every request it accepts, but an attempt can still stay `pending` (order `processing`) if Postgres is down through all of a job's retries or Redis loses the job; such a job is retried by hand from the failed set | Periodic job that asks the provider for the status of attempts stuck in `processing` (no webhook, or retries ran out) |