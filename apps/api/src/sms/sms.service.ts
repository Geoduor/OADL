import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { OutboxService } from '../outbox/outbox.service.js';
import type { SmsKind } from './sms-messages.js';
import { SmsSender } from './sms-sender.js';

// Queues an SMS inside the caller's transaction (outbox pattern). Does nothing
// while SMS is not configured, so switching it on later never sends a backlog
// of old events. The payload holds the kind (and the agent id) only: the
// handler reads the order when it sends.
@Injectable()
export class SmsService {
  constructor(
    private readonly outbox: OutboxService,
    private readonly sender: SmsSender,
  ) {}

  async enqueue(
    tx: Prisma.TransactionClient,
    orderId: string,
    kind: SmsKind,
    agentId?: string,
  ): Promise<void> {
    if (!this.sender.isEnabled()) return;
    await this.outbox.enqueue(tx, {
      type: 'SMS_DISPATCH',
      orderId,
      payload: agentId ? { kind, agentId } : { kind },
    });
  }
}
