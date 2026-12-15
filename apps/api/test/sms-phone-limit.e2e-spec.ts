import { Test, TestingModule } from '@nestjs/testing';
import { OutboxService } from '../src/outbox/outbox.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { SmsOutboxHandler } from '../src/sms/sms-outbox.handler.js';
import { SmsModule } from '../src/sms/sms.module.js';
import { SmsService } from '../src/sms/sms.service.js';
import type { SmsKind } from '../src/sms/sms-messages.js';
import { assertLocalDatabase } from './support/local-database.js';

// D65: at most 6 customer SMS to one phone number in 24 hours. All data is
// fake and SMS_PROVIDER=log sends nothing. The outbox runs by hand with a
// chosen clock, so the 24-hour window can be tested without waiting.
describe('SMS limit per phone number (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let outbox: OutboxService;
  let sms: SmsService;
  let countyId: string;
  let agentUserId: string;
  let agentId: string;
  const orderIds: string[] = [];
  const base = 20000 + Math.floor(Math.random() * 40000);
  // A different fake number per run, so leftovers from a failed run never count.
  const phone = `+2547009${String(base).padStart(5, '0')}`;
  const previousProvider = process.env['SMS_PROVIDER'];

  beforeAll(async () => {
    assertLocalDatabase();
    process.env['SMS_PROVIDER'] = 'log';
    moduleRef = await Test.createTestingModule({
      imports: [SmsModule],
    }).compile();
    prisma = moduleRef.get(PrismaService);
    outbox = moduleRef.get(OutboxService);
    sms = moduleRef.get(SmsService);
    outbox.register(moduleRef.get(SmsOutboxHandler));

    const county = await prisma.county.create({
      data: { name: `Limit County ${base}`, code: 970000 + base },
    });
    countyId = county.id;
  });

  afterAll(async () => {
    await prisma.outboxItem.deleteMany({
      where: { orderId: { in: orderIds } },
    });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    if (agentId) await prisma.agent.deleteMany({ where: { id: agentId } });
    if (agentUserId) {
      await prisma.user.deleteMany({ where: { id: agentUserId } });
    }
    await prisma.county.delete({ where: { id: countyId } });
    await prisma.$disconnect();
    if (previousProvider === undefined) delete process.env['SMS_PROVIDER'];
    else process.env['SMS_PROVIDER'] = previousProvider;
  });

  async function newOrder(): Promise<string> {
    const n = orderIds.length;
    const order = await prisma.order.create({
      data: {
        orderNo: `TEST-L-${base}-${n}`,
        customerName: 'Limit Test Customer',
        customerPhone: phone,
        countyId,
        location: 'Limit test location',
        totalKes: 3999,
      },
    });
    orderIds.push(order.id);
    return order.id;
  }

  // Queues one SMS and runs the outbox at `at`; returns the item afterwards.
  async function sendAt(orderId: string, kind: SmsKind, at: Date) {
    await prisma.$transaction((tx) => sms.enqueue(tx, orderId, kind));
    const item = await prisma.outboxItem.findFirstOrThrow({
      where: { orderId, status: 'PENDING' },
    });
    await outbox.processDue(at);
    return prisma.outboxItem.findUniqueOrThrow({ where: { id: item.id } });
  }

  const t0 = new Date(Date.now() + 60_000);
  const minutes = (m: number) => new Date(t0.getTime() + m * 60_000);

  it('sends 6 customer SMS to one number, then skips the 7th', async () => {
    // Six "order received" texts across six orders, a minute apart.
    for (let i = 0; i < 6; i += 1) {
      const done = await sendAt(await newOrder(), 'ORDER_RECEIVED', minutes(i));
      expect(done).toMatchObject({ status: 'DONE', lastError: null });
      expect(done.doneAt).toEqual(minutes(i));
    }

    const skipped = await sendAt(
      await newOrder(),
      'ORDER_RECEIVED',
      minutes(10),
    );
    expect(skipped.status).toBe('FAILED');
    expect(skipped.doneAt).toBeNull();
    expect(skipped.lastError).toBe(
      'Skipped: Daily limit reached: 6 customer texts to this phone number in 24 hours',
    );
    expect(skipped.lastError).not.toContain(phone);
  });

  it('does not limit the agent SMS for the same number', async () => {
    // An agent whose own phone is the limited customer number: the agent's
    // assignment text still goes out.
    const user = await prisma.user.create({
      data: {
        phone,
        name: 'Limit Test Agent',
        passwordHash: 'not-a-real-hash',
        role: 'AGENT',
      },
    });
    agentUserId = user.id;
    const agent = await prisma.agent.create({
      data: { userId: user.id, displayName: 'Limit Test Agent' },
    });
    agentId = agent.id;
    const orderId = await newOrder();
    await prisma.order.update({
      where: { id: orderId },
      data: { status: 'ASSIGNED', assignedAgentId: agent.id },
    });

    await prisma.$transaction((tx) =>
      sms.enqueue(tx, orderId, 'AGENT_ASSIGNED', agent.id),
    );
    await outbox.processDue(minutes(11));
    const item = await prisma.outboxItem.findFirstOrThrow({
      where: { orderId },
    });
    expect(item).toMatchObject({ status: 'DONE', lastError: null });
  });

  it('lets a skipped text go out on "Try again" once 24 hours have passed', async () => {
    const skipped = await prisma.outboxItem.findFirstOrThrow({
      where: { orderId: orderIds[6], status: 'FAILED' },
    });

    // Still inside the window: trying again skips it again.
    const soon = minutes(60);
    expect(await outbox.retry(skipped.id, soon)).toBe(true);
    await outbox.processDue(soon);
    expect(
      await prisma.outboxItem.findUniqueOrThrow({ where: { id: skipped.id } }),
    ).toMatchObject({ status: 'FAILED' });

    // 24 hours after the first text, only five are inside the window.
    const nextDay = minutes(24 * 60);
    expect(await outbox.retry(skipped.id, nextDay)).toBe(true);
    await outbox.processDue(nextDay);
    expect(
      await prisma.outboxItem.findUniqueOrThrow({ where: { id: skipped.id } }),
    ).toMatchObject({ status: 'DONE', lastError: null });
  });
});
