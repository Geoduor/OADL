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

type Item = {
  id: string;
  type: string;
  status: string;
  attempts: number;
  lastError: string | null;
  order: { id: string; orderNo: string } | null;
};

// All data is fake. No outbox handler is registered, so the worker leaves
// these rows alone and a retried item stays PENDING.
describe('Manager outbox list (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let hasher: PasswordHasher;
  const base = 20000 + Math.floor(Math.random() * 40000);
  const phones: string[] = [];
  const orderIds: string[] = [];
  let countyId: string;
  let managerCookie: string;
  let managerId: string;
  let agent: { userId: string; cookie: string };
  let failedId: string;
  let pendingId: string;
  let doneId: string;
  let counter = 0;

  const newPhone = () => {
    const value = `+2547006${String(base + phones.length).padStart(5, '0')}`;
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
      .send({ phone: user.phone, password: PASSWORD, turnstileToken: 'test-token' })
      .expect(200);
    return { user, cookie: cookieFrom(res) };
  }

  async function makeItem(
    status: 'FAILED' | 'PENDING' | 'DONE',
    type: 'SHEET_UPSERT_ORDER' | 'SMS_DISPATCH' = 'SHEET_UPSERT_ORDER',
  ) {
    counter += 1;
    const order = await prisma.order.create({
      data: {
        orderNo: `TEST-M-${base}-${counter}`,
        customerName: 'Outbox Secret Customer',
        customerPhone: '+254700000333',
        countyId,
        location: 'Outbox secret location',
        totalKes: 3999,
      },
    });
    orderIds.push(order.id);
    const item = await prisma.outboxItem.create({
      data: {
        type,
        orderId: order.id,
        status,
        attempts: status === 'FAILED' ? 8 : 0,
        lastError: status === 'FAILED' ? 'Sheet said no (test)' : null,
      },
    });
    return item.id;
  }

  const list = (query: Record<string, string> = {}) =>
    request(app.getHttpServer())
      .get('/manager/outbox')
      .query({ limit: '100', ...query })
      .set('Cookie', managerCookie);

  const retry = (id: string, cookie = managerCookie) =>
    request(app.getHttpServer())
      .post(`/manager/outbox/${id}/retry`)
      .set('Cookie', cookie);

  const mine = (items: Item[]) =>
    items.filter((i) => [failedId, pendingId, doneId].includes(i.id));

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
        data: { name: `Outbox List County ${base}`, code: 940000 + base },
      })
    ).id;
    const manager = await makeUser('MANAGER');
    managerId = manager.user.id;
    managerCookie = manager.cookie;
    const a = await makeUser('AGENT');
    agent = { userId: a.user.id, cookie: a.cookie };

    failedId = await makeItem('FAILED', 'SMS_DISPATCH');
    pendingId = await makeItem('PENDING');
    doneId = await makeItem('DONE');
  });

  afterAll(async () => {
    const userIds = [managerId, agent.userId];
    await prisma.outboxItem.deleteMany({
      where: { orderId: { in: orderIds } },
    });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.county.delete({ where: { id: countyId } });
    await app.close();
  });

  it('is closed to anonymous visitors and agents', async () => {
    const http = app.getHttpServer();
    await request(http).get('/manager/outbox').expect(401);
    await request(http)
      .get('/manager/outbox')
      .set('Cookie', agent.cookie)
      .expect(403);
    await request(http).post(`/manager/outbox/${failedId}/retry`).expect(401);
    await retry(failedId, agent.cookie).expect(403);
    expect(
      (await prisma.outboxItem.findUniqueOrThrow({ where: { id: failedId } }))
        .status,
    ).toBe('FAILED');
  });

  it('lists failed items by default, with the order number and no customer data', async () => {
    const res = await list().expect(200);
    const body = res.body as { total: number; items: Item[] };
    const rows = mine(body.items);
    expect(rows.map((r) => r.id)).toEqual([failedId]);
    expect(rows[0]).toMatchObject({
      type: 'SMS_DISPATCH',
      status: 'FAILED',
      attempts: 8,
      lastError: 'Sheet said no (test)',
    });
    expect(rows[0]!.order?.orderNo).toMatch(/^TEST-M-/);
    expect(body.total).toBeGreaterThanOrEqual(1);

    const text = JSON.stringify(res.body);
    expect(text).not.toContain('Outbox Secret Customer');
    expect(text).not.toContain('+254700000333');
    expect(text).not.toContain('Outbox secret location');
    expect(text).not.toContain('payload');
  });

  it('can list pending items instead, and never lists done ones', async () => {
    const pending = (await list({ status: 'PENDING' }).expect(200)).body as {
      items: Item[];
    };
    expect(mine(pending.items).map((r) => r.id)).toEqual([pendingId]);

    const done = await list({ status: 'DONE' }).expect(400);
    expect(JSON.stringify(done.body)).not.toContain(doneId);
  });

  it('rejects a bad limit', async () => {
    await list({ limit: '0' }).expect(400);
    await list({ limit: '101' }).expect(400);
    await list({ limit: 'many' }).expect(400);
  });

  it('puts a failed item back in the queue with a fresh start', async () => {
    await retry(failedId).expect(200, { retried: true });
    const row = await prisma.outboxItem.findUniqueOrThrow({
      where: { id: failedId },
    });
    expect(row).toMatchObject({
      status: 'PENDING',
      attempts: 0,
      lastError: null,
      lockedUntil: null,
    });
  });

  it('refuses to retry an item that is not failed', async () => {
    await retry(pendingId).expect(409);
    await retry(doneId).expect(409);
  });

  it('answers 404 for an item that does not exist', async () => {
    await retry('00000000-0000-4000-8000-000000000000').expect(404);
  });
});
