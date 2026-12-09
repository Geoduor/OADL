import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { SheetsGateway } from './sheets-gateway.js';

// Queues a Google Sheet update inside the caller's transaction (outbox
// pattern). Does nothing while the sync is not configured, so switching it on
// later never replays a backlog of old changes. The payload holds an agent id
// at most; the handler reads the order when it runs.
@Injectable()
export class SheetsService {
  constructor(
    private readonly outbox: OutboxService,
    private readonly gateway: SheetsGateway,
  ) {}

  async enqueue(
    tx: Prisma.TransactionClient,
    orderId: string,
    releasedAgentId?: string,
  ): Promise<void> {
    if (!this.gateway.isEnabled()) return;
    await this.outbox.enqueue(tx, {
      type: 'SHEET_UPSERT_ORDER',
      orderId,
      payload: releasedAgentId ? { releasedAgentId } : {},
    });
  }
}
