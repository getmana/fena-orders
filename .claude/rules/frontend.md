---
paths:
  - "frontend/**"
---

# Frontend rules

Reasons: `docs/DECISIONS.md`, section "Checkout flow".

- **Next.js holds no business logic and never accesses the database**: no Prisma, no Server Actions that write data. All data comes from the Nest API through the `/api/*` rewrite to `API_URL`; the browser calls relative `/api/*` paths only.
- **Catalog pages** (product list, product page) are Server Components cached with ISR. Each product carries prices in all currencies. The currency switcher and the price display are small client components. Never read the currency from a cookie or `searchParams` on the server: both make the route dynamic and uncacheable.
- Catalog and cart prices are labelled "excl. VAT".
- **The cart** is client-only and holds `[{ productId, quantity }]`, keyed by product id. Never store prices, totals or the email in it.
- **TBD:** how the cart and the display currency are held and persisted on the client (React context, a small store, localStorage). Ask before choosing.
- **Checkout** asks for the email, then shows only what `POST /api/orders/quote` returns, in the customer's currency, with the currency switcher hidden. Applying a coupon or changing a quantity re-quotes. The frontend never calculates prices.
- **Place order, Pay and Refund** send an `Idempotency-Key` created once per user action (`crypto.randomUUID()`) and reused only for retries of that same action.
- **Cart, checkout and order pages** are client components and never cached. Order pages poll `GET /api/orders/:id` while a payment or refund is in progress.
- Pay and Refund each have two clearly labelled buttons: "simulate success" and "simulate failure".
