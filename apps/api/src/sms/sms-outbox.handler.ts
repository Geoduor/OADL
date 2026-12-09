import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  PermanentOutboxError,
  type OutboxHandler,
  type OutboxJob,
} from '../outbox/outbox-handler.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { buildSms, type SmsKind, type SmsOrderFacts } from './sms-messages.js';
import { SmsSender } from './sms-sender.js';

const payloadSchema = z.object({
  kind: z.enum([
    'ORDER_RECEIVED',
    'ORDER_DISPATCHED',
    'ORDER_DELIVERED',
    'AGENT_ASSIGNED',
  ]),
  agentId: z.string().optional(),
});

// Sends one queued SMS. The outbox delivers at least once, so a crash between
// the provider accepting a message and the row being marked done sends it a
// second time (rare; accepted, a duplicate SMS is harmless). The text is built
// here from the order's current data and is never stored or logged.
@Injectable()
export class SmsOutboxHandler implements OutboxHandler {
  readonly type = 'SMS_DISPATCH' as const;

  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: SmsSender,
  ) {}

  async handle(job: OutboxJob): Promise<void> {
    const parsed = payloadSchema.safeParse(job.payload);
    if (!parsed.success) throw new PermanentOutboxError('Unknown SMS job');
    const { kind, agentId } = parsed.data;

    const order = await this.prisma.order.findUnique({
      where: { id: job.orderId },
      select: {
        orderNo: true,
        status: true,
        customerName: true,
        customerPhone: true,
        location: true,
        totalKes: true,
        deliveredAt: true,
        assignedAgentId: true,
        county: { select: { name: true } },
        items: {
          select: { quantity: true, product: { select: { name: true } } },
        },
        assignedAgent: {
          select: { displayName: true, user: { select: { phone: true } } },
        },
        payments: {
          select: { method: true, amountKes: true },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });
    if (!order) throw new PermanentOutboxError('Order no longer exists');

    // Do not tell an agent about an order that has since moved on or been
    // given to someone else. Done, not failed: nothing is wrong.
    if (
      kind === 'AGENT_ASSIGNED' &&
      (order.status !== 'ASSIGNED' ||
        !agentId ||
        order.assignedAgentId !== agentId)
    ) {
      return;
    }

    const agent = order.assignedAgent;
    const payment = order.payments[0];
    if (kind !== 'ORDER_RECEIVED' && !agent) {
      throw new PermanentOutboxError('The order has no agent');
    }
    if (kind === 'ORDER_DELIVERED' && !payment) {
      throw new PermanentOutboxError('The order has no payment');
    }

    const facts: SmsOrderFacts = {
      orderNo: order.orderNo,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      countyName: order.county.name,
      location: order.location,
      totalKes: order.totalKes,
      items: order.items.map((i) => ({
        name: i.product.name,
        quantity: i.quantity,
      })),
      ...(agent
        ? { agentName: agent.displayName, agentPhone: agent.user.phone }
        : {}),
      ...(payment
        ? { collectedKes: payment.amountKes, paymentMethod: payment.method }
        : {}),
      ...(order.deliveredAt ? { deliveredAt: order.deliveredAt } : {}),
    };

    const to = recipient(kind, facts, agent?.user.phone);
    await this.sender.send(to, buildSms(kind, facts));
  }
}

function recipient(
  kind: SmsKind,
  facts: SmsOrderFacts,
  agentPhone: string | undefined,
): string {
  if (kind === 'AGENT_ASSIGNED') {
    if (!agentPhone) throw new PermanentOutboxError('The agent has no phone');
    return agentPhone;
  }
  return facts.customerPhone;
}
