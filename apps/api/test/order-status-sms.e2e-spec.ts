import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import type { AuthUser } from '../src/auth/auth-types.js';
import { OrderStatusService } from '../src/orders/order-status.service.js';
import { OrdersService } from '../src/orders/orders.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TurnstileService } from '../src/turnstile/turnstile.service.js';
import { assertLocalDatabase } from './support/local-database.js';
import { deleteStockAlerts } from './support/stock-alerts.js';

// Acceptance criterion 5, SMS part (docs/TEST_COVERAGE.md): an order change
// queues its SMS in the outbox, in the same transaction (D56). The module is
// compiled but not started, so the outbox worker never runs and the queued
// rows stay as written. Sending them is covered by sms.e2e-spec.ts.

const FUTURE_DATE = '2099-01-01';

describe('Order changes queue SMS (e2e)', () => {
  const base = 20000 + Math.floor(Math.random() * 40000);
  const previousProvider = process.env['SMS_PROVIDER'];
  const phones: string[] = [];
  const orderIds: string[] = [];
  let counter = 0;

  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let statuses: OrderStatusService;
  let orders: OrdersService;
  let countyId: string;
  let productId: string;
  let manager: AuthUser;
  let agentA: { actor: AuthUser; agentId: string };
  let agentB: { actor: AuthUser; agentId: string };

  const newPhone = () => {
    const value = `+2547004${String(base + phones.length).padStart(5, '0')}`;
    phones.push(value);
    return value;
  };

  async function compile(): Promise<TestingModule> {
    return Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TurnstileService)
      .useValue({ verify: vi.fn() })
      .compile();
  }

  async function makeUser(role: 'MANAGER' | 'AGENT'): Promise<AuthUser> {
    const user = await prisma.user.create({
      data: {
        name: `Sms ${role} ${base}`,
        phone: newPhone(),
        // Never used to sign in: the test calls the services directly.
        passwordHash: 'not-a-real-hash',
        role,
        status: 'ACTIVE',
      },
    });
    return { id: user.id, name: user.name, phone: user.phone, role };
  }

  async function makeAgent() {
    const actor = await makeUser('AGENT');
    const agent = await prisma.agent.create({
      data: {
        userId: actor.id,
        displayName: 'Sms Test Agent',
        counties: { create: [{ countyId }] },
      },
    });
    return { actor, agentId: agent.id };
  }

  async function makeOrder(
    status: 'CONFIRMED' | 'ASSIGNED' | 'DISPATCHED',
    agentId: string | null,
  ) {
    counter += 1;
    const order = await prisma.order.create({
      data: {
        orderNo: `TEST-Q-${base}-${counter}`,
        customerName: 'Sms Queue Customer',
        customerPhone: '+254700000444',
        countyId,
        location: 'Test location',
        totalKes: 3999,
        status,
        assignedAgentId: agentId,
        items: { create: [{ productId, quantity: 1, lineTotalKes: 3999 }] },
      },
    });
    orderIds.push(order.id);
    return order.id;
  }

  const queued = (orderId: string) =>
    prisma.outboxItem.findMany({
      where: { orderId },
      select: { type: true, status: true, payload: true },
    });

  // For deleteStockAlerts: the stock alerts this file causes go to every
  // manager, so they are found by time and agent name.
  const startedAt = new Date();

  beforeAll(async () => {
    assertLocalDatabase();
    // The log provider sends nothing; it only switches SMS on.
    process.env['SMS_PROVIDER'] = 'log';
    moduleRef = await compile();
    prisma = moduleRef.get(PrismaService);
    statuses = moduleRef.get(OrderStatusService);
    orders = moduleRef.get(OrdersService);

    const county = await prisma.county.create({
      data: { name: `Sms Queue County ${base}`, code: 970000 + base },
    });
    countyId = county.id;
    // Seeded by prisma/seed.ts with bundles of 1, 2 and 3.
    const product = await prisma.product.findUniqueOrThrow({
      where: { slug: 'prostguard' },
      select: { id: true },
    });
    productId = product.id;
    manager = await makeUser('MANAGER');
    agentA = await makeAgent();
    agentB = await makeAgent();
  });

  afterAll(async () => {
    await deleteStockAlerts(prisma, startedAt, ['Sms Test Agent']);
    const where = { orderId: { in: orderIds } };
    await prisma.outboxItem.deleteMany({ where });
    await prisma.notification.deleteMany({ where });
    await prisma.stockMovement.deleteMany({ where });
    await prisma.payment.deleteMany({ where });
    await prisma.orderStatusHistory.deleteMany({ where });
    await prisma.orderItem.deleteMany({ where });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    const users = await prisma.user.findMany({
      where: { phone: { in: phones } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);
    await prisma.notification.deleteMany({
      where: { userId: { in: userIds } },
    });
    await prisma.agent.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.county.delete({ where: { id: countyId } });
    await prisma.$disconnect();
    if (previousProvider === undefined) delete process.env['SMS_PROVIDER'];
    else process.env['SMS_PROVIDER'] = previousProvider;
  });

  it('queues the "order received" SMS with a storefront order', async () => {
    const created = await orders.create({
      idempotencyKey: crypto.randomUUID(),
      customerName: 'Sms Queue Customer',
      customerPhone: '+254700000444',
      countyId,
      location: 'Test location',
      items: [{ productId, quantity: 1 }],
    });
    const order = await prisma.order.findUniqueOrThrow({
      where: { orderNo: created.orderNo },
      select: { id: true },
    });
    orderIds.push(order.id);

    expect(await queued(order.id)).toEqual([
      {
        type: 'SMS_DISPATCH',
        status: 'PENDING',
        payload: { kind: 'ORDER_RECEIVED' },
      },
    ]);
  });

  it('queues the agent SMS on assignment, naming the agent', async () => {
    const id = await makeOrder('CONFIRMED', null);
    await statuses.change(id, manager, {
      to: 'ASSIGNED',
      agentUserId: agentA.actor.id,
      overrideStock: true,
    });

    expect(await queued(id)).toEqual([
      {
        type: 'SMS_DISPATCH',
        status: 'PENDING',
        payload: { kind: 'AGENT_ASSIGNED', agentId: agentA.agentId },
      },
    ]);
  });

  it('queues a new agent SMS when the manager moves the order to another agent', async () => {
    const id = await makeOrder('ASSIGNED', agentA.agentId);
    await statuses.change(id, manager, {
      to: 'ASSIGNED',
      agentUserId: agentB.actor.id,
      overrideStock: true,
    });

    expect(await queued(id)).toEqual([
      expect.objectContaining({
        payload: { kind: 'AGENT_ASSIGNED', agentId: agentB.agentId },
      }),
    ]);
  });

  it('queues the customer SMS on dispatch and on delivery', async () => {
    const id = await makeOrder('ASSIGNED', agentA.agentId);
    await statuses.change(id, agentA.actor, { to: 'DISPATCHED' });
    await statuses.change(id, agentA.actor, {
      to: 'DELIVERED',
      paymentMethod: 'CASH',
      amountKes: 3999,
    });

    const kinds = (await queued(id)).map(
      (item) => (item.payload as { kind: string }).kind,
    );
    expect(kinds.sort()).toEqual(['ORDER_DELIVERED', 'ORDER_DISPATCHED']);
  });

  it('queues the payload only, never the customer details', async () => {
    const id = await makeOrder('ASSIGNED', agentA.agentId);
    await statuses.change(id, agentA.actor, { to: 'DISPATCHED' });

    const items = await queued(id);
    // Otherwise an empty queue would pass the checks below.
    expect(items).toHaveLength(1);
    const stored = JSON.stringify(items);
    expect(stored).not.toContain('Sms Queue Customer');
    expect(stored).not.toContain('+254700000444');
    expect(stored).not.toContain('Test location');
  });

  it('queues nothing for moves that have no SMS', async () => {
    const rescheduled = await makeOrder('ASSIGNED', agentA.agentId);
    await statuses.change(rescheduled, manager, {
      to: 'RESCHEDULED',
      scheduledDate: FUTURE_DATE,
    });
    const unresponsive = await makeOrder('DISPATCHED', agentA.agentId);
    await statuses.change(unresponsive, agentA.actor, {
      to: 'UNRESPONSIVE',
      failureReason: 'NO_ANSWER',
    });
    const cancelled = await makeOrder('CONFIRMED', null);
    await statuses.change(cancelled, manager, {
      to: 'CANCELLED',
      reason: 'Test cancel',
    });

    expect(await queued(rescheduled)).toEqual([]);
    expect(await queued(unresponsive)).toEqual([]);
    expect(await queued(cancelled)).toEqual([]);
  });

  it('queues nothing when the change is refused', async () => {
    const id = await makeOrder('ASSIGNED', agentA.agentId);
    // Delivery needs a dispatched order (docs/ORDER_LIFECYCLE.md).
    await expect(
      statuses.change(id, agentA.actor, {
        to: 'DELIVERED',
        paymentMethod: 'CASH',
        amountKes: 3999,
      }),
    ).rejects.toThrow();

    expect(await queued(id)).toEqual([]);
  });

  it('queues nothing while SMS is not configured', async () => {
    delete process.env['SMS_PROVIDER'];
    const offModule = await compile();
    try {
      const id = await makeOrder('ASSIGNED', agentA.agentId);
      await offModule
        .get(OrderStatusService)
        .change(id, agentA.actor, { to: 'DISPATCHED' });

      expect(await queued(id)).toEqual([]);
      const order = await prisma.order.findUniqueOrThrow({
        where: { id },
        select: { status: true },
      });
      expect(order.status).toBe('DISPATCHED');
    } finally {
      process.env['SMS_PROVIDER'] = 'log';
      await offModule.get(PrismaService).$disconnect();
    }
  });
});
