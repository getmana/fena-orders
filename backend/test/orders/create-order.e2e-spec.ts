import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { PrismaService } from '../../src/prisma/prisma.service';
import {
  createCoupon,
  createCustomer,
  createProduct,
  createTestApp,
  truncateAll,
} from '@test/helpers/e2e';

type OrderBody = {
  email: string;
  items: { productId: string; quantity: number }[];
  couponCode?: string;
};

const HTTP_CREATED = 201;
const HTTP_CONFLICT = 409;
const HTTP_UNPROCESSABLE = 422;
const START_STOCK = 10;

describe('POST /api/orders', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  const postOrder = (body: OrderBody, idempotencyKey: string) =>
    request(app.getHttpServer())
      .post('/api/orders')
      .set('Idempotency-Key', idempotencyKey)
      .send(body);

  const stockOf = async (productId: string): Promise<number> =>
    (await prisma.product.findUniqueOrThrow({ where: { id: productId } }))
      .inStock;

  // Statuses sorted, so race assertions don't depend on who won.
  const statusesOf = (responses: { status: number }[]): number[] =>
    responses.map((response) => response.status).sort((a, b) => a - b);

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await truncateAll(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('two customers racing for the last unit: one order, the other gets 409', async () => {
    const product = await createProduct(prisma, { inStock: 1 });
    const [alice, bob] = await Promise.all([
      createCustomer(prisma),
      createCustomer(prisma),
    ]);
    const items = [{ productId: product.id, quantity: 1 }];

    const responses = await Promise.all([
      postOrder({ email: alice.email, items }, randomUUID()),
      postOrder({ email: bob.email, items }, randomUUID()),
    ]);

    expect(statusesOf(responses)).toEqual([HTTP_CREATED, HTTP_CONFLICT]);
    const loser = responses.find((r) => r.status === HTTP_CONFLICT);
    expect(loser?.body).toMatchObject({
      code: 'OUT_OF_STOCK',
      details: { productIds: [product.id] },
    });
    expect(await stockOf(product.id)).toBe(0);
    expect(await prisma.order.count()).toBe(1);
  });

  it('one customer, two keys, the same coupon at once: one order, the loser rolls back its stock', async () => {
    const product = await createProduct(prisma, { inStock: START_STOCK });
    const customer = await createCustomer(prisma);
    const coupon = await createCoupon(prisma, customer.id);
    const body = {
      email: customer.email,
      items: [{ productId: product.id, quantity: 1 }],
      couponCode: coupon.code,
    };

    const responses = await Promise.all([
      postOrder(body, randomUUID()),
      postOrder(body, randomUUID()),
    ]);

    expect(statusesOf(responses)).toEqual([HTTP_CREATED, HTTP_UNPROCESSABLE]);
    const loser = responses.find((r) => r.status === HTTP_UNPROCESSABLE);
    expect(loser?.body.code).toBe('COUPON_NOT_AVAILABLE');
    expect(await stockOf(product.id)).toBe(START_STOCK - 1);
    expect(await prisma.order.count()).toBe(1);
    const reloaded = await prisma.coupon.findUniqueOrThrow({
      where: { id: coupon.id },
    });
    expect(reloaded.expired).toBe(true);
  });

  describe('same Idempotency-Key twice, for the last unit with a coupon', () => {
    const setUp = async (): Promise<{ body: OrderBody; productId: string }> => {
      const product = await createProduct(prisma, { inStock: 1 });
      const customer = await createCustomer(prisma);
      const coupon = await createCoupon(prisma, customer.id);
      return {
        productId: product.id,
        body: {
          email: customer.email,
          items: [{ productId: product.id, quantity: 1 }],
          couponCode: coupon.code,
        },
      };
    };

    const expectOneOrder = async (
      responses: { status: number; body: { id: string } }[],
      productId: string,
    ): Promise<void> => {
      expect(statusesOf(responses)).toEqual([HTTP_CREATED, HTTP_CREATED]);
      expect(responses[0].body.id).toBe(responses[1].body.id);
      expect(await prisma.order.count()).toBe(1);
      expect(await stockOf(productId)).toBe(0);
    };

    it('sequentially: the retry returns the same order', async () => {
      const { body, productId } = await setUp();
      const key = randomUUID();

      const first = await postOrder(body, key);
      const second = await postOrder(body, key);

      await expectOneOrder([first, second], productId);
    });

    it('at the same time: both get the same order', async () => {
      const { body, productId } = await setUp();
      const key = randomUUID();

      const responses = await Promise.all([
        postOrder(body, key),
        postOrder(body, key),
      ]);

      await expectOneOrder(responses, productId);
    });
  });

  it('same key with a different body gets 422 and creates nothing', async () => {
    const product = await createProduct(prisma, { inStock: START_STOCK });
    const customer = await createCustomer(prisma);
    const key = randomUUID();
    const items = [{ productId: product.id, quantity: 1 }];

    const first = await postOrder({ email: customer.email, items }, key);
    const second = await postOrder(
      { email: customer.email, items: [{ ...items[0], quantity: 2 }] },
      key,
    );

    expect(first.status).toBe(HTTP_CREATED);
    expect(second.status).toBe(HTTP_UNPROCESSABLE);
    expect(second.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await prisma.order.count()).toBe(1);
    expect(await stockOf(product.id)).toBe(START_STOCK - 1);
  });
});
