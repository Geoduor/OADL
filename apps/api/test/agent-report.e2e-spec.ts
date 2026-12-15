import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import request from 'supertest';
import { App } from 'supertest/types.js';
import type { OrderStatus } from '../src/generated/prisma/client.js';
import { AppModule } from '../src/app.module.js';
import { useLiveAdapter } from '../src/live/live.adapter.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TurnstileService } from '../src/turnstile/turnstile.service.js';
import { assertLocalDatabase } from './support/local-database.js';

const PASSWORD = 'test-password-123';

type Row = {
  agentId: string;
  agentName: string;
  active: boolean;
  assigned: number;
  delivered: number;
  unresponsive: number;
  rescheduled: number;
  cancelled: number;
  deliveredRate: number | null;
  openNow: number;
};

// Deliveries per agent (manager only). All data is fake and deleted in
// afterAll. Rows are found by this run's own agent ids, so data from other
// test files never changes what is checked here.
describe('Deliveries per agent report (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let hasher: PasswordHasher;
  const base = 20000 + Math.floor(Math.random() * 40000);
  const phones: string[] = [];
  const orderIds: string[] = [];
  const agentIds: string[] = [];
  let countyId: string;
  let managerCookie: string;
  let agentCookie: string;
  let counter = 0;

  async function makeUser(role: 'AGENT' | 'MANAGER') {
    const phone = `+2547118${String(base + phones.length).padStart(5, '0')}`;
    phones.push(phone);
    const user = await prisma.user.create({
      data: {
        name: `Agent report ${role}`,
        phone,
        passwordHash: await hasher.hash(PASSWORD),
        role,
        status: 'ACTIVE',
      },
    });
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ phone, password: PASSWORD, turnstileToken: 'test-token' })
      .expect(200);
    const header = res.headers['set-cookie'] as unknown as string[];
    return { cookie: header[0]!.split(';')[0]!, userId: user.id };
  }

  async function makeAgent(name: string, active = true) {
    const user = await makeUser('AGENT');
    const agent = await prisma.agent.create({
      data: { userId: user.userId, displayName: name, active },
    });
    agentIds.push(agent.id);
    return { ...user, agentId: agent.id };
  }

  // An order with its history: each step is [status, agent after the change].
  async function makeOrder(
    steps: [OrderStatus, string | null][],
    at: Date = new Date(),
  ) {
    counter += 1;
    const last = steps[steps.length - 1]!;
    const order = await prisma.order.create({
      data: {
        orderNo: `TEST-AR-${base}-${counter}`,
        customerName: 'Agent Report Customer',
        customerPhone: '+254700000000',
        countyId,
        location: 'Test location',
        totalKes: 3999,
        status: last[0],
        assignedAgentId: last[1],
      },
    });
    orderIds.push(order.id);
    await prisma.orderStatusHistory.createMany({
      data: steps.map(([toStatus, agentId], index) => ({
        orderId: order.id,
        toStatus,
        agentId,
        createdAt: new Date(at.getTime() + index * 1000),
      })),
    });
  }

  const from = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const to = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const report = (query: Record<string, string>, cookie = managerCookie) =>
    request(app.getHttpServer())
      .get('/manager/reports/agents')
      .query(query)
      .set('Cookie', cookie);
  const rowsOf = (res: request.Response) => (res.body as { rows: Row[] }).rows;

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
        data: { name: `Agent Report County ${base}`, code: 980000 + base },
      })
    ).id;
    managerCookie = (await makeUser('MANAGER')).cookie;
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.orderStatusHistory.deleteMany({
      where: { orderId: { in: orderIds } },
    });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.agent.deleteMany({ where: { id: { in: agentIds } } });
    const users = await prisma.user.findMany({
      where: { phone: { in: phones } },
      select: { id: true },
    });
    await prisma.session.deleteMany({
      where: { userId: { in: users.map((user) => user.id) } },
    });
    await prisma.user.deleteMany({ where: { phone: { in: phones } } });
    await prisma.county.delete({ where: { id: countyId } });
    await app.close();
  });

  it('counts what happened to each agent’s orders in the dates', async () => {
    const one = await makeAgent(`Agent One ${base}`);
    const two = await makeAgent(`Agent Two ${base}`);
    agentCookie = one.cookie;
    const a = one.agentId;
    const b = two.agentId;

    // Delivered by one.
    await makeOrder([
      ['PLACED', null],
      ['CONFIRMED', null],
      ['ASSIGNED', a],
      ['DISPATCHED', a],
      ['DELIVERED', a],
    ]);
    // With one, not answering twice, rescheduled, still open.
    await makeOrder([
      ['CONFIRMED', null],
      ['ASSIGNED', a],
      ['UNRESPONSIVE', a],
      ['DISPATCHED', a],
      ['UNRESPONSIVE', a],
      ['RESCHEDULED', a],
    ]);
    // Moved from one to two before dispatch, then cancelled with two.
    await makeOrder([
      ['CONFIRMED', null],
      ['ASSIGNED', a],
      ['ASSIGNED', b],
      ['CANCELLED', b],
    ]);
    // Delivered by two long ago: outside the dates.
    await makeOrder(
      [
        ['ASSIGNED', b],
        ['DISPATCHED', b],
        ['DELIVERED', b],
      ],
      new Date('2020-01-01T09:00:00Z'),
    );

    const res = await report({ from, to }).expect(200);
    const rows = rowsOf(res);
    expect(rows.find((row) => row.agentId === a)).toEqual({
      agentId: a,
      agentName: `Agent One ${base}`,
      active: true,
      assigned: 3,
      delivered: 1,
      unresponsive: 2,
      rescheduled: 1,
      cancelled: 0,
      deliveredRate: 100,
      openNow: 1,
    });
    expect(rows.find((row) => row.agentId === b)).toMatchObject({
      assigned: 1,
      delivered: 0,
      cancelled: 1,
      deliveredRate: 0,
      openNow: 0,
    });
    // Counts only: no customer details anywhere in the answer.
    expect(JSON.stringify(res.body)).not.toContain('Agent Report Customer');
    expect(JSON.stringify(res.body)).not.toContain('+254700000000');
  });

  it('counts the old dates on their own', async () => {
    const res = await report({ from: '2020-01-01', to: '2020-01-01' }).expect(
      200,
    );
    const b = agentIds[1]!;
    expect(rowsOf(res).find((row) => row.agentId === b)).toMatchObject({
      assigned: 1,
      delivered: 1,
      deliveredRate: 100,
    });
  });

  it('leaves out a disabled agent with nothing to show', async () => {
    const idle = await makeAgent(`Idle Disabled ${base}`, false);
    const res = await report({ from, to }).expect(200);
    expect(rowsOf(res).some((row) => row.agentId === idle.agentId)).toBe(false);
  });

  it('checks the dates', async () => {
    await report({ from }).expect(400);
    await report({ from: '2026-12-10', to: '2026-12-01' }).expect(400);
    await report({ from: '2024-01-01', to: '2026-01-01' }).expect(400);
  });

  it('is for the manager only', async () => {
    await report({ from, to }, agentCookie).expect(403);
    await request(app.getHttpServer())
      .get('/manager/reports/agents')
      .query({ from, to })
      .expect(401);
  });
});
