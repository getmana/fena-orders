# Fena Orders

Requires Node.js 24.9 or later (see `.nvmrc`): Jest needs it to load Nest 12, which is ESM-only.

## Demo data

The seed (`backend/prisma/seed-data.json`) creates these customers and products. Use a customer's email at checkout to place an order as them.

### Customers

| Email | Delivery country / currency | VAT | Coupons | Use it to try |
|---|---|---|---|---|
| `oliver.bennett@example.com` | GB / GBP | 20% | `FURN15` (15%, furniture), `TECH10` (10%, electronics), `OLD20` (20%, expired) | A typical UK order; a category coupon applying only to matching items; an expired coupon being rejected |
| `aoife.murphy@example.ie` | IE / EUR | 23% | `WELCOME12` (12.5%, all products) | A typical Irish order; a coupon on every product; a fractional percentage. Email lookup ignores case (seeded as `Aoife.Murphy@example.ie`) |
| `james.walsh@example.com` | GB / EUR | 20% | none | Currency that doesn't match the country: UK VAT on a EUR price |
| `siobhan.kelly@example.ie` | IE / GBP | 23% | `TECH5` (5%, electronics) | The opposite mismatch: Irish VAT on a GBP price; a coupon that doesn't apply to a furniture-only cart |

Coupons are single-use: a coupon is reserved when an order is placed, released if that order expires unpaid, and stays used once the order is paid (even after a refund).

### Products

| Product | Category | Price (GBP / EUR, excl. VAT) | Stock | Use it to try |
|---|---|---|---|---|
| Oak dining chair | furniture | £89.00 / €104.00 | 12 | A normal item with plenty of stock |
| Walnut coffee table | furniture | £349.00 / €409.00 | 1 | The last unit: stock is reserved when an order is placed and released if it expires; a second order for it fails |
| Wireless headphones | electronics | £199.99 / €229.99 | 0, backorder allowed | Ordering with no stock (stock goes negative) |
| Smart desk lamp | electronics | £45.00 / not sold | 25 | A product without a EUR price: customers paying in EUR can't order it |
| Linen tea towels (set of 3) | none | £18.00 / €21.00 | 40 | A product without a category: only an "all products" coupon applies |
| Velvet armchair | furniture | £549.00 / €649.00 | 0, no backorder | Sold out: the order is rejected |

## Frontend

The catalog (`/`) is prerendered during `next build` and refreshed every 60 s (ISR), so **the API must be running before `npm run build` and `npm start`** in `frontend/`. Without it, the build fails. `npm run dev` doesn't need the API at startup.

## Confirmation emails

The mock mailer doesn't send anything: when an order is paid, the worker logs the whole email (`[MockMailer] Email sent`, with recipient, subject and body) in the terminal running `npm run start:worker`.

To see a failure and the DLQ:

1. In `backend/.env`, set `MOCK_MAILER_FAILURE_RATE=1` and restart the worker (it reads the environment at start).
2. Pay an order. The worker logs `Email call n/5 failed …` warnings with growing backoff, and after about 30 s an error saying the job goes to the failed set (the DLQ). The order stays `paid`.

To recover:

1. Set `MOCK_MAILER_FAILURE_RATE=0` and restart the worker.
2. In `backend/`, run `npm run email:retry-failed`. It moves every failed email job back to waiting with its retry counter reset and prints how many; the worker then sends the email.
