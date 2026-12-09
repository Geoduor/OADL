import { Test, TestingModule } from '@nestjs/testing';
import { OutboxService } from '../src/outbox/outbox.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { SmsOutboxHandler } from '../src/sms/sms-outbox.handler.js';
import { SmsModule } from '../src/sms/sms.module.js';
import { SmsService } from '../src/sms/sms.service.js';
import { assertLocalDatabase } from './support/local-database.js';

// All data is fake. SMS_PROVIDER=log means nothing is ever sent: the log
// provider only records that a message was handled. The module is compiled
// but not started, so the outbox timer does not run; the run is called by
// hand.
describe('SMS queue (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let outbox: OutboxService;
  let sms: SmsService;
  let countyId: string;
  let orderId: string;
  const base = 20000 + Math.floor(Math.random() * 40000);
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
      data: { name: `Sms County ${base}`, code: 960000 + base },
    });
    countyId = county.id;
    const order = await prisma.order.create({
      data: {
        orderNo: `TEST-S-${base}`,
        customerName: 'Sms Secret Customer',
        customerPhone: '+254700000333',
        countyId,
        location: 'Sms secret location',
        totalKes: 3999,
      },
    });
    orderId = order.id;
  });

  afterAll(async () => {
    await prisma.outboxItem.deleteMany({ where: { orderId } });
    await prisma.order.deleteMany({ where: { id: orderId } });
    await prisma.county.delete({ where: { id: countyId } });
    await prisma.$disconnect();
    if (previousProvider === undefined) delete process.env['SMS_PROVIDER'];
    else process.env['SMS_PROVIDER'] = previousProvider;
  });

  it('queues an SMS with no personal data, then sends it once', async () => {
    await prisma.$transaction((tx) =>
      sms.enqueue(tx, orderId, 'ORDER_RECEIVED'),
    );

    const queued = await prisma.outboxItem.findFirstOrThrow({
      where: { orderId },
    });
    expect(queued).toMatchObject({
      type: 'SMS_DISPATCH',
      status: 'PENDING',
      payload: { kind: 'ORDER_RECEIVED' },
    });
    const stored = JSON.stringify(queued);
    expect(stored).not.toContain('Sms Secret Customer');
    expect(stored).not.toContain('+254700000333');
    expect(stored).not.toContain('Sms secret location');

    const later = new Date(Date.now() + 60_000);
    expect(await outbox.processDue(later)).toBe(1);
    const done = await prisma.outboxItem.findUniqueOrThrow({
      where: { id: queued.id },
    });
    expect(done).toMatchObject({ status: 'DONE', lastError: null });
    expect(await outbox.processDue(later)).toBe(0);
  });
});
