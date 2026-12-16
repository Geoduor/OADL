import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { useLiveAdapter } from '../src/live/live.adapter.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { nairobiToday } from '../src/time/nairobi.js';
import { TurnstileService } from '../src/turnstile/turnstile.service.js';
import { assertLocalDatabase } from './support/local-database.js';

const PASSWORD = 'test-password-123';
const DAY_MS = 86_400_000;

type AgentCash = {
  collectedKes: number;
  expensesKes: number;
  sentKes: number;
  waitingConfirmKes: number;
  heldKes: number;
  heldFromEarlierDaysKes: number;
  today: { collectedKes: number; expensesKes: number; sentKes: number };
  expenses: {
    id: string;
    amountKes: number;
    reason: string;
    spentOn: string;
  }[];
  handovers: { id: string; amountKes: number; confirmedAt: string | null }[];
};

describe('Cash hand-over (e2e, D69)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let hasher: PasswordHasher;
  const base = 20000 + Math.floor(Math.random() * 40000);
  const phones: string[] = [];
  const orderIds: string[] = [];
  let countyId: string;
  let managerCookie: string;
  let managerId: string;
  let agentA: { userId: string; agentId: string; cookie: string };
  let agentB: { userId: string; agentId: string; cookie: string };
  let counter = 0;

  const newPhone = () => {
    const value = `+2547006${String(base + phones.length).padStart(5, '0')}`;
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
        displayName: `Cash Agent ${base}-${phones.length}`,
        counties: { create: [{ countyId }] },
      },
    });
    return { userId: user.id, agentId: agent.id, cookie };
  }

  async function pay(
    agent: { agentId: string },
    method: 'CASH' | 'MPESA',
    amountKes: number,
    createdAt?: Date,
  ) {
    counter += 1;
    const order = await prisma.order.create({
      data: {
        orderNo: `TEST-C-${base}-${counter}`,
        customerName: 'Test Customer',
        customerPhone: '+254700000000',
        countyId,
        location: 'Test location',
        totalKes: amountKes,
        status: 'DELIVERED',
      },
    });
    orderIds.push(order.id);
    await prisma.payment.create({
      data: {
        orderId: order.id,
        agentId: agent.agentId,
        method,
        amountKes,
        recordedByUserId: managerId,
        ...(createdAt ? { createdAt } : {}),
      },
    });
  }

  const http = () => app.getHttpServer();
  const mine = async (agent: { cookie: string }) =>
    (
      await request(http())
        .get('/agent/cash')
        .set('Cookie', agent.cookie)
        .expect(200)
    ).body as AgentCash;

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
        data: { name: `Cash Test County ${base}`, code: 970000 + base },
      })
    ).id;
    const manager = await makeUser('MANAGER');
    managerId = manager.user.id;
    managerCookie = manager.cookie;
    agentA = await makeAgent();
    agentB = await makeAgent();
  });

  afterAll(async () => {
    const agentIds = [agentA.agentId, agentB.agentId];
    const userIds = [managerId, agentA.userId, agentB.userId];
    await prisma.cashHandover.deleteMany({
      where: { agentId: { in: agentIds } },
    });
    await prisma.agentExpense.deleteMany({
      where: { agentId: { in: agentIds } },
    });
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

  it('is closed to visitors, and each side to the other role', async () => {
    await request(http()).get('/agent/cash').expect(401);
    await request(http())
      .get('/agent/cash')
      .set('Cookie', managerCookie)
      .expect(403);
    await request(http())
      .get('/manager/cash')
      .set('Cookie', agentA.cookie)
      .expect(403);
    await request(http())
      .post('/agent/cash/handovers')
      .set('Cookie', managerCookie)
      .send({ amountKes: 100 })
      .expect(403);
  });

  it('counts cash and M-Pesa collected as held', async () => {
    await pay(agentA, 'CASH', 3_000);
    await pay(agentA, 'MPESA', 2_000);
    const cash = await mine(agentA);
    expect(cash).toMatchObject({
      collectedKes: 5_000,
      expensesKes: 0,
      sentKes: 0,
      heldKes: 5_000,
      heldFromEarlierDaysKes: 0,
      today: { collectedKes: 5_000, expensesKes: 0, sentKes: 0 },
    });
  });

  it('takes away expenses and money sent, and refuses more than held', async () => {
    const expense = await request(http())
      .post('/agent/cash/expenses')
      .set('Cookie', agentA.cookie)
      .send({ amountKes: 300, reason: 'Boda fare to Kitengela' })
      .expect(201);
    expect(expense.body).toMatchObject({
      amountKes: 300,
      reason: 'Boda fare to Kitengela',
      spentOn: nairobiToday(),
    });

    const tooMuch = await request(http())
      .post('/agent/cash/handovers')
      .set('Cookie', agentA.cookie)
      .send({ amountKes: 4_701 })
      .expect(400);
    expect(tooMuch.body).toMatchObject({
      code: 'MORE_THAN_HELD',
      heldKes: 4_700,
    });

    await request(http())
      .post('/agent/cash/handovers')
      .set('Cookie', agentA.cookie)
      .send({ amountKes: 4_500, mpesaCode: 'qhx1a2b3c4' })
      .expect(201);

    const cash = await mine(agentA);
    expect(cash).toMatchObject({
      collectedKes: 5_000,
      expensesKes: 300,
      sentKes: 4_500,
      waitingConfirmKes: 4_500,
      heldKes: 200,
    });
    expect(cash.handovers[0]).toMatchObject({
      amountKes: 4_500,
      confirmedAt: null,
    });
  });

  it('checks what an agent types', async () => {
    const post = (path: string, body: object) =>
      request(http()).post(path).set('Cookie', agentA.cookie).send(body);
    await post('/agent/cash/expenses', { amountKes: 0, reason: 'Fuel' }).expect(
      400,
    );
    await post('/agent/cash/expenses', {
      amountKes: 10.5,
      reason: 'Fuel',
    }).expect(400);
    await post('/agent/cash/expenses', { amountKes: 10, reason: ' ' }).expect(
      400,
    );
    const tooOld = new Date(Date.now() - 3 * DAY_MS).toISOString().slice(0, 10);
    await post('/agent/cash/expenses', {
      amountKes: 10,
      reason: 'Fuel',
      spentOn: tooOld,
    }).expect(400);
    await post('/agent/cash/handovers', {
      amountKes: 10,
      mpesaCode: 'not a code!',
    }).expect(400);
  });

  it('lets the manager confirm a hand-over once', async () => {
    const list = await request(http())
      .get('/manager/cash')
      .set('Cookie', managerCookie)
      .expect(200);
    const waiting = (
      list.body.waitingConfirm as {
        id: string;
        agentUserId: string;
        mpesaCode: string;
      }[]
    ).find((row) => row.agentUserId === agentA.userId);
    expect(waiting).toMatchObject({ mpesaCode: 'QHX1A2B3C4' });

    const confirmed = await request(http())
      .post(`/manager/cash/handovers/${waiting!.id}/confirm`)
      .set('Cookie', managerCookie)
      .expect(200);
    expect(confirmed.body.confirmedAt).toEqual(expect.any(String));
    await request(http())
      .post(`/manager/cash/handovers/${waiting!.id}/confirm`)
      .set('Cookie', managerCookie)
      .expect(409);
    await request(http())
      .post(
        '/manager/cash/handovers/00000000-0000-0000-0000-000000000000/confirm',
      )
      .set('Cookie', managerCookie)
      .expect(404);

    expect((await mine(agentA)).waitingConfirmKes).toBe(0);
  });

  it('flags money still held from earlier days to the manager', async () => {
    // Agent B collected yesterday and sent nothing.
    await pay(agentB, 'CASH', 7_000, new Date(Date.now() - 2 * DAY_MS));
    await pay(agentB, 'CASH', 1_000);

    const list = await request(http())
      .get('/manager/cash')
      .set('Cookie', managerCookie)
      .expect(200);
    const rows = list.body.agents as {
      agentUserId: string;
      heldKes: number;
      heldFromEarlierDaysKes: number;
    }[];
    expect(rows.find((row) => row.agentUserId === agentB.userId)).toMatchObject(
      {
        heldKes: 8_000,
        heldFromEarlierDaysKes: 7_000,
      },
    );
    expect(rows.find((row) => row.agentUserId === agentA.userId)).toMatchObject(
      {
        heldKes: 200,
        heldFromEarlierDaysKes: 0,
      },
    );

    // Sending it this morning clears the flag.
    await request(http())
      .post('/agent/cash/handovers')
      .set('Cookie', agentB.cookie)
      .send({ amountKes: 7_000 })
      .expect(201);
    expect(await mine(agentB)).toMatchObject({
      heldKes: 1_000,
      heldFromEarlierDaysKes: 0,
    });
  });

  it("shows the manager the agents' recent expenses without customer details", async () => {
    const list = await request(http())
      .get('/manager/cash')
      .set('Cookie', managerCookie)
      .expect(200);
    const expense = (list.body.expenses as Record<string, unknown>[]).find(
      (row) => row['agentUserId'] === agentA.userId,
    );
    expect(Object.keys(expense!).sort()).toEqual(
      [
        'agentName',
        'agentUserId',
        'amountKes',
        'createdAt',
        'id',
        'reason',
        'spentOn',
      ].sort(),
    );
  });
});
