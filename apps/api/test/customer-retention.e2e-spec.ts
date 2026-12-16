import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { useLiveAdapter } from '../src/live/live.adapter.js';
import { removeOldCustomerDetails } from '../src/orders/remove-old-customer-details.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TurnstileService } from '../src/turnstile/turnstile.service.js';
import { assertLocalDatabase } from './support/local-database.js';

const PASSWORD = 'test-password-123';
const DAY_MS = 86_400_000;

describe('Customer data retention (e2e, D66)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let hasher: PasswordHasher;
  const base = 20000 + Math.floor(Math.random() * 40000);
  const phones: string[] = [];
  const orderIds: string[] = [];
  let countyId: string;
  let managerCookie: string;
  let managerId: string;
  let a: { userId: string; agentId: string; cookie: string };
  let b: { userId: string; agentId: string; cookie: string };
  let counter = 0;

  const newPhone = () => {
    const value = `+2547008${String(base + phones.length).padStart(5, '0')}`;
    phones.push(value);
    return value;
  };

  function cookieFrom(res: request.Response): string {
    const header = res.headers['set-cookie'] as unknown as string[] | undefined;
    const first = header?.[0];
    if (!first) throw new Error('No Set-Cookie header');
    return first.split(';')[0]!;
  }

  async function makeUser(role: 'AGENT' | 'MANAGER') {
    const user = await prisma.user.create({
      data: {
        name: 'Test User',
        phone: newPhone(),
        passwordHash: await hasher.hash(PASSWORD),
        role,
        status: 'ACTIVE',
      },
    });
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        phone: user.phone,
        password: PASSWORD,
        turnstileToken: 'test-token',
      })
      .expect(200);
    return { user, cookie: cookieFrom(res) };
  }

  async function makeAgent() {
    const { user, cookie } = await makeUser('AGENT');
    const agent = await prisma.agent.create({
      data: {
        userId: user.id,
        displayName: 'Retention Agent',
        counties: { create: [{ countyId }] },
      },
    });
    return { userId: user.id, agentId: agent.id, cookie };
  }

  // A delivered order with its payment, as the agent's history shows it.
  async function order(options: {
    status: 'DELIVERED' | 'CANCELLED' | 'ASSIGNED';
    agentId: string | null;
    daysAgo: number;
    phone?: string;
    paidBy?: string;
  }) {
    counter += 1;
    const at = new Date(Date.now() - options.daysAgo * DAY_MS);
    const created = await prisma.order.create({
      data: {
        orderNo: `TEST-D-${base}-${counter}`,
        customerName: 'Test Customer',
        customerPhone: options.phone ?? '+254700000000',
        countyId,
        location: 'Test location',
        notes: 'Gate is blue',
        totalKes: 3999,
        status: options.status,
        assignedAgentId: options.agentId,
        createdAt: at,
        ...(options.status === 'DELIVERED' ? { deliveredAt: at } : {}),
      },
    });
    orderIds.push(created.id);
    if (options.paidBy) {
      await prisma.payment.create({
        data: {
          orderId: created.id,
          agentId: options.paidBy,
          method: 'CASH',
          amountKes: 3999,
          recordedByUserId: managerId,
          createdAt: at,
        },
      });
    }
    return created.id;
  }

  const agentGet = (id: string, cookie: string) =>
    request(app.getHttpServer())
      .get(`/agent/orders/${id}`)
      .set('Cookie', cookie);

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
    countyId = (
      await prisma.county.create({
        data: { name: `Retention Test County ${base}`, code: 990000 + base },
      })
    ).id;
    const manager = await makeUser('MANAGER');
    managerId = manager.user.id;
    managerCookie = manager.cookie;
    a = await makeAgent();
    b = await makeAgent();
  });

  afterAll(async () => {
    const agentIds = [a.agentId, b.agentId];
    const userIds = [managerId, a.userId, b.userId];
    await prisma.payment.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.agentCounty.deleteMany({
      where: { agentId: { in: agentIds } },
    });
    await prisma.agent.deleteMany({ where: { id: { in: agentIds } } });
    await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.county.delete({ where: { id: countyId } });
    await app.close();
  });

  it('lets an agent open a delivered order for 7 days, with the customer', async () => {
    const recent = await order({
      status: 'DELIVERED',
      agentId: a.agentId,
      daysAgo: 2,
    });
    const res = await agentGet(recent, a.cookie).expect(200);
    expect(res.body).toMatchObject({
      status: 'DELIVERED',
      customerName: 'Test Customer',
      customerPhone: '+254700000000',
      location: 'Test location',
    });
    expect(res.body.deliveredAt).toEqual(expect.any(String));

    const old = await order({
      status: 'DELIVERED',
      agentId: a.agentId,
      daysAgo: 8,
    });
    await agentGet(old, a.cookie).expect(404);
    // Another agent never sees it.
    await agentGet(recent, b.cookie).expect(404);
    // Still not in the list of open orders.
    const list = await request(app.getHttpServer())
      .get('/agent/orders')
      .set('Cookie', a.cookie)
      .expect(200);
    expect((list.body as { id: string }[]).map((o) => o.id)).not.toContain(
      recent,
    );
  });

  it('closes a cancelled or reassigned order at once', async () => {
    const cancelled = await order({
      status: 'CANCELLED',
      agentId: a.agentId,
      daysAgo: 0,
    });
    await agentGet(cancelled, a.cookie).expect(404);
    // Delivered by A, later moved to B by the manager: A loses it.
    const moved = await order({
      status: 'DELIVERED',
      agentId: b.agentId,
      daysAgo: 1,
    });
    await agentGet(moved, a.cookie).expect(404);
  });

  it('links history entries only while the order is open to the agent', async () => {
    const recent = await order({
      status: 'DELIVERED',
      agentId: a.agentId,
      daysAgo: 1,
      paidBy: a.agentId,
    });
    const old = await order({
      status: 'DELIVERED',
      agentId: a.agentId,
      daysAgo: 9,
      paidBy: a.agentId,
    });
    const res = await request(app.getHttpServer())
      .get('/agent/history?range=all')
      .set('Cookie', a.cookie)
      .expect(200);
    const rows = res.body.deliveries as {
      orderNo: string;
      openOrderId: string | null;
    }[];
    const byNo = (id: string) =>
      rows.find((row) => row.orderNo === orderNoOf.get(id))?.openOrderId;
    const orderNoOf = new Map(
      (
        await prisma.order.findMany({
          where: { id: { in: [recent, old] } },
          select: { id: true, orderNo: true },
        })
      ).map((row) => [row.id, row.orderNo]),
    );
    expect(byNo(recent)).toBe(recent);
    expect(byNo(old)).toBeNull();
  });

  it('removes customer details 2 years after the last order, only when told to', async () => {
    const gone = newPhone();
    const kept = newPhone();
    const goneOld = await order({
      status: 'DELIVERED',
      agentId: a.agentId,
      daysAgo: 900,
      phone: gone,
    });
    const goneOlder = await order({
      status: 'CANCELLED',
      agentId: null,
      daysAgo: 1000,
      phone: gone,
    });
    // Same customer ordered recently: nothing of theirs is removed.
    const keptOld = await order({
      status: 'DELIVERED',
      agentId: a.agentId,
      daysAgo: 900,
      phone: kept,
    });
    await order({
      status: 'DELIVERED',
      agentId: a.agentId,
      daysAgo: 30,
      phone: kept,
    });

    const counted = await removeOldCustomerDetails(prisma, { apply: false });
    expect(counted.applied).toBe(false);
    expect(counted.customers).toBeGreaterThanOrEqual(1);
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: goneOld } }))
        .customerName,
    ).toBe('Test Customer');

    const applied = await removeOldCustomerDetails(prisma, { apply: true });
    expect(applied.applied).toBe(true);
    for (const id of [goneOld, goneOlder]) {
      const row = await prisma.order.findUniqueOrThrow({ where: { id } });
      expect(row).toMatchObject({
        customerName: 'Removed',
        customerPhone: '',
        location: 'Removed',
        notes: null,
        totalKes: 3999,
      });
    }
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: keptOld } }))
        .customerPhone,
    ).toBe(kept);

    // The manager's page does not group removed customers together.
    const detail = await request(app.getHttpServer())
      .get(`/manager/orders/${goneOld}`)
      .set('Cookie', managerCookie)
      .expect(200);
    expect(detail.body.samePhone.openOrders).toEqual([]);

    // Running again changes nothing more.
    expect(
      (await removeOldCustomerDetails(prisma, { apply: true })).orders,
    ).toBe(0);
  });
});
