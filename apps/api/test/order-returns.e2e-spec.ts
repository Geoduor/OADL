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
const HOUR_MS = 3_600_000;

describe('Returns after delivery (e2e, D67)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let hasher: PasswordHasher;
  const base = 20000 + Math.floor(Math.random() * 40000);
  const phones: string[] = [];
  const orderIds: string[] = [];
  let countyId: string;
  let managerCookie: string;
  let managerId: string;
  let agent: { userId: string; agentId: string; cookie: string };
  let counter = 0;

  const newPhone = () => {
    const value = `+2547007${String(base + phones.length).padStart(5, '0')}`;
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

  async function order(
    status: 'DELIVERED' | 'DISPATCHED',
    paidKes: number | null,
    deliveredHoursAgo = 2,
  ) {
    counter += 1;
    const created = await prisma.order.create({
      data: {
        orderNo: `TEST-R-${base}-${counter}`,
        customerName: 'Test Customer',
        customerPhone: '+254700000000',
        countyId,
        location: 'Test location',
        totalKes: 5_500,
        status,
        assignedAgentId: agent.agentId,
        ...(status === 'DELIVERED'
          ? { deliveredAt: new Date(Date.now() - deliveredHoursAgo * HOUR_MS) }
          : {}),
      },
    });
    orderIds.push(created.id);
    if (paidKes !== null) {
      await prisma.payment.create({
        data: {
          orderId: created.id,
          agentId: agent.agentId,
          method: 'MPESA',
          amountKes: paidKes,
          recordedByUserId: agent.userId,
        },
      });
    }
    return created.id;
  }

  const post = (id: string, body: object, cookie = managerCookie) =>
    request(app.getHttpServer())
      .post(`/manager/orders/${id}/returns`)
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
    countyId = (
      await prisma.county.create({
        data: { name: `Returns Test County ${base}`, code: 980000 + base },
      })
    ).id;
    const manager = await makeUser('MANAGER');
    managerId = manager.user.id;
    managerCookie = manager.cookie;
    const agentUser = await makeUser('AGENT');
    const created = await prisma.agent.create({
      data: {
        userId: agentUser.user.id,
        displayName: 'Returns Agent',
        counties: { create: [{ countyId }] },
      },
    });
    agent = {
      userId: agentUser.user.id,
      agentId: created.id,
      cookie: agentUser.cookie,
    };
  });

  afterAll(async () => {
    const userIds = [managerId, agent.userId];
    await prisma.orderReturn.deleteMany({
      where: { orderId: { in: orderIds } },
    });
    await prisma.payment.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.agentCounty.deleteMany({ where: { agentId: agent.agentId } });
    await prisma.agent.delete({ where: { id: agent.agentId } });
    await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.county.delete({ where: { id: countyId } });
    await app.close();
  });

  it("is the manager's only", async () => {
    const id = await order('DELIVERED', 5_500);
    await post(
      id,
      { reason: 'DAMAGED', outcome: 'REPLACEMENT', note: 'Cracked bottle' },
      agent.cookie,
    ).expect(403);
  });

  it('records a replacement and keeps the order delivered', async () => {
    const id = await order('DELIVERED', 5_500);
    const res = await post(id, {
      reason: 'DAMAGED',
      outcome: 'REPLACEMENT',
      note: 'Cracked bottle, photo on WhatsApp',
    }).expect(201);
    expect(res.body.status).toBe('DELIVERED');
    expect(res.body.returns).toHaveLength(1);
    expect(res.body.returns[0]).toMatchObject({
      reason: 'DAMAGED',
      outcome: 'REPLACEMENT',
      refundKes: null,
      note: 'Cracked bottle, photo on WhatsApp',
      recordedBy: { name: 'Test User' },
    });
  });

  it('records refunds up to what was paid', async () => {
    const id = await order('DELIVERED', 5_500);
    await post(id, {
      reason: 'EXPIRED',
      outcome: 'REFUND',
      refundKes: 3_000,
      mpesaCode: 'qhx1a2b3c4',
      note: 'One bottle expired',
    }).expect(201);
    const tooBig = await post(id, {
      reason: 'EXPIRED',
      outcome: 'REFUND',
      refundKes: 2_501,
      note: 'Second bottle',
    }).expect(400);
    expect(tooBig.body).toMatchObject({
      code: 'REFUND_TOO_BIG',
      maxKes: 2_500,
    });
    const detail = await post(id, {
      reason: 'EXPIRED',
      outcome: 'REFUND',
      refundKes: 2_500,
      note: 'Second bottle',
    }).expect(201);
    expect(
      detail.body.returns.map((r: { refundKes: number }) => r.refundKes),
    ).toEqual([3_000, 2_500]);
    expect(detail.body.returns[0].mpesaCode).toBe('QHX1A2B3C4');
  });

  it('refuses a report after 48 hours, and an order not delivered', async () => {
    const late = await order('DELIVERED', 5_500, 50);
    const res = await post(late, {
      reason: 'WRONG_PRODUCT',
      outcome: 'REPLACEMENT',
      note: 'Wrong item',
    }).expect(400);
    expect(res.body.code).toBe('RETURN_WINDOW_PASSED');
    // Reported on WhatsApp in time, recorded later: allowed.
    await post(late, {
      reason: 'WRONG_PRODUCT',
      outcome: 'REPLACEMENT',
      note: 'Wrong item',
      reportedAt: new Date(Date.now() - 10 * HOUR_MS).toISOString(),
    }).expect(201);

    const open = await order('DISPATCHED', null);
    await post(open, {
      reason: 'DAMAGED',
      outcome: 'REPLACEMENT',
      note: 'Too early',
    }).expect(409);
  });

  it('checks the details', async () => {
    const id = await order('DELIVERED', 5_500);
    await post(id, {
      reason: 'OPENED',
      outcome: 'REPLACEMENT',
      note: 'x y',
    }).expect(400);
    await post(id, {
      reason: 'DAMAGED',
      outcome: 'REFUND',
      note: 'No amount',
    }).expect(400);
    await post(id, {
      reason: 'DAMAGED',
      outcome: 'REPLACEMENT',
      refundKes: 100,
      note: 'Both',
    }).expect(400);
    await post(id, {
      reason: 'DAMAGED',
      outcome: 'REPLACEMENT',
      note: ' ',
    }).expect(400);
    await post(id, {
      reason: 'DAMAGED',
      outcome: 'REPLACEMENT',
      note: 'Future',
      reportedAt: new Date(Date.now() + HOUR_MS).toISOString(),
    }).expect(400);
  });
});
