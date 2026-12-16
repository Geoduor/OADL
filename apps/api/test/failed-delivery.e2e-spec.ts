import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { useLiveAdapter } from '../src/live/live.adapter.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TurnstileService } from '../src/turnstile/turnstile.service.js';
import { assertLocalDatabase } from './support/local-database.js';

const PASSWORD = 'test-password-123';

import { FailedDeliveryReviewService } from '../src/orders/failed-delivery-review.service.js';

type AgentOrder = {
  id: string;
  status: string;
  attemptCount: number;
  lastFailureReason: string | null;
  needsManagerSince: string | null;
};

describe('Failed deliveries and the manager review (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let hasher: PasswordHasher;
  const base = 60000 + Math.floor(Math.random() * 30000);
  const phones: string[] = [];
  const orderIds: string[] = [];
  let countyId: string;
  let managerCookie: string;
  let a: { cookie: string; agentId: string; userId: string };
  let counter = 0;
  let review: FailedDeliveryReviewService;

  const newPhone = () => {
    const value = `+2547003${String(base + phones.length).padStart(5, '0')}`;
    phones.push(value);
    return value;
  };

  function cookieFrom(res: request.Response): string {
    const header = res.headers['set-cookie'] as unknown as string[] | undefined;
    const first = header?.[0];
    if (!first) {
      throw new Error('No Set-Cookie header');
    }
    return first.split(';')[0]!;
  }

  async function signIn(phone: string) {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ phone, password: PASSWORD, turnstileToken: 'test-token' })
      .expect(200);
    return cookieFrom(res);
  }

  async function makeUser(role: 'AGENT' | 'MANAGER') {
    return prisma.user.create({
      data: {
        name: 'Test User',
        phone: newPhone(),
        passwordHash: await hasher.hash(PASSWORD),
        role,
        status: 'ACTIVE',
      },
    });
  }

  async function makeAgent() {
    const user = await makeUser('AGENT');
    const agent = await prisma.agent.create({
      data: {
        userId: user.id,
        displayName: 'Test Agent',
        counties: { create: [{ countyId }] },
      },
    });
    return {
      cookie: await signIn(user.phone),
      agentId: agent.id,
      userId: user.id,
    };
  }

  async function makeOrder(status: string, agentId: string | null) {
    counter += 1;
    const order = await prisma.order.create({
      data: {
        orderNo: `TEST-FD-${base}-${counter}`,
        customerName: `Customer ${counter}`,
        customerPhone: '+254700000000',
        countyId,
        location: 'Test location',
        totalKes: 3999,
        status: status as 'ASSIGNED',
        assignedAgentId: agentId,
      },
    });
    orderIds.push(order.id);
    return order.id;
  }

  const agentMove = (id: string, body: object, cookie: string) =>
    request(app.getHttpServer())
      .post(`/agent/orders/${id}/status`)
      .set('Cookie', cookie)
      .send(body);

  beforeAll(async () => {
    assertLocalDatabase();
    hasher = new PasswordHasher({ logN: 10 });
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PasswordHasher)
      .useValue(hasher)
      .overrideProvider(TurnstileService)
      .useValue({ verify: vi.fn() })
      .compile();
    app = moduleRef.createNestApplication();
    useLiveAdapter(app);
    await app.init();
    prisma = moduleRef.get(PrismaService);
    review = moduleRef.get(FailedDeliveryReviewService);

    const county = await prisma.county.create({
      data: { name: `Failed Delivery County ${base}`, code: 960000 + base },
    });
    countyId = county.id;
    const manager = await makeUser('MANAGER');
    managerCookie = await signIn(manager.phone);
    a = await makeAgent();
  });

  afterAll(async () => {
    const users = await prisma.user.findMany({
      where: { phone: { in: phones } },
      select: { id: true },
    });
    const ids = users.map((user) => user.id);
    await prisma.stockMovement.deleteMany({
      where: { orderId: { in: orderIds } },
    });
    await prisma.payment.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.orderStatusHistory.deleteMany({
      where: { orderId: { in: orderIds } },
    });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.agentCounty.deleteMany({
      where: { agent: { userId: { in: ids } } },
    });
    await prisma.agent.deleteMany({ where: { userId: { in: ids } } });
    await prisma.session.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.county.delete({ where: { id: countyId } });
    await app.close();
  });

  const managerMove = (id: string, body: object) =>
    request(app.getHttpServer())
      .post(`/manager/orders/${id}/status`)
      .set('Cookie', managerCookie)
      .send(body);

  const orderRow = (id: string) =>
    prisma.order.findUniqueOrThrow({ where: { id } });

  it('needs a reason that fits the move, and a note for "other"', async () => {
    const id = await makeOrder('DISPATCHED', a.agentId);
    await agentMove(id, { to: 'UNRESPONSIVE' }, a.cookie).expect(400);
    // Asked for another day is a reschedule, not unresponsive.
    await agentMove(
      id,
      { to: 'UNRESPONSIVE', failureReason: 'ANOTHER_DAY' },
      a.cookie,
    ).expect(400);
    await agentMove(
      id,
      { to: 'UNRESPONSIVE', failureReason: 'OTHER' },
      a.cookie,
    ).expect(400);
    expect((await orderRow(id)).status).toBe('DISPATCHED');
  });

  it('records the reason and starts the 7-day clock', async () => {
    const id = await makeOrder('ASSIGNED', a.agentId);
    await agentMove(id, { to: 'DISPATCHED' }, a.cookie).expect(200);
    const started = (await orderRow(id)).firstAttemptAt;
    expect(started).not.toBeNull();
    const res = await agentMove(
      id,
      { to: 'UNRESPONSIVE', failureReason: 'PHONE_OFF' },
      a.cookie,
    ).expect(200);
    const body = res.body as AgentOrder;
    expect(body.lastFailureReason).toBe('PHONE_OFF');
    expect(body.needsManagerSince).toBeNull();
    const row = await orderRow(id);
    // The clock keeps the first try.
    expect(row.firstAttemptAt).toEqual(started);
    const history = await prisma.orderStatusHistory.findFirstOrThrow({
      where: { orderId: id, toStatus: 'UNRESPONSIVE' },
    });
    expect(history.failureReason).toBe('PHONE_OFF');
  });

  it('reschedules for "no money now" and keeps the order with the agent', async () => {
    const id = await makeOrder('DISPATCHED', a.agentId);
    await agentMove(
      id,
      {
        to: 'RESCHEDULED',
        failureReason: 'NO_MONEY',
        scheduledDate: '2999-01-01',
      },
      a.cookie,
    ).expect(200);
    const row = await orderRow(id);
    expect(row.status).toBe('RESCHEDULED');
    expect(row.needsManagerSince).toBeNull();
    await agentMove(id, { to: 'DISPATCHED' }, a.cookie).expect(200);
  });

  it('sends "refused" to the manager, who cancels it', async () => {
    const id = await makeOrder('DISPATCHED', a.agentId);
    await agentMove(
      id,
      { to: 'UNRESPONSIVE', failureReason: 'REFUSED' },
      a.cookie,
    ).expect(200);
    const row = await orderRow(id);
    expect(row.needsManagerWhy).toBe('AGENT_REASON');
    expect(row.needsManagerSince).not.toBeNull();
    // The agent cannot move it on while it waits on the manager.
    const blocked = await agentMove(id, { to: 'DISPATCHED' }, a.cookie).expect(
      409,
    );
    expect((blocked.body as { code?: string }).code).toBe('WITH_MANAGER');

    const list = await request(app.getHttpServer())
      .get('/manager/orders?needsManager=true&limit=100')
      .set('Cookie', managerCookie)
      .expect(200);
    const ids = (list.body as { orders: { id: string }[] }).orders.map(
      (o) => o.id,
    );
    expect(ids).toContain(id);

    await managerMove(id, {
      to: 'CANCELLED',
      reason: 'Customer refused at the door',
    }).expect(200);
    const after = await orderRow(id);
    expect(after.status).toBe('CANCELLED');
    expect(after.needsManagerSince).toBeNull();
  });

  it('tells the managers when an order needs their decision', async () => {
    const id = await makeOrder('DISPATCHED', a.agentId);
    await agentMove(
      id,
      {
        to: 'UNRESPONSIVE',
        failureReason: 'OTHER',
        reason: 'Gate locked, no one there',
      },
      a.cookie,
    ).expect(200);
    const notes = await prisma.notification.findMany({
      where: { orderId: id, title: 'Order needs your decision' },
    });
    expect(notes.length).toBeGreaterThan(0);
  });

  it('sends the order to the manager after the third failed try', async () => {
    const id = await makeOrder('DISPATCHED', a.agentId);
    const fail = () =>
      agentMove(
        id,
        { to: 'UNRESPONSIVE', failureReason: 'NO_ANSWER' },
        a.cookie,
      ).expect(200);
    await fail();
    await agentMove(id, { to: 'DISPATCHED' }, a.cookie).expect(200);
    await fail();
    expect((await orderRow(id)).needsManagerSince).toBeNull();
    await agentMove(id, { to: 'DISPATCHED' }, a.cookie).expect(200);
    await fail();
    const row = await orderRow(id);
    expect(row.attemptCount).toBe(3);
    expect(row.needsManagerWhy).toBe('TOO_MANY_TRIES');
    await agentMove(id, { to: 'DISPATCHED' }, a.cookie).expect(409);

    // The manager reached the customer and gives the agent a new date.
    await managerMove(id, {
      to: 'RESCHEDULED',
      scheduledDate: '2999-02-01',
    }).expect(200);
    const after = await orderRow(id);
    expect(after.needsManagerSince).toBeNull();
    expect(after.managerReviewedAt).not.toBeNull();
    await agentMove(id, { to: 'DISPATCHED' }, a.cookie).expect(200);
  });

  it('sends the order to the manager 7 days after the first try', async () => {
    const id = await makeOrder('RESCHEDULED', a.agentId);
    const eightDaysAgo = new Date(Date.now() - 8 * 86_400_000);
    await prisma.order.update({
      where: { id },
      data: { firstAttemptAt: eightDaysAgo },
    });
    // The agent's own request already sees the limit.
    await agentMove(id, { to: 'DISPATCHED' }, a.cookie).expect(409);

    expect(await review.sweep()).toBeGreaterThanOrEqual(1);
    const row = await orderRow(id);
    expect(row.needsManagerWhy).toBe('TOO_MANY_DAYS');
    // A second sweep does not notify again.
    const before = await prisma.notification.count({ where: { orderId: id } });
    await review.sweep();
    expect(await prisma.notification.count({ where: { orderId: id } })).toBe(
      before,
    );

    // Once the manager has decided, the 7-day rule does not fire again.
    await managerMove(id, { to: 'ASSIGNED', agentUserId: a.userId }).expect(
      200,
    );
    await review.sweep();
    expect((await orderRow(id)).needsManagerSince).toBeNull();
    await agentMove(id, { to: 'DISPATCHED' }, a.cookie).expect(200);
  });

  it('still lets the agent record a delivery while the manager decides', async () => {
    const id = await makeOrder('DISPATCHED', a.agentId);
    await prisma.order.update({
      where: { id },
      data: { needsManagerSince: new Date(), needsManagerWhy: 'AGENT_REASON' },
    });
    await agentMove(
      id,
      { to: 'DELIVERED', paymentMethod: 'CASH', amountKes: 3999 },
      a.cookie,
    ).expect(200);
    const row = await orderRow(id);
    expect(row.status).toBe('DELIVERED');
    expect(row.needsManagerSince).toBeNull();
  });
});
