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
