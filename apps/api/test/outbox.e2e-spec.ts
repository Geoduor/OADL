import { Test, TestingModule } from '@nestjs/testing';
import { OutboxModule } from '../src/outbox/outbox.module.js';
import { PermanentOutboxError } from '../src/outbox/outbox-handler.js';
import {
  OUTBOX_MAX_ATTEMPTS,
  OutboxService,
} from '../src/outbox/outbox.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { assertLocalDatabase } from './support/local-database.js';

const SECOND = 1000;
const HOUR = 60 * 60 * SECOND;

// All data is fake. The module is only compiled, never started, so the
// worker's own timer does not run: every run below is called by hand with a
// chosen clock. Rows are unique to this file and deleted afterwards.
describe('Outbox (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let outbox: OutboxService;
  const handle = vi.fn();
  const base = 20000 + Math.floor(Math.random() * 40000);
  let countyId: string;
  const orderIds: string[] = [];
  let n = 0;
  // The "clock" the tests pass in. New rows are due from the database's now(),
  // so it must be a little after the real time, never a fixed date.
  let t0 = new Date();

  async function makeOrder(): Promise<string> {
    n += 1;
    const order = await prisma.order.create({
      data: {
        orderNo: `TEST-O-${base}-${n}`,
        customerName: 'Outbox Customer Name',
        customerPhone: '+254700000222',
        countyId,
        location: 'Outbox secret location',
        totalKes: 3999,
      },
    });
    orderIds.push(order.id);
    return order.id;
  }

  async function enqueue(
    type: 'SHEET_UPSERT_ORDER' | 'SMS_DISPATCH' = 'SHEET_UPSERT_ORDER',
  ) {
    const orderId = await makeOrder();
    await prisma.$transaction((tx) => outbox.enqueue(tx, { type, orderId }));
    return prisma.outboxItem.findFirstOrThrow({ where: { orderId } });
  }

  const reload = (id: string) =>
    prisma.outboxItem.findUniqueOrThrow({ where: { id } });

  beforeAll(async () => {
    assertLocalDatabase();
    moduleRef = await Test.createTestingModule({
      imports: [OutboxModule],
    }).compile();
    prisma = moduleRef.get(PrismaService);
    outbox = moduleRef.get(OutboxService);
    outbox.register({ type: 'SHEET_UPSERT_ORDER', handle });
    const county = await prisma.county.create({
      data: { name: `Outbox County ${base}`, code: 970000 + base },
    });
    countyId = county.id;
  });

  beforeEach(() => {
    t0 = new Date(Date.now() + 60 * SECOND);
    handle.mockReset();
    handle.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    await prisma.outboxItem.deleteMany({
      where: { orderId: { in: orderIds } },
    });
  });

  afterAll(async () => {
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.county.delete({ where: { id: countyId } });
    await prisma.$disconnect();
  });

  it('runs a due item once and marks it done', async () => {
    const item = await enqueue();

    expect(await outbox.processDue(t0)).toBe(1);

    expect(handle).toHaveBeenCalledTimes(1);
    expect(handle).toHaveBeenCalledWith(
      expect.objectContaining({
        id: item.id,
        type: 'SHEET_UPSERT_ORDER',
        orderId: item.orderId,
        attempt: 1,
      }),
    );
    const done = await reload(item.id);
    expect(done).toMatchObject({
      status: 'DONE',
      attempts: 1,
      lockedUntil: null,
      lastError: null,
    });
    // A done item is never run again.
    expect(await outbox.processDue(new Date(t0.getTime() + HOUR))).toBe(0);
  });

  it('retries a failed item later, not before, and then succeeds', async () => {
    const item = await enqueue();
    handle.mockRejectedValueOnce(new Error('Sheet is down'));

    expect(await outbox.processDue(t0)).toBe(1);
    const failed = await reload(item.id);
    expect(failed).toMatchObject({
      status: 'PENDING',
      attempts: 1,
      lockedUntil: null,
      lastError: 'Error: Sheet is down',
    });
    expect(failed.nextAttemptAt.getTime()).toBe(t0.getTime() + 30 * SECOND);

    // Too early: left alone.
    expect(await outbox.processDue(new Date(t0.getTime() + 10 * SECOND))).toBe(
      0,
    );
    expect(handle).toHaveBeenCalledTimes(1);

    // Due: runs again, with attempt 2, and succeeds.
    expect(await outbox.processDue(new Date(t0.getTime() + 31 * SECOND))).toBe(
      1,
    );
    expect(handle).toHaveBeenLastCalledWith(
      expect.objectContaining({ attempt: 2 }),
    );
    expect(await reload(item.id)).toMatchObject({
      status: 'DONE',
      attempts: 2,
      lastError: null,
    });
  });

  it('gives up after the maximum number of attempts', async () => {
    const item = await enqueue();
    handle.mockRejectedValue(new Error('Still down'));

    for (let i = 1; i <= OUTBOX_MAX_ATTEMPTS; i += 1) {
      // Two hours apart, so every try is due.
      expect(
        await outbox.processDue(new Date(t0.getTime() + i * 2 * HOUR)),
      ).toBe(1);
    }

    expect(await reload(item.id)).toMatchObject({
      status: 'FAILED',
      attempts: OUTBOX_MAX_ATTEMPTS,
      lockedUntil: null,
      lastError: 'Error: Still down',
    });
    expect(handle).toHaveBeenCalledTimes(OUTBOX_MAX_ATTEMPTS);
    expect(await outbox.processDue(new Date(t0.getTime() + 99 * HOUR))).toBe(0);
  });

  it('fails at once on a permanent error', async () => {
    const item = await enqueue();
    handle.mockRejectedValue(new PermanentOutboxError('Order is gone'));

    expect(await outbox.processDue(t0)).toBe(1);

    expect(await reload(item.id)).toMatchObject({
      status: 'FAILED',
      attempts: 1,
      lastError: 'PermanentOutboxError: Order is gone',
    });
  });

  it('keeps the stored error short and on one line', async () => {
    const item = await enqueue();
    handle.mockRejectedValue(
      new Error(`line one\nline two ${'x'.repeat(500)}`),
    );

    await outbox.processDue(t0);

    const { lastError } = await reload(item.id);
    expect(lastError).not.toContain('\n');
    expect(lastError!.length).toBeLessThanOrEqual(300);
  });

  it('leaves types without a handler alone', async () => {
    const item = await enqueue('SMS_DISPATCH');

    expect(await outbox.processDue(t0)).toBe(0);

    expect(handle).not.toHaveBeenCalled();
    expect(await reload(item.id)).toMatchObject({
      status: 'PENDING',
      attempts: 0,
    });
  });

  it('skips an item another worker holds until its lease ends', async () => {
    const item = await enqueue();
    await prisma.outboxItem.update({
      where: { id: item.id },
      data: { lockedUntil: new Date(t0.getTime() + 60 * SECOND) },
    });

    expect(await outbox.processDue(t0)).toBe(0);
    expect(handle).not.toHaveBeenCalled();

    // The other worker died: after the lease the item is picked up again.
    expect(await outbox.processDue(new Date(t0.getTime() + 61 * SECOND))).toBe(
      1,
    );
    expect(handle).toHaveBeenCalledTimes(1);
  });

  it('runs an item only once when two workers start together', async () => {
    const item = await enqueue();
    handle.mockImplementation(
      () => new Promise<void>((resolve) => setTimeout(resolve, 50)),
    );

    const [a, b] = await Promise.all([
      outbox.processDue(t0),
      outbox.processDue(t0),
    ]);

    expect(a + b).toBe(1);
    expect(handle).toHaveBeenCalledTimes(1);
    expect((await reload(item.id)).status).toBe('DONE');
  });

  it('writes nothing when the order change is rolled back', async () => {
    const orderId = await makeOrder();

    await expect(
      prisma.$transaction(async (tx) => {
        await outbox.enqueue(tx, { type: 'SHEET_UPSERT_ORDER', orderId });
        throw new Error('rolled back');
      }),
    ).rejects.toThrow('rolled back');

    expect(await prisma.outboxItem.count({ where: { orderId } })).toBe(0);
  });

  it('puts a failed item back for another go on retry', async () => {
    const item = await enqueue();
    await prisma.outboxItem.update({
      where: { id: item.id },
      data: { status: 'FAILED', attempts: OUTBOX_MAX_ATTEMPTS, lastError: 'x' },
    });

    expect(await outbox.retry(item.id, t0)).toBe(true);
    expect(await reload(item.id)).toMatchObject({
      status: 'PENDING',
      attempts: 0,
      lastError: null,
      lockedUntil: null,
    });

    expect(await outbox.processDue(t0)).toBe(1);
    expect((await reload(item.id)).status).toBe('DONE');
  });

  it('does not retry an item that has not failed', async () => {
    const item = await enqueue();
    expect(await outbox.retry(item.id)).toBe(false);
    expect(await outbox.retry('00000000-0000-0000-0000-000000000000')).toBe(
      false,
    );
  });
});
