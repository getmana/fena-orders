# Decisions and assumptions

The short version, following the brief's section 8.4. The reasoning, alternatives considered and every rule in detail are in [DESIGN.md](./DESIGN.md).

## Business assumptions

Where the brief left a rule open, this is what the module does.

**Currency, VAT and prices**

- An order is in the customer's `orderCurrency`, with the standard VAT rate of their `deliveryCountry` (GB 20%, IE 23%). The rate doesn't depend on the currency: a GB customer paying in EUR pays 20%.
- Catalog prices exclude VAT. The catalog's currency switcher only changes what is displayed; checkout always uses the customer's currency.
- A product without a price in the customer's currency can't be ordered by them.
- The discount is applied before VAT, and VAT is calculated once per order, rounded half-up.
- The cart shows an estimated subtotal excluding VAT. From checkout on, every amount comes from the backend.

**Coupons**

- Eligible means: it belongs to the customer, isn't expired, and its category matches at least one cart line (no category = every line). The discount applies only to the matching lines.
- One coupon per order, typed by the customer; a customer's coupons are never listed.
- Single use: reserved when the order is placed, released if the order expires, and still used after a refund.
- Every unusable code gets the same error, so codes can't be probed without authentication.

**Orders and stock**

- An order needs an existing customer with that email (case-insensitive). 1 to 50 products per order, quantity 1 to 99.
- Checkout first shows a quote that saves and reserves nothing; placing the order prices everything again.
- Stock is reserved when the order is placed and released if it expires. Products that allow selling when out of stock can go negative (a backorder). A refund doesn't restock.
- An order keeps a snapshot of prices, discounts, VAT and totals; after creation only its payment status changes.

**Payments, expiry and refunds**

- An order expires 10 minutes after creation if it isn't paid, by the database clock, whether or not anyone has it open. Pay is refused from the deadline on.
- A declined payment can be retried by the customer until the order expires; it is never retried automatically. An order with a payment in progress is never expired directly: it waits for the result.
- Refunds are full only, from a paid order. A failed refund leaves the order paid.
- `completedOrdersCount` goes up when an order is first paid, `abandonedOrdersCount` when it expires; a refund changes neither.

**Confirmation email**

- Sent after a successful payment, to the customer's current email, with the order's details. It is sent even if the order was refunded in the meantime.
- Failures are retried with backoff; emails that still fail go to a dead-letter queue and can be resent. Email never changes the order.

**Access**

- Without authentication (out of scope), an order is found by its id and a customer's orders by their email.

## Key technical and architectural decisions

- **One NestJS codebase, two processes:** an HTTP API and a worker without HTTP. They scale separately, and background work (payments, emails, expiry) doesn't depend on API traffic.
- **Postgres is the source of truth.** Money is stored as integer minor units and rates as basis points, never floats. `CHECK` constraints are a last safety net against bugs.
- **Transactional outbox:** every side effect (payment request, refund request, email) is written in the same transaction as the state change, then published to a queue by the worker. A crash can't leave a paid order without its email, or a payment request without its order.
- **Idempotency keys** on order creation, Pay and Refund, stored on the row each request creates. A retried or doubled request returns the original result instead of creating a second order or payment.
- **Concurrency:** stock, coupons and status changes use conditional updates and row locks in a fixed order, so two customers can't both get the last unit or the same coupon.
- **Payments are asynchronous:** Pay creates a payment attempt; the worker calls the provider with the attempt id as its idempotency key and retries temporary errors; the result arrives by webhook, deduplicated by event id.
- **Expiry runs on a timer in each worker against Postgres**, not as a Redis job, so it keeps working when Redis is down and is safe with several workers.
- **Frontend:** the catalog is static HTML refreshed every 60 s; cart and checkout run in the browser. Next.js holds no business logic: every `/api` call is forwarded to the Nest API.
- **Tests target what costs money if wrong:** unit tests for pricing and the order state machine; integration tests against real Postgres and Redis for races, idempotency, expiry, webhooks and email failure.

## Technology choices

| Choice               | Why                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| NestJS, TypeScript   | Modules and dependency injection fit one codebase with two entry points; required Node.js and TypeScript                  |
| PostgreSQL           | Transactions, row locks, `SKIP LOCKED` and `CHECK` constraints, which the concurrency rules rely on                       |
| Prisma               | Typed queries and versioned migrations; raw SQL where locking needs it                                                    |
| Redis + BullMQ       | Retries with backoff, delayed jobs and a failed-job set (the dead-letter queue) out of the box; official Nest integration |
| Zod                  | One schema gives both request validation and its TypeScript type                                                          |
| Next.js, React       | Static, cacheable catalog pages plus client-side checkout; required React                                                 |
| TanStack Query       | Server data in the browser: caching, polling the order status, retries                                                    |
| Zustand              | Cart and display currency, kept in localStorage across reloads                                                            |
| Tailwind, shadcn/ui  | Accessible, responsive components without spending time on design                                                         |
| Jest, Docker Compose | Tests against real Postgres and Redis, started with one command                                                           |

## Known limitations

- No authentication: anyone who knows an order id or a customer's email can see their orders.
- Catalog prices are shown excluding VAT, which UK consumer law doesn't expect for consumers.
- VAT is simplified: standard rates only, kept in code; no thresholds, Northern Ireland, reduced rates or B2B rules.
- Mock webhooks are not signed.
- When provider retries run out, the payment is marked failed, although in reality its outcome is unknown. There is no reconciliation with the provider.
- An order can stay in "payment processing" if the database is down through all of a payment job's retries, or if Redis loses the job.
- A coupon's `expired` flag means both "expired by the business" and "used".
- An order doesn't keep the email it was placed with.
- A confirmation email can rarely be sent twice; the mock mailer doesn't deduplicate.
- No pagination: the catalog returns every product, and the orders list the 50 newest.
- The email travels in the orders list's query string, so it can end up in server logs.
- The display currency always starts as GBP, and the cart doesn't sync between open tabs.
- The frontend has no automated tests beyond type-checking.