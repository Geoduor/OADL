import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  PermanentOutboxError,
  type OutboxHandler,
  type OutboxTypeName,
} from './outbox-handler.js';
import { retryDelayMs } from './retry-delay.js';
import { withTimeout } from './with-timeout.js';

const POLL_MS = 5000;
const BATCH = 10;
// A worker holds a row for this long. It must be longer than the handler
// timeout so a slow but alive call is never run twice at once.
const LEASE_MS = 60_000;
const HANDLER_TIMEOUT_MS = 30_000;
// TODO(confirm): technical placeholder, not a client rule (Q38).
export const OUTBOX_MAX_ATTEMPTS = 8;
const MAX_ERROR_LENGTH = 300;

export interface NewOutboxItem {
  type: OutboxTypeName;
  orderId: string;
  // No customer name, phone or address (AGENTS.md section 6).
  payload?: Prisma.InputJsonValue;
}

// The outbox (docs/ARCHITECTURE.md 4.4). `enqueue` runs inside the same
// transaction as the order change, so the item exists exactly when the change
// does. The worker below runs in the API process (Phase 1), calls the handler
// registered for each type, and retries failures with a growing delay. A
// failing external service can never fail or roll back an order.
//
// SMS items (type SMS_DISPATCH, all four SMS kinds) are queued by
// OrdersService.create and OrderStatusService.change when SMS is configured
// (sms/sms.config.ts); without that, nothing is queued and no handler is
// registered. Google Sheet items (SHEET_UPSERT_ORDER) are queued by
// OrderStatusService.change the same way when the sync is configured
// (sheets/sheets.config.ts).
@Injectable()
export class OutboxService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxService.name);
  private readonly handlers = new Map<OutboxTypeName, OutboxHandler>();
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.tick();
    }, POLL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  // Called by the module that owns a handler, once, when it starts.
  register(handler: OutboxHandler): void {
    if (this.handlers.has(handler.type)) {
      throw new Error(`An outbox handler for ${handler.type} already exists`);
    }
    this.handlers.set(handler.type, handler);
  }

  // Pass the caller's transaction client, never the plain database client: a
  // separate write could outlive a rolled-back order change.
  async enqueue(tx: Prisma.TransactionClient, item: NewOutboxItem) {
    await tx.outboxItem.create({
      data: {
        type: item.type,
        orderId: item.orderId,
        ...(item.payload === undefined ? {} : { payload: item.payload }),
      },
    });
  }

  // The manager's "retry" for an item that gave up. Returns false when the
  // item is not in the failed state.
  async retry(id: string, now: Date = new Date()): Promise<boolean> {
    const { count } = await this.prisma.outboxItem.updateMany({
      where: { id, status: 'FAILED' },
      data: {
        status: 'PENDING',
        attempts: 0,
        nextAttemptAt: now,
        lockedUntil: null,
        lastError: null,
      },
    });
    return count > 0;
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.processDue();
    } catch {
      // Never log row contents. The next tick tries again.
      this.logger.warn('Outbox run failed; will retry');
    } finally {
      this.running = false;
    }
  }

  // Runs the items that are due and returns how many it claimed (for tests).
  // Only types that have a registered handler are touched.
  async processDue(now: Date = new Date()): Promise<number> {
    const types = [...this.handlers.keys()];
    if (types.length === 0) return 0;

    const free = [{ lockedUntil: null }, { lockedUntil: { lt: now } }];
    const rows = await this.prisma.outboxItem.findMany({
      where: {
        status: 'PENDING',
        type: { in: types },
        nextAttemptAt: { lte: now },
        OR: free,
      },
      select: {
        id: true,
        type: true,
        orderId: true,
        payload: true,
        attempts: true,
      },
      orderBy: [{ nextAttemptAt: 'asc' }, { createdAt: 'asc' }],
      take: BATCH,
    });

    let claimed = 0;
    for (const row of rows) {
      // Claim first. Matching on the attempt count means two workers that
      // read the same row cannot both win it.
      const claim = await this.prisma.outboxItem.updateMany({
        where: {
          id: row.id,
          status: 'PENDING',
          attempts: row.attempts,
          OR: free,
        },
        data: {
          lockedUntil: new Date(now.getTime() + LEASE_MS),
          attempts: { increment: 1 },
        },
      });
      if (claim.count === 0) continue;
      claimed += 1;
      await this.run(row, now);
    }
    return claimed;
  }

  private async run(
    row: {
      id: string;
      type: OutboxTypeName;
      orderId: string;
      payload: unknown;
      attempts: number;
    },
    now: Date,
  ): Promise<void> {
    const handler = this.handlers.get(row.type);
    if (!handler) return; // not possible: only registered types are fetched
    const attempt = row.attempts + 1;

    try {
      await withTimeout(
        handler.handle({
          id: row.id,
          type: row.type,
          orderId: row.orderId,
          payload: row.payload,
          attempt,
          now,
        }),
        HANDLER_TIMEOUT_MS,
        'Outbox handler',
      );
    } catch (error) {
      const giveUp =
        error instanceof PermanentOutboxError || attempt >= OUTBOX_MAX_ATTEMPTS;
      await this.prisma.outboxItem.update({
        where: { id: row.id },
        data: {
          lockedUntil: null,
          lastError: describe(error),
          ...(giveUp
            ? { status: 'FAILED' as const }
            : {
                nextAttemptAt: new Date(now.getTime() + retryDelayMs(attempt)),
              }),
        },
      });
      // Ids and counts only: no payload, no error text.
      this.logger.warn(
        `Outbox item ${row.id} (${row.type}) failed on attempt ${attempt}; ${
          giveUp ? 'giving up' : 'will retry'
        }`,
      );
      return;
    }

    await this.prisma.outboxItem.update({
      where: { id: row.id },
      data: {
        status: 'DONE',
        lockedUntil: null,
        lastError: null,
        doneAt: now,
      },
    });
  }
}

// Short, single-line text for the manager's failed list. Handlers must keep
// personal data out of their error messages (AGENTS.md section 6).
function describe(error: unknown): string {
  const text =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : 'Unknown error';
  return text.replace(/\s+/g, ' ').slice(0, MAX_ERROR_LENGTH);
}
