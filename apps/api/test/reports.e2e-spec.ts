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

type Row = {
  key: string;
  orders: number;
  delivered: number;
  cancelled: number;
  open: number;
  deliveredRate: number | null;
  collectedKes: number;
};

// Ad report (manager only). All data is fake and deleted in afterAll. The
// campaign name is unique to this run, so orders from parallel test files
// never land in the rows checked here.
describe('Ad report (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let hasher: PasswordHasher;
  const base = 20000 + Math.floor(Math.random() * 40000);
  const campaign = `test-campaign-${base}`;
  const phones: string[] = [];
  const orderIds: string[] = [];
  let countyId: string;
  let managerCookie: string;
  let agentCookie: string;
  let agentId: string;
  let agentUserId: string;
  let counter = 0;

  async function makeUser(role: 'AGENT' | 'MANAGER') {
    const phone = `+2547117${String(base + phones.length).padStart(5, '0')}`;
    phones.push(phone);
    const user = await prisma.user.create({
      data: {
        name: `Report ${role}`,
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

  async function makeOrder(status: string, paidKes?: number) {
    counter += 1;
    const order = await prisma.order.create({
      data: {
        orderNo: `TEST-R-${base}-${counter}`,
        customerName: 'Report Customer',
        customerPhone: '+254700000000',
        countyId,
        location: 'Test location',
        totalKes: 3999,
        status: status as 'PLACED',
        utmSource: 'facebook',
        utmCampaign: campaign,
      },
    });
    orderIds.push(order.id);
    if (paidKes !== undefined) {
      await prisma.payment.create({
        data: {
          orderId: order.id,
          agentId,
          method: 'CASH',
          amountKes: paidKes,
          recordedByUserId: agentUserId,
        },
      });
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const report = (query: Record<string, string>, cookie = managerCookie) =>
    request(app.getHttpServer())
      .get('/manager/reports/campaigns')
      .query(query)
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
        data: { name: `Report County ${base}`, code: 970000 + base },
      })
    ).id;
    managerCookie = (await makeUser('MANAGER')).cookie;
    const agent = await makeUser('AGENT');
    agentCookie = agent.cookie;
    agentUserId = agent.userId;
    agentId = (
      await prisma.agent.create({
        data: { userId: agent.userId, displayName: 'Report Agent' },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.payment.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.agent.deleteMany({ where: { id: agentId } });
    await prisma.user.deleteMany({ where: { phone: { in: phones } } });
    await prisma.county.delete({ where: { id: countyId } });
    await app.close();
  });

  it('counts orders, outcomes and cash per ad', async () => {
    await makeOrder('DELIVERED', 3999);
    await makeOrder('DELIVERED', 3500);
    await makeOrder('CANCELLED');
    await makeOrder('ASSIGNED');

    // A day either side, so the Nairobi date of "now" is always inside.
    const from = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const to = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const res = await report({ from, to }).expect(200);
    const row = (res.body as { rows: Row[] }).rows.find(
      (r) => r.key === `facebook / ${campaign}`,
    );
    expect(row).toEqual({
      key: `facebook / ${campaign}`,
      utmSource: 'facebook',
      utmCampaign: campaign,
      manager: false,
      orders: 4,
      delivered: 2,
      cancelled: 1,
      open: 1,
      deliveredRate: 67,
      collectedKes: 7499,
    });
    // Counts and money only: no customer details anywhere in the answer.
    expect(JSON.stringify(res.body)).not.toContain('Report Customer');
    expect(JSON.stringify(res.body)).not.toContain('+254700000000');
  });

  it('leaves out orders placed outside the dates', async () => {
    const res = await report({ from: '2020-01-01', to: '2020-01-02' }).expect(
      200,
    );
    expect(
      (res.body as { rows: Row[] }).rows.some((r) => r.key.includes(campaign)),
    ).toBe(false);
  });

  it('checks the dates', async () => {
    await report({ from: today }).expect(400);
    await report({ from: '2026-12-10', to: '2026-12-01' }).expect(400);
    await report({ from: '2024-01-01', to: '2026-01-01' }).expect(400);
  });

  it('is for the manager only', async () => {
    await report({ from: today, to: today }, agentCookie).expect(403);
    await request(app.getHttpServer())
      .get('/manager/reports/campaigns')
      .query({ from: today, to: today })
      .expect(401);
  });
});
