# AI usage

I used Claude Desktop and Claude Code during development.

## Workflow

1. Created a project in Claude Desktop, added instructions and the relevant docs to its context.
2. Worked through the business requirements and open questions first: wrote down my own ideas, then asked Claude to find gaps and list alternatives. Wrote the final version.
3. Worked out the architecture and technologies: sketched my vision on paper, then discussed it with Claude (gaps, alternatives, approaches). Wrote the final version and drew the architecture diagram.
4. Worked out the project structure.
5. Wrote `CLAUDE.md` instructions for Claude Code and path-scoped rules.
6. Broke the development process down into a clear plan.
7. Developed with Claude Code step by step.

## Example Claude Code prompt

```text
Stage 3, step 3: read endpoints.

- GET /api/orders/:id → OrderView. Not a UUID → 400; unknown → 404 ORDER_NOT_FOUND (new code).
- GET /api/orders?email= → newest first, at most 50. Reuse the email schema from orderRequestSchema. Unknown email → 404 CUSTOMER_NOT_FOUND, as in the quote.
- The list returns a smaller OrderSummaryView: id, createdAt, expiresAt, paymentStatus, orderStatus, currency, totalMinor, item count.
- Add the 50-order cap to "Known limitations", plus: the email in the query string can end up in access logs; goes away with authentication.

No new tests. Show me curl output for both endpoints and each error. npm test, test:e2e, lint and build pass.
```

## Where I corrected or redirected the AI

- **Cart totals.** Claude proposed no totals in the cart, so that only the backend calculates prices. I disagreed: a cart that can't show what two chairs cost is poor UX. We changed the rule to an estimated subtotal (excl. VAT) before checkout and only backend amounts from checkout on (DECISIONS, Business assumptions).
- **Expiry demo.** Claude suggested a SQL update of `expires_at` in the README so reviewers don't wait 10 minutes. I rejected editing financial records by hand; the README points to the `ORDER_TTL_MINUTES` constant instead.
- **Documentation size.** The drafts of DECISIONS.md and PRODUCTION.md were far longer than the brief asks. I had them cut to the brief's points and moved the full reasoning to DESIGN.md. 

## How I reviewed and validated the output

- **Plan first.** Every Claude Code prompt asked for a plan (files, types found in the code, conflicts with the docs) and waited for my approval before any code.
- **Manual failure checks.** Killing the worker with `kill -9`, stopping Redis, and setting the provider and mailer failure rates to 1, then checking that orders ended in the right state.
- **Claude Code caught issues too, and I decided on each one.** For example: the docs said to refetch the order after Pay, but the `202` response already contains the order, so we put it into the cache instead. And a form submitted before React loads would put the email in the URL, so the submit button is disabled until hydration.
- **Fresh-clone check.** I cloned the repo into a new folder and followed the README exactly.