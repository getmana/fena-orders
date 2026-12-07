---
paths:
  - "backend/prisma/**"
  - "backend/prisma.config.ts"
---

# Prisma rules

`backend/prisma/schema.prisma` is the source of truth for the data model; don't restate its fields elsewhere. Reasons: `docs/DECISIONS.md`, sections "Data model", "Schema conventions" and "Orders".

## Schema

- Prisma 7: `prisma-client` generator with `output = "../src/generated/prisma"` and `moduleFormat = "cjs"`; the database URL lives in `prisma.config.ts`, not in the schema.
- Naming: camelCase in TypeScript, snake_case in Postgres via `@map` / `@@map`.
- Ids: customers and products keep their provided string ids; every table owned by the Orders module uses `@default(uuid(7)) @db.Uuid` (coupons too).
- Types: money is `Int` minor units; rates and percentages are `Int` basis points; timestamps are `@db.Timestamptz(3)`.
- Orders are financial records: they keep foreign keys to what the system still acts on and snapshot fields for history. Store computed amounts (they're rounding results); never store net (`subtotal − discount`); never copy the customer's email.
- Relations: `Restrict` from orders to customers, products and coupons, and from attempts to orders; `Cascade` only from an order to its items and from a product to its prices.

## Migrations

- `migrate dev` doesn't run `prisma generate` or the seed (Prisma 7): run them explicitly.
- New migration: `npx prisma migrate dev --create-only --name <name>`, edit the SQL if needed, then `npx prisma migrate dev`, then `npx prisma generate`.
- Never edit a migration that has already been applied.
- CHECK constraints can't be expressed in the schema. The existing ones are hand-written at the end of `migrations/*_init/migration.sql`, their only source. To add or change one, write it in a new migration created with `--create-only`.
- CHECK constraints are a safety net for bugs, not input validation. Never add one on `products.in_stock`: negative stock is a valid backorder.

## Seed

- `seed-data.json` keeps the brief's original shape (nested `priceList`, `discountCoupons`, `discountPercentage` in percent). Only `seed.ts` maps it to the schema: emails lowercased, percent × 100 → basis points.
- The seed upserts, so it can run any number of times.
- The demo customers and products are listed in the root `README.md`; keep that table in sync when the seed data changes.
- Tests never rely on seed data (see `testing.md`).
