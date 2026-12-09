import type { Prisma } from '../generated/prisma/client.js';
import type { OutboxService } from '../outbox/outbox.service.js';
import { SmsService } from './sms.service.js';
import type { SmsSender } from './sms-sender.js';

// The generated Prisma client is not needed here (and may not be generated).
vi.mock('../prisma/prisma.service.js', () => ({ PrismaService: class {} }));

const tx = {} as Prisma.TransactionClient;

function setup(enabled: boolean) {
  const enqueue = vi.fn(async () => undefined);
  const service = new SmsService(
    { enqueue } as unknown as OutboxService,
    { isEnabled: () => enabled } as unknown as SmsSender,
  );
  return { service, enqueue };
}

describe('SmsService.enqueue', () => {
  it('queues nothing while SMS is not configured', async () => {
    const { service, enqueue } = setup(false);
    await service.enqueue(tx, 'order-1', 'ORDER_RECEIVED');
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('queues the kind only, in the caller transaction', async () => {
    const { service, enqueue } = setup(true);
    await service.enqueue(tx, 'order-1', 'ORDER_DISPATCHED');
    expect(enqueue).toHaveBeenCalledWith(tx, {
      type: 'SMS_DISPATCH',
      orderId: 'order-1',
      payload: { kind: 'ORDER_DISPATCHED' },
    });
  });

  it('adds the agent id for an assignment (an id, not personal data)', async () => {
    const { service, enqueue } = setup(true);
    await service.enqueue(tx, 'order-1', 'AGENT_ASSIGNED', 'agent-1');
    expect(enqueue).toHaveBeenCalledWith(tx, {
      type: 'SMS_DISPATCH',
      orderId: 'order-1',
      payload: { kind: 'AGENT_ASSIGNED', agentId: 'agent-1' },
    });
  });
});
