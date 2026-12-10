---
paths:
  - "frontend/**"
---

# Frontend rules

Reasons: `docs/DECISIONS.md`, section "Checkout flow".

- **Next.js holds no business logic and never accesses the database**: no Prisma, no Server Actions that write data. All data comes from the Nest API: the browser calls relative `/api/*` paths only (the rewrite forwards them to `API_URL`); Server Components call `API_URL` directly through `src/lib/api/server.ts`, because the rewrite only applies to requests arriving at Next.js.
- **UI: Tailwind + shadcn/ui.** Use shadcn components from `@/components/ui/*` before writing your own; add a missing one with `npx shadcn@latest add <name>`, never by copying code from memory. Generated files in `components/ui/` are edited only when a change is really needed, and the reason is noted in a comment. Layouts are mobile-first with Tailwind breakpoints.
- **API types** live in `src/lib/api/types.ts`, written by hand to match the backend's `<Name>View` types. Each step adds only the types it uses. There is no shared package with the backend (a production item).

## Accessibility (target: WCAG 2.2 AA)

shadcn's components handle component-level ARIA and keyboard behaviour; page structure is ours.

- **Semantic HTML first:** `header`, `nav`, `main`, `footer` landmarks; one `h1` per page and no skipped heading levels; product grids and order lists are `ul`/`li`; the order's line breakdown is a `table` with a caption or heading; links navigate, buttons act. No click handlers on `div`s.
- **Forms:** every input has a visible `label`; errors are shown next to the field and linked with `aria-describedby`; on a failed submit, focus moves to the first invalid field or to the error summary. API errors (`code` → text) are shown in words, not just colour.
- **Status is never colour alone:** payment and order status badges always carry text.
- **Live updates:** one polite live region (`role="status"`) on the order page announces status changes that arrive by polling or after a Pay / Refund click ("Payment processing", "Paid", "Payment declined", "Refund failed", "Order expired"). The countdown is **not** inside a live region (it would announce every second).
- **Actions in progress:** Pay, Refund and Place order are disabled with a visible pending state while their request runs; the button text says what is happening.
- **Focus:** visible focus styles are never removed; after placing an order, focus moves to the order page's `h1`.
- **Targets:** interactive elements at least 24×24 CSS px; quantity steppers and icon buttons have an `aria-label`.
- Images have meaningful `alt` text, or `alt=""` if decorative.

## Data and state

- **Catalog pages** (product list, product page) are Server Components cached with ISR. Each product carries prices in all currencies. The price display is a small client component. Never read the currency from a cookie or `searchParams` on the server: both make the route dynamic and uncacheable.
- Catalog and cart prices are labelled "excl. VAT".
- **Money on the frontend: estimate before checkout, API amounts after** (DECISIONS "Pricing and VAT" #5).
  - Catalog and cart may show unit price × quantity and a cart subtotal, in the display currency, excl. VAT, computed only in `src/lib/cart-estimate.ts` on integer minor units (no floats, no rounding needed). The cart labels the subtotal "Estimated subtotal (excl. VAT)" and says discounts, VAT, stock and the final total in the customer's currency are confirmed at checkout. Lines with no price in the display currency are left out of the subtotal and listed.
  - The frontend never computes VAT, a coupon discount or a total payable. From checkout on, every amount shown comes from the API (quote, order).
  - Formatting minor units for display (`formatMoney`) is not calculation.
- **Three kinds of state, three tools:**
  - catalog data → Server Components + ISR;
  - server state in the browser (quote, order, orders list) → TanStack Query (`useQuery` / `useMutation`). No hand-written `fetch` in `useEffect`, no `setInterval`;
  - client state (cart, display currency) → two Zustand stores, `stores/cart.ts` and `stores/currency.ts`, each persisted to localStorage with the `persist` middleware. No React context for app state.
- **Zustand stores:**
  - module-level `create()` hooks, read only from client components, always with a selector (`useCartStore((s) => s.items)`), never the whole store;
  - `persist` with `name` (`fena-cart`, `fena-currency`), `version: 1`, `partialize` (data only, never actions) and `skipHydration: true`;
  - one `StoreHydrator` client component in the root layout calls `persist.rehydrate()` on both stores after mount and sets a `hydrated` flag. Until it's set, the cart page, prices, the cart count and the currency switcher show a shadcn `Skeleton`, never the default currency, a `0` or an empty cart;
  - nothing on the server writes to a store, and Server Components never import one.
- **The cart** holds `[{ productId, quantity }]` only, keyed by product id. Never store prices, totals, names or the email in it. Quantity 1–99, at most 50 lines (the API caps). The cart page drops product ids the API no longer returns. The cart is cleared on `201` from `POST /api/orders`.
- **The display currency** is `GBP | EUR`, default `GBP`. It only affects catalog and cart display. **The switcher lives in the header** (shadcn `ToggleGroup`, single selection, with an accessible group label) and is hidden on checkout and order pages, which show the customer's own currency.
- **Checkout** asks for the email, then shows only what `POST /api/orders/quote` returns, in the customer's currency. Applying a coupon or changing a quantity re-quotes. Every amount on this page comes from the quote; no cart estimate is shown here.
- **Place order, Pay and Refund** send an `Idempotency-Key` created once per user action (`crypto.randomUUID()`, kept in a ref) and reused only for retries of that same action.
- **Cart, checkout and order pages** are client components and never cached.
- **Order page polling:** `useQuery` with `refetchInterval` as a function of the latest order. Poll (~1 s) while `paymentStatus` is `processing` or `refunding`, or `unpaid` / `failed` with `expiresAt` passed (waiting for the sweeper); otherwise return `false`. Keep the default `refetchIntervalInBackground: false`. On `202`, Pay / Refund mutations cancel any in-flight order fetch (it may carry older data), then put the returned order into the cache with `setQueryData`; on `409` (and any other error) they refetch the order.
- Pay and Refund each have two clearly labelled buttons: "simulate success" and "simulate failure".