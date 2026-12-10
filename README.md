# Fena Orders

The Orders module of an e-commerce app, built for the Fena full-stack assessment. Customers and products come from seed data. The module adds order creation, simulated payments, automatic expiry after 10 minutes, confirmation emails and full refunds. It consists of a NestJS API, a NestJS worker and a Next.js frontend, with Postgres and Redis in Docker.

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): components and flows ([diagram](docs/architecture.png))
- [docs/DECISIONS.md](docs/DECISIONS.md): key decisions, business assumptions and known limitations (short)
- [docs/PRODUCTION.md](docs/PRODUCTION.md): what production would still need
- [docs/AI_USAGE.md](docs/AI_USAGE.md): how AI was used
- [docs/DESIGN.md](docs/DESIGN.md): the full design notes behind them, with alternatives considered

## Prerequisites

- Node.js 24.9 or later, with npm. The version is pinned in `.nvmrc`; with nvm, run this in the repo root:

  ```sh
  nvm install
  nvm use
  ```

- Docker with Compose v2 (`docker compose`, needed for `--wait`).
- Free ports: 3000 (Next.js), 3001 (API), 55432 (Postgres), 6379 (Redis).

## Quick start

1. Start Postgres and Redis (repo root):

   ```sh
   docker compose up -d --wait
   ```

2. Install the backend, then create the schema and the demo data (`backend/`):

   ```sh
   cp .env.example .env
   npm ci
   npm run db:setup
   ```

3. Start the API (`backend/`, terminal 1). It serves HTTP on port 3001:

   ```sh
   npm run start:dev
   ```

4. Start the worker (`backend/`, terminal 2):

   ```sh
   npm run start:worker
   ```

5. Start the frontend (`frontend/`, terminal 3):

   ```sh
   cp .env.example .env
   npm ci
   npm run dev
   ```

   Open http://localhost:3000. The frontend calls the API; it has no database access of its own.

## Try it

1. In the catalog, add an Oak dining chair to the cart, open the cart and go to checkout.
2. Enter `oliver.bennett@example.com` and apply the coupon `FURN15`: the discount applies to the furniture line, and VAT (20%) is calculated on the discounted amount.
3. Place the order. The order page shows the total and a countdown to the payment deadline.
4. Click **Pay (simulate success)**. The order goes to "Payment processing", then "Paid", and the worker terminal logs the confirmation email (`[MockMailer] Email sent`).
5. Click **Refund (simulate failure)**. The order stays "Paid" with "Refund failed. The order is still paid."
6. Click **Refund (simulate success)**. The order becomes "Refunded".

