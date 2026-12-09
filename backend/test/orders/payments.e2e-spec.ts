import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { PrismaClient } from '../../src/generated/prisma/client';
import type { AttemptType } from '../../src/generated/prisma/enums';
import { PrismaService } from '../../src/prisma/prisma.service';
import {
  createCoupon,
  createCustomer,
  createProduct,
  createTestApp,
  truncateAll,
} from '@test/helpers/e2e';

type WebhookOutcome = 'succeeded' | 'failed';

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_ACCEPTED = 202;
const START_STOCK = 10;
const ORDERED_QUANTITY = 2;

describe('Pay, refund and payment webhook', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  const http = () => request(app.getHttpServer());

  // A real order (stock and coupon reserved) placed over HTTP.
  const placeOrder = async () => {
    const customer = await createCustomer(prisma);
    const product = await createProduct(prisma, { inStock: START_STOCK });
    const coupon = await createCoupon(prisma, customer.id);
    const response = await http()
      .post('/api/orders')
      .set('Idempotency-Key', randomUUID())
      .send({
        email: customer.email,
        items: [{ productId: product.id, quantity: ORDERED_QUANTITY }],
        couponCode: coupon.code,
      });
    expect(response.status).toBe(HTTP_CREATED);
    return {
      customer,
      product,
      coupon,
      orderId: (response.body as { id: string }).id,
    };
  };

  const requestPayment = (
    orderId: string,
    action: 'pay' | 'refund',
    idempotencyKey = randomUUID(),
  ) =>
    http()
      .post(`/api/orders/${orderId}/${action}`)
      .set('Idempotency-Key', idempotencyKey)
      .send({ simulatedOutcome: 'success' });

  const pendingAttemptId = async (
    orderId: string,
    type: AttemptType,
  ): Promise<string> =>
    (
      await prisma.paymentAttempt.findFirstOrThrow({
        where: { orderId, type, status: 'pending' },
        select: { id: true },
      })
    ).id;

  const postWebhook = (
    attemptId: string,
    outcome: WebhookOutcome,
    eventId = randomUUID(),
  ) =>
    http()
      .post('/webhooks/payments')
      .send({ eventId, attemptId, outcome });

  // Pay, then the provider's webhook with the given outcome.
  const payAndSettle = async (orderId: string, outcome: WebhookOutcome) => {
    expect((await requestPayment(orderId, 'pay')).status).toBe(HTTP_ACCEPTED);
    const attemptId = await pendingAttemptId(orderId, 'payment');
    expect((await postWebhook(attemptId, outcome)).status).toBe(HTTP_OK);
    return attemptId;
  };

  const paymentStatusOf = async (orderId: string) =>
    (await prisma.order.findUniqueOrThrow({ where: { id: orderId } }))
      .paymentStatus;

  const attemptOf = (attemptId: string) =>
    prisma.paymentAttempt.findUniqueOrThrow({
      where: { id: attemptId },
      select: { status: true, failureReason: true },
    });

  const customerOf = (customerId: string) =>
    prisma.customer.findUniqueOrThrow({ where: { id: customerId } });

  const emailRowCount = () =>
    prisma.outboxMessage.count({ where: { type: 'confirmation_email' } });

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

  it('a successful payment marks the order paid, counts it and queues the email', async () => {
    const { customer, orderId } = await placeOrder();

    const attemptId = await payAndSettle(orderId, 'succeeded');

    expect(await paymentStatusOf(orderId)).toBe('paid');
    expect(await attemptOf(attemptId)).toEqual({
      status: 'succeeded',
      failureReason: null,
    });
    expect((await customerOf(customer.id)).completedOrdersCount).toBe(1);
    expect(
      await prisma.outboxMessage.findMany({
        where: { type: 'confirmation_email' },
        select: { payload: true },
      }),
    ).toEqual([{ payload: { orderId } }]);
  });

  it('the same event delivered twice at once has one effect', async () => {
    const { customer, orderId } = await placeOrder();
    expect((await requestPayment(orderId, 'pay')).status).toBe(HTTP_ACCEPTED);
    const attemptId = await pendingAttemptId(orderId, 'payment');
    const eventId = randomUUID();

    const responses = await Promise.all([
      postWebhook(attemptId, 'succeeded', eventId),
      postWebhook(attemptId, 'succeeded', eventId),
    ]);

    expect(responses.map((r) => r.status)).toEqual([HTTP_OK, HTTP_OK]);
    expect(await paymentStatusOf(orderId)).toBe('paid');
    expect(await prisma.processedWebhookEvent.count()).toBe(1);
    expect((await customerOf(customer.id)).completedOrdersCount).toBe(1);
    expect(await emailRowCount()).toBe(1);
  });

  it('a failed payment after the deadline expires the order and releases stock and coupon', async () => {
    const { customer, product, coupon, orderId } = await placeOrder();
    expect((await requestPayment(orderId, 'pay')).status).toBe(HTTP_ACCEPTED);
    const attemptId = await pendingAttemptId(orderId, 'payment');
    await prisma.$executeRaw`
      UPDATE orders SET expires_at = now() - interval '1 second'
      WHERE id = ${orderId}::uuid`;

    expect((await postWebhook(attemptId, 'failed')).status).toBe(HTTP_OK);

    expect(await paymentStatusOf(orderId)).toBe('expired');
    expect(await attemptOf(attemptId)).toEqual({
      status: 'failed',
      failureReason: 'declined',
    });
    expect(
      (await prisma.product.findUniqueOrThrow({ where: { id: product.id } }))
        .inStock,
    ).toBe(START_STOCK);
    expect(
      (await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } }))
        .expired,
    ).toBe(false);
    const counters = await customerOf(customer.id);
    expect(counters.abandonedOrdersCount).toBe(1);
    expect(counters.completedOrdersCount).toBe(0);
  });

  it('two simultaneous Pays with the same key: both 202, one attempt, one outbox row', async () => {
    const { orderId } = await placeOrder();
    const idempotencyKey = randomUUID();

    const responses = await Promise.all([
      requestPayment(orderId, 'pay', idempotencyKey),
      requestPayment(orderId, 'pay', idempotencyKey),
    ]);

    expect(responses.map((r) => r.status)).toEqual([
      HTTP_ACCEPTED,
      HTTP_ACCEPTED,
    ]);
    expect(await paymentStatusOf(orderId)).toBe('processing');
    expect(await prisma.paymentAttempt.count({ where: { orderId } })).toBe(1);
    expect(
      await prisma.outboxMessage.count({
        where: { type: 'payment_requested' },
      }),
    ).toBe(1);
  });

  it('a failed refund returns the order to paid without a second count or email', async () => {
    const { customer, orderId } = await placeOrder();
    await payAndSettle(orderId, 'succeeded');
    expect((await requestPayment(orderId, 'refund')).status).toBe(
      HTTP_ACCEPTED,
    );
    const refundAttemptId = await pendingAttemptId(orderId, 'refund');

    expect((await postWebhook(refundAttemptId, 'failed')).status).toBe(
      HTTP_OK,
    );

    expect(await paymentStatusOf(orderId)).toBe('paid');
    expect(await attemptOf(refundAttemptId)).toEqual({
      status: 'failed',
      failureReason: 'declined',
    });
    expect((await customerOf(customer.id)).completedOrdersCount).toBe(1);
    expect(await emailRowCount()).toBe(1);
  });
});
