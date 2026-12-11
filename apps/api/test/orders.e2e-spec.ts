import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { useLiveAdapter } from '../src/live/live.adapter.js';
import { OrdersService } from '../src/orders/orders.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TurnstileService } from '../src/turnstile/turnstile.service.js';
import { assertLocalDatabase } from './support/local-database.js';

type OrderJson = {
  orderNo: string;
  trackingToken: string;
  status: string;
  totalKes: number;
  items: { productName: string; quantity: number; lineTotalKes: number }[];
};

// All data is fake. Rows are unique to this file and deleted in afterAll.
describe('POST /orders (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const stamp = Date.now();
  let countyId: string;
  let productId: string;
  let hiddenProductId: string;
  // Cloudflare is not called in tests; see turnstile.service.spec.ts.
  const verify = vi.fn();

  const body = (overrides: Record<string, unknown> = {}) => ({
    idempotencyKey: randomUUID(),
    turnstileToken: 'XXXX.DUMMY.TOKEN.XXXX',
    customerName: 'Test Customer',
    customerPhone: '0700 000 000',
    countyId,
    location: 'Test estate, near the test stage',
    items: [{ productId, quantity: 2 }],
    ...overrides,
  });

  beforeAll(async () => {
    assertLocalDatabase();
    verify.mockResolvedValue(undefined);
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(TurnstileService)
      .useValue({ verify })
      .compile();
    app = moduleRef.createNestApplication();
    useLiveAdapter(app);
    await app.init();
    prisma = moduleRef.get(PrismaService);

    const county = await prisma.county.create({
      data: {
        name: `Test County ${stamp}`,
        code: 800000 + Math.floor(Math.random() * 90000),
      },
    });
    countyId = county.id;
    const product = await prisma.product.create({
      data: {
        name: 'TEST ORDER PRODUCT',
        slug: `test-order-flow-${stamp}`,
        prices: {
          create: [
            { quantity: 1, priceKes: 100 },
            { quantity: 2, priceKes: 180 },
            { quantity: 3, priceKes: 250, active: false },
          ],
        },
      },
    });
    productId = product.id;
    const hidden = await prisma.product.create({
      data: {
        name: 'TEST HIDDEN ORDER PRODUCT',
        slug: `test-order-hidden-${stamp}`,
        active: false,
        prices: { create: [{ quantity: 1, priceKes: 100 }] },
      },
    });
    hiddenProductId = hidden.id;
  });

  afterAll(async () => {
    const orders = await prisma.order.findMany({
      where: { countyId },
      select: { id: true },
    });
    const orderIds = orders.map((order) => order.id);
    await prisma.orderStatusHistory.deleteMany({
      where: { orderId: { in: orderIds } },
    });
    await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.productPrice.deleteMany({
      where: { productId: { in: [productId, hiddenProductId] } },
    });
    await prisma.product.deleteMany({
      where: { id: { in: [productId, hiddenProductId] } },
    });
    await prisma.county.delete({ where: { id: countyId } });
    await app.close();
  });

  it('creates a PLACED order and prices it from the database', async () => {
    const response = await request(app.getHttpServer())
      .post('/orders')
      .send(
        body({
          // Client-supplied money and status must be ignored.
          totalKes: 1,
          status: 'DELIVERED',
          items: [{ productId, quantity: 2, priceKes: 1 }],
        }),
      )
      .expect(201);
    const order = response.body as OrderJson;

    expect(order.orderNo).toMatch(/^OADL-\d{6}-\d{4}$/);
    expect(order.status).toBe('PLACED');
    expect(order.totalKes).toBe(180);
    expect(order.items).toEqual([
      { productName: 'TEST ORDER PRODUCT', quantity: 2, lineTotalKes: 180 },
    ]);
    expect(Object.keys(response.body as object).sort()).toEqual([
      'items',
      'orderNo',
      'status',
      'totalKes',
      'trackingToken',
    ]);

    const saved = await prisma.order.findUnique({
      where: { orderNo: order.orderNo },
      include: { items: true, history: true },
    });
    expect(saved?.customerPhone).toBe('+254700000000');
    expect(saved?.source).toBe('STOREFRONT');
    expect(saved?.items).toHaveLength(1);
    expect(saved?.history).toHaveLength(1);
    expect(saved?.history[0]?.toStatus).toBe('PLACED');
  });

  it('returns the first order when the same idempotency key is sent twice', async () => {
    const payload = body();
    const first = await request(app.getHttpServer())
      .post('/orders')
      .send(payload)
      .expect(201);
    const second = await request(app.getHttpServer())
      .post('/orders')
      .send(payload)
      .expect(201);

    expect((second.body as OrderJson).orderNo).toBe(
      (first.body as OrderJson).orderNo,
    );
    const count = await prisma.order.count({
      where: { idempotencyKey: payload.idempotencyKey },
    });
    expect(count).toBe(1);
  });

  it('creates exactly one order when the same submit runs many times at once', async () => {
    // Straight to the service so all calls start in the same tick: each asks
    // "does this key exist?" before any order is saved, and the unique key
    // must stop the rest. (Over HTTP the requests arrive too far apart to
    // reach that path reliably.)
    const orders = app.get(OrdersService);
    const idempotencyKey = randomUUID();
    const input = {
      idempotencyKey,
      customerName: 'Test Customer',
      customerPhone: '+254700000000',
      countyId,
      location: 'Test estate, near the test stage',
      items: [{ productId, quantity: 2 }],
    };
    const results = await Promise.all(
      Array.from({ length: 10 }, () => orders.create(input)),
    );
    expect(new Set(results.map((r) => r.orderNo)).size).toBe(1);
    expect(await prisma.order.count({ where: { idempotencyKey } })).toBe(1);
  });

  it.each([
    ['a quantity that is not an offered bundle', { quantity: 5 }],
    ['a bundle that is switched off', { quantity: 3 }],
  ])('rejects %s', async (_label, line) => {
    await request(app.getHttpServer())
      .post('/orders')
      .send(body({ items: [{ productId, ...line }] }))
      .expect(400);
  });

  it('rejects an inactive product', async () => {
    await request(app.getHttpServer())
      .post('/orders')
      .send(body({ items: [{ productId: hiddenProductId, quantity: 1 }] }))
      .expect(400);
  });

  it('rejects an unknown county', async () => {
    await request(app.getHttpServer())
      .post('/orders')
      .send(body({ countyId: randomUUID() }))
      .expect(400);
  });

  it('rejects a bad phone without echoing it back', async () => {
    const response = await request(app.getHttpServer())
      .post('/orders')
      .send(body({ customerPhone: '12345' }))
      .expect(400);
    expect(JSON.stringify(response.body)).not.toContain('12345');
  });

  it('does not check Turnstile again for a repeated idempotency key', async () => {
    verify.mockClear();
    const payload = body();
    await request(app.getHttpServer())
      .post('/orders')
      .send(payload)
      .expect(201);
    await request(app.getHttpServer())
      .post('/orders')
      .send(payload)
      .expect(201);
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it('refuses the order and saves nothing when the bot check fails', async () => {
    verify.mockRejectedValueOnce(new BadRequestException('Bot check failed'));
    const payload = body();
    await request(app.getHttpServer())
      .post('/orders')
      .send(payload)
      .expect(400);
    const count = await prisma.order.count({
      where: { idempotencyKey: payload.idempotencyKey },
    });
    expect(count).toBe(0);
  });

  it('rejects a missing bot-check token', async () => {
    await request(app.getHttpServer())
      .post('/orders')
      .send(body({ turnstileToken: undefined }))
      .expect(400);
  });

  it('rejects a missing idempotency key', async () => {
    await request(app.getHttpServer())
      .post('/orders')
      .send(body({ idempotencyKey: undefined }))
      .expect(400);
  });

  describe('GET /track/:token', () => {
    it('shows only the order number and status', async () => {
      const created = await request(app.getHttpServer())
        .post('/orders')
        .send(body())
        .expect(201);
      const order = created.body as OrderJson;
      expect(order.trackingToken).toMatch(/^[A-Za-z0-9_-]{22}$/);

      const response = await request(app.getHttpServer())
        .get(`/track/${order.trackingToken}`)
        .expect(200);
      expect(response.body).toEqual({
        orderNo: order.orderNo,
        status: 'PLACED',
      });
      expect(response.headers['cache-control']).toContain('no-store');
      const text = JSON.stringify(response.body);
      expect(text).not.toContain('Test Customer');
      expect(text).not.toContain('254700000000');
      expect(text).not.toContain('Test estate');
    });

    it('reflects a status change', async () => {
      const created = await request(app.getHttpServer())
        .post('/orders')
        .send(body())
        .expect(201);
      const order = created.body as OrderJson;
      // Test setup only: the real status change goes through OrderStatusService.
      await prisma.order.update({
        where: { orderNo: order.orderNo },
        data: { status: 'CONFIRMED' },
      });
      const response = await request(app.getHttpServer())
        .get(`/track/${order.trackingToken}`)
        .expect(200);
      expect((response.body as { status: string }).status).toBe('CONFIRMED');
    });

    it('returns the same token when the same idempotency key is sent twice', async () => {
      const payload = body();
      const first = await request(app.getHttpServer())
        .post('/orders')
        .send(payload)
        .expect(201);
      const second = await request(app.getHttpServer())
        .post('/orders')
        .send(payload);
      expect((second.body as OrderJson).trackingToken).toBe(
        (first.body as OrderJson).trackingToken,
      );
    });

    it('answers 404 for an unknown token, a badly formed token and an order number', async () => {
      const created = await request(app.getHttpServer())
        .post('/orders')
        .send(body())
        .expect(201);
      const order = created.body as OrderJson;
      await request(app.getHttpServer())
        .get(`/track/${'A'.repeat(22)}`)
        .expect(404);
      await request(app.getHttpServer()).get('/track/short').expect(404);
      await request(app.getHttpServer())
        .get(`/track/${order.orderNo}`)
        .expect(404);
    });

    it('does not find an order made before tracking existed', async () => {
      const created = await request(app.getHttpServer())
        .post('/orders')
        .send(body())
        .expect(201);
      const order = created.body as OrderJson;
      await prisma.order.update({
        where: { orderNo: order.orderNo },
        data: { trackingToken: null },
      });
      await request(app.getHttpServer())
        .get(`/track/${order.trackingToken}`)
        .expect(404);
    });
  });
});