Other scenarios (customers, coupons and products are listed in [Demo data](#demo-data)):

- **Declined payment and retry:** Pay (simulate failure) shows "Payment failed"; Pay again before the deadline.
- **EUR customer:** check out as `aoife.murphy@example.ie` (Irish VAT 23%, `WELCOME12` on all products).
- **Coupon that doesn't apply:** `TECH5` as `siobhan.kelly@example.ie` with only furniture in the cart, or the expired `OLD20` as Oliver.
- **Last unit / sold out:** order the Walnut coffee table twice (the second order fails while the first holds the unit); the Velvet armchair is always rejected.
- **Orders list:** **Orders** in the header, then enter a customer's email.

## Demo data

The seed (`backend/prisma/seed-data.json`) creates these customers and products. Use a customer's email at checkout to place an order as them.

### Customers

| Email                        | Delivery country / currency | VAT | Coupons                                                                        | Use it to try                                                                                                                              |
| ---------------------------- | --------------------------- | --- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `oliver.bennett@example.com` | GB / GBP                    | 20% | `FURN15` (15%, furniture), `TECH10` (10%, electronics), `OLD20` (20%, expired) | A typical UK order; a category coupon applying only to matching items; an expired coupon being rejected                                    |
| `aoife.murphy@example.ie`    | IE / EUR                    | 23% | `WELCOME12` (12.5%, all products)                                              | A typical Irish order; a coupon on every product; a fractional percentage. Email lookup ignores case (seeded as `Aoife.Murphy@example.ie`) |
| `james.walsh@example.com`    | GB / EUR                    | 20% | none                                                                           | Currency that doesn't match the country: UK VAT on a EUR price                                                                             |
| `siobhan.kelly@example.ie`   | IE / GBP                    | 23% | `TECH5` (5%, electronics)                                                      | The opposite mismatch: Irish VAT on a GBP price; a coupon that doesn't apply to a furniture-only cart                                      |

Coupons are single-use: a coupon is reserved when an order is placed, released if that order expires unpaid, and stays used once the order is paid (even after a refund).

### Products

| Product                     | Category    | Price (GBP / EUR, excl. VAT) | Stock                | Use it to try                                                                                                    |
| --------------------------- | ----------- | ---------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Oak dining chair            | furniture   | £89.00 / €104.00             | 12                   | A normal item with plenty of stock                                                                               |
| Walnut coffee table         | furniture   | £349.00 / €409.00            | 1                    | The last unit: stock is reserved when an order is placed and released if it expires; a second order for it fails |
| Wireless headphones         | electronics | £199.99 / €229.99            | 0, backorder allowed | Ordering with no stock (stock goes negative)                                                                     |
| Smart desk lamp             | electronics | £45.00 / not sold            | 25                   | A product without a EUR price: customers paying in EUR can't order it                                            |
| Linen tea towels (set of 3) | none        | £18.00 / €21.00              | 40                   | A product without a category: only an "all products" coupon applies                                              |
| Velvet armchair             | furniture   | £549.00 / €649.00            | 0, no backorder      | Sold out: the order is rejected                                                                                  |

## Order expiry

As the brief requires, an unpaid order expires 10 minutes after it is placed. The worker checks every 10 seconds, marks overdue orders "Expired" and releases their stock and coupon. Expiry needs only the worker and Postgres: it also works while the API is stopped.

To see it sooner, lower `ORDER_TTL_MINUTES` in `backend/src/orders/services/order-creation.service.ts` (`npm run start:dev` reloads on save). The deadline is stored when an order is placed, so the change applies to new orders only.

## Simulating provider failures

`MOCK_PROVIDER_FAILURE_RATE` in `backend/.env` is the share of calls to the mock payment provider that fail with a temporary error, from `0` to `1`. The worker reads it at start, so restart the worker after changing it.

At `1`, every Pay or Refund fails: the worker logs `Provider call n/5 failed …` warnings with growing backoff, and after about 15 s gives up. A payment then shows "The payment provider couldn't be reached. You can try again."; a refund shows "Refund failed. The order is still paid." Between `0` and `1`, some calls fail and the retries usually succeed.

Set it back to `0` and restart the worker when you're done.

## Confirmation emails

The mock mailer doesn't send anything: when an order is paid, the worker logs the whole email (`[MockMailer] Email sent`, with recipient, subject and body) in the terminal running `npm run start:worker`.

To see a failure and the DLQ:

1. In `backend/.env`, set `MOCK_MAILER_FAILURE_RATE=1` and restart the worker (it reads the environment at start).
2. Pay an order. The worker logs `Email call n/5 failed …` warnings with growing backoff, and after about 30 s an error saying the job goes to the failed set (the DLQ). The order stays `paid`.

To recover:

1. Set `MOCK_MAILER_FAILURE_RATE=0` and restart the worker.
2. In `backend/`, run `npm run email:retry-failed`. It moves every failed email job back to waiting with its retry counter reset and prints how many; the worker then sends the email.

## Tests and checks

Backend tests run in `backend/`. Unit tests need no database:

```sh
npm test
```

Integration tests need Postgres and Redis from `docker compose up`. They use a separate database, `fena_test`, and Redis database 1 (`backend/.env.test`); the database is created and migrated automatically, and dev data is never touched:

```sh
npm run test:e2e
```

The run prints one red `ERROR` line, `[ConfirmationEmailProcessor] Confirmation email for order … failed after 3 calls; job goes to the failed set (DLQ)`. This is expected: the email-failure test makes the mailer fail on purpose to check that the job ends up in the failed set. The suite passes if Jest reports all tests passed.

What the tests cover and why: [DECISIONS, "Testing approach"](docs/DECISIONS.md#testing-approach). The frontend has no tests beyond type-checking (same section, #4).

Type-check, lint and format, in both `backend/` and `frontend/`:

```sh
npm run typecheck
npm run lint
npm run format
```

The whole repo uses one Prettier config (`.prettierrc.json` at the root); `frontend/.prettierignore` skips shadcn's generated files.

## Production build (optional)

Backend (`backend/`, with the same `.env`): build, then run the API and the worker in separate terminals:

```sh
npm run build
```

```sh
npm run start:prod
```

```sh
npm run start:worker:prod
```

Frontend (`frontend/`):

```sh
npm run build
npm start
```

The catalog (`/`) is prerendered during `next build` and refreshed every 60 s (ISR), so **the API must be running before `npm run build` and `npm start`** in `frontend/`. Without it, the build fails. `npm run dev` doesn't need the API at startup.

## Resetting

To start from an empty database, run this in the repo root (it deletes the Postgres and Redis data):

```sh
docker compose down -v
docker compose up -d --wait
```

Then in `backend/`:

```sh
npm run db:setup
```

`db:setup` is safe to re-run without a reset: the seed upserts customers, products and coupons. It doesn't delete existing orders.

## Troubleshooting

- **Jest fails to load Nest:** Node is older than 24.9. Jest needs it to load Nest 12, which is ESM-only. Run `nvm use` in the repo root, then run the tests again.
- **A port is already in use:** stop whatever holds 3000, 3001, 55432 or 6379 (`docker compose up` reports the port it couldn't bind).
- **`API_URL` changed in `frontend/.env`:** Next.js reads it once at startup. Restart `npm run dev`; for `npm start`, run `npm run build` again.
- **The worker hangs on shutdown:** stop the worker before stopping Redis. While Redis is down, the worker can hang on shutdown.
