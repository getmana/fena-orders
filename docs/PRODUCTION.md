# Production readiness

## Before launch

- **Authentication:** customer sign-in (e.g. magic link); order endpoints check ownership, and the orders list comes from the session instead of `?email=`.
- **Real payment provider** behind `PaymentProvider`: signed webhooks, `simulatedOutcome` removed, and a reconciliation job for attempts left `pending`.
- **VAT:** rates in a table with effective dates, VAT-inclusive catalog prices, and the simplified rules  reviewed by a tax adviser.
- **Rate limits** on quote, order creation, the orders list and Pay / Refund.

## Infrastructure

- One Docker image run as two processes (API, worker), each scaled horizontally; a load balancer with TLS in front of the API.
- Managed Postgres with backups.
- Frontend on Vercel (or behind a CDN), in a region close to the backend.

## Operations

- Structured logs with a correlation id from the request through the outbox to the job; error tracking (e.g. Sentry); tracing with OpenTelemetry once there are more services.
- Alerts: email DLQ not empty, payments stuck in `processing`, outbox lag, queue failures, the webhook's "conflicting late outcome" error.
- Scheduled cleanup of published outbox rows and old processed webhook events.

## CI/CD

- Lint, typecheck, unit and integration tests (Postgres and Redis service containers) on every pull request.

## Later

- Pagination of the catalog and the orders list.
- Default display currency from geolocation.
- Cart and currency sync between tabs.
- Catalog revalidation on stock or price change instead of every 60 s.
- Shared API types between backend and frontend; frontend end-to-end and accessibility tests.