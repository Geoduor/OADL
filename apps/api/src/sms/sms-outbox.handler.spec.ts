import {
  PermanentOutboxError,
  type OutboxJob,
} from '../outbox/outbox-handler.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import {
  SmsLimitReachedError,
  SmsOutboxHandler,
} from './sms-outbox.handler.js';
import type { SmsSender } from './sms-sender.js';

// The generated Prisma client is not needed here (and may not be generated).
vi.mock('../prisma/prisma.service.js', () => ({ PrismaService: class {} }));

const baseOrder = {
  orderNo: 'OADL-TEST-2',
  status: 'ASSIGNED',
  customerName: 'Test Customer',
  customerPhone: '+254700000011',
  location: 'Test estate',
  totalKes: 3999,
  deliveredAt: null as Date | null,
  assignedAgentId: 'agent-1',
  county: { name: 'Testcounty' },
  items: [{ quantity: 1, product: { name: 'Testproduct' } }],
  assignedAgent: {
    displayName: 'Test Agent',
    user: { phone: '+254700000012' },
  },
  payments: [] as { method: 'CASH' | 'MPESA'; amountKes: number }[],
};

const NOW = new Date('2026-12-16T09:00:00Z');

// `sentToday` is how many customer SMS the database says this phone number
// already got in the last 24 hours.
function setup(order: unknown, sentToday = 0) {
  const findUnique = vi.fn(async () => order);
  const count = vi.fn(async () => sentToday);
  const send = vi.fn(async () => undefined);
  const handler = new SmsOutboxHandler(
    {
      order: { findUnique },
      outboxItem: { count },
    } as unknown as PrismaService,
    { send } as unknown as SmsSender,
  );
  const job = (payload: unknown): OutboxJob => ({
    id: 'job-1',
    type: 'SMS_DISPATCH',
    orderId: 'order-1',
    payload,
    attempt: 1,
    now: NOW,
  });
  return { handler, send, job, count };
}

describe('SmsOutboxHandler', () => {
  it('sends the agent the assignment, with the customer details', async () => {
    const { handler, send, job } = setup(baseOrder);
    await handler.handle(job({ kind: 'AGENT_ASSIGNED', agentId: 'agent-1' }));
    expect(send).toHaveBeenCalledTimes(1);
    const [to, text] = send.mock.calls[0] as unknown as [string, string];
    expect(to).toBe('+254700000012');
    expect(text).toContain('Test Customer +254700000011');
  });

  it('skips the agent SMS when the order has moved to another agent', async () => {
    const { handler, send, job } = setup({
      ...baseOrder,
      assignedAgentId: 'agent-2',
    });
    await handler.handle(job({ kind: 'AGENT_ASSIGNED', agentId: 'agent-1' }));
    expect(send).not.toHaveBeenCalled();
  });

  it('skips the agent SMS when the order is no longer ASSIGNED', async () => {
    const { handler, send, job } = setup({ ...baseOrder, status: 'CANCELLED' });
    await handler.handle(job({ kind: 'AGENT_ASSIGNED', agentId: 'agent-1' }));
    expect(send).not.toHaveBeenCalled();
  });

  it('sends the customer the dispatch message with the agent phone', async () => {
    const { handler, send, job } = setup({
      ...baseOrder,
      status: 'DISPATCHED',
    });
    await handler.handle(job({ kind: 'ORDER_DISPATCHED' }));
    const [to, text] = send.mock.calls[0] as unknown as [string, string];
    expect(to).toBe('+254700000011');
    expect(text).toContain('Agent Test Agent +254700000012');
  });

  it('sends the customer a receipt using what the agent collected', async () => {
    const { handler, send, job } = setup({
      ...baseOrder,
      status: 'DELIVERED',
      deliveredAt: new Date('2026-12-09T10:00:00Z'),
      payments: [{ method: 'CASH', amountKes: 3999 }],
    });
    await handler.handle(job({ kind: 'ORDER_DELIVERED' }));
    const [to, text] = send.mock.calls[0] as unknown as [string, string];
    expect(to).toBe('+254700000011');
    expect(text).toContain('Paid KES 3999 by cash');
  });

  it('sends "order received" even before any agent exists', async () => {
    const { handler, send, job } = setup({
      ...baseOrder,
      status: 'PLACED',
      assignedAgent: null,
      assignedAgentId: null,
    });
    await handler.handle(job({ kind: 'ORDER_RECEIVED' }));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('fails permanently for a missing order, a bad payload or no agent', async () => {
    await expect(
      setup(null).handler.handle(setup(null).job({ kind: 'ORDER_RECEIVED' })),
    ).rejects.toBeInstanceOf(PermanentOutboxError);

    const bad = setup(baseOrder);
    await expect(
      bad.handler.handle(bad.job({ kind: 'NOPE' })),
    ).rejects.toBeInstanceOf(PermanentOutboxError);

    const noAgent = setup({ ...baseOrder, assignedAgent: null });
    await expect(
      noAgent.handler.handle(noAgent.job({ kind: 'ORDER_DISPATCHED' })),
    ).rejects.toBeInstanceOf(PermanentOutboxError);
    expect(noAgent.send).not.toHaveBeenCalled();
  });

  describe('daily limit per phone number (D65)', () => {
    it('sends the sixth customer SMS of the day', async () => {
      const { handler, send, job, count } = setup(baseOrder, 5);
      await handler.handle(job({ kind: 'ORDER_RECEIVED' }));
      expect(send).toHaveBeenCalledTimes(1);
      expect(count).toHaveBeenCalledWith({
        where: expect.objectContaining({
          type: 'SMS_DISPATCH',
          status: 'DONE',
          doneAt: { gt: new Date('2026-12-15T09:00:00Z') },
          order: { customerPhone: '+254700000011' },
        }),
      });
    });

    it('skips the seventh, with a message the manager can read', async () => {
      const { handler, send, job } = setup(
        { ...baseOrder, status: 'DISPATCHED' },
        6,
      );
      const run = handler.handle(job({ kind: 'ORDER_DISPATCHED' }));
      await expect(run).rejects.toBeInstanceOf(SmsLimitReachedError);
      await expect(run).rejects.toBeInstanceOf(PermanentOutboxError);
      await expect(run).rejects.toMatchObject({
        name: 'Skipped',
        message:
          'Daily limit reached: 6 customer texts to this phone number in 24 hours',
      });
      expect(send).not.toHaveBeenCalled();
    });

    it('never limits the agent SMS', async () => {
      const { handler, send, job, count } = setup(baseOrder, 50);
      await handler.handle(job({ kind: 'AGENT_ASSIGNED', agentId: 'agent-1' }));
      expect(send).toHaveBeenCalledTimes(1);
      expect(count).not.toHaveBeenCalled();
    });
  });

  it('lets a provider failure through so the outbox retries', async () => {
    const { handler, send, job } = setup(baseOrder);
    send.mockRejectedValueOnce(new Error('Celcom error code 1004'));
    await expect(
      handler.handle(job({ kind: 'ORDER_RECEIVED' })),
    ).rejects.toThrow('Celcom error code 1004');
  });
});
