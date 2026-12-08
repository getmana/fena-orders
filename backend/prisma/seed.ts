// Seeds customers, coupons, products and prices from prisma/seed-data.json.
//
// seed-data.json keeps the brief's original shape (nested priceList and discountCoupons).
// This file is the only place that knows that shape and maps it to the schema.
// It upserts, so running it twice is safe.
//
// Run: npx prisma db seed   (configured in prisma.config.ts)
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import type { Category, Country, Currency } from '../src/generated/prisma/enums';

// ─── The brief's data structures ─────────────────────────────────────────────

type SeedCategory = 'furniture' | 'electronics' | null;

interface SeedDiscountCoupon {
  code: string;
  expired: boolean;
  discountPercentage: number;
  category: SeedCategory;
}

interface SeedCustomer {
  id: string;
  name: string;
  email: string;
  deliveryCountry: 'GB' | 'IE';
  orderCurrency: 'GBP' | 'EUR';
  completedOrdersCount: number;
  abandonedOrdersCount: number;
  discountCoupons: SeedDiscountCoupon[];
}

interface SeedPriceList {
  gbpMinor?: number;
  eurMinor?: number;
}

interface SeedProduct {
  id: string;
  name: string;
  shortDescription: string;
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
  category: SeedCategory;
  priceList: SeedPriceList;
}

interface SeedData {
  customers: SeedCustomer[];
  products: SeedProduct[];
}

// ─── Mapping ─────────────────────────────────────────────────────────────────

/** 15 → 1500, 12.5 → 1250. Rejects values outside (0, 100]. */
function percentToBps(percent: number): number {
  const bps = Math.round(percent * 100);
  if (!Number.isFinite(bps) || bps <= 0 || bps > 10_000) {
    throw new Error(`Invalid discountPercentage: ${percent}`);
  }
  return bps;
}

function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normaliseCouponCode(code: string): string {
  return code.trim().toUpperCase();
}

/** { gbpMinor, eurMinor } → one row per currency that has a price. */
function priceRows(priceList: SeedPriceList): { currency: Currency; amountMinor: number }[] {
  const rows: { currency: Currency; amountMinor: number | undefined }[] = [
    { currency: 'GBP', amountMinor: priceList.gbpMinor },
    { currency: 'EUR', amountMinor: priceList.eurMinor },
  ];
  return rows.filter(
    (row): row is { currency: Currency; amountMinor: number } => row.amountMinor != null,
  );
}

// ─── Seed ────────────────────────────────────────────────────────────────────

async function seed(prisma: PrismaClient, data: SeedData): Promise<void> {
  for (const c of data.customers) {
    const customer = {
      name: c.name,
      email: normaliseEmail(c.email),
      deliveryCountry: c.deliveryCountry as Country,
      orderCurrency: c.orderCurrency as Currency,
      completedOrdersCount: c.completedOrdersCount,
      abandonedOrdersCount: c.abandonedOrdersCount,
    };
    await prisma.customer.upsert({
      where: { id: c.id },
      create: { id: c.id, ...customer },
      update: customer,
    });

    for (const coupon of c.discountCoupons) {
      const code = normaliseCouponCode(coupon.code);
      const fields = {
        expired: coupon.expired,
        discountPercentBps: percentToBps(coupon.discountPercentage),
        category: coupon.category as Category | null,
      };
      await prisma.coupon.upsert({
        where: { customerId_code: { customerId: c.id, code } },
        create: { customerId: c.id, code, ...fields },
        update: fields,
      });
    }
  }

  for (const p of data.products) {
    const product = {
      name: p.name,
      shortDescription: p.shortDescription,
      inStock: p.inStock,
      allowSellingWhenOutOfStock: p.allowSellingWhenOutOfStock,
      category: p.category as Category | null,
    };
    await prisma.product.upsert({
      where: { id: p.id },
      create: { id: p.id, ...product },
      update: product,
    });

    for (const price of priceRows(p.priceList)) {
      await prisma.productPrice.upsert({
        where: { productId_currency: { productId: p.id, currency: price.currency } },
        create: { productId: p.id, ...price },
        update: { amountMinor: price.amountMinor },
      });
    }
  }
}

async function main(): Promise<void> {
  const data = JSON.parse(readFileSync(join(__dirname, 'seed-data.json'), 'utf8')) as SeedData;
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter });
  try {
    await seed(prisma, data);
    console.log(
      `Seeded ${data.customers.length} customers and ${data.products.length} products.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
