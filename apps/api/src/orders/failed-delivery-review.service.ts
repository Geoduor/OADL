import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { daysLimitCutoff, TRYING_STATUSES } from './failed-delivery.js';

// TODO(confirm): how often the 7-day rule is checked is a technical choice,
// not a client rule. An agent's own request checks the rule at once too.
const SWEEP_MS = 15 * 60_000;
const BATCH = 100;

// D70: an order whose first try was 7 or more days ago goes to the manager,
// even when the agent has not reported anything since. The other trigger
// (3 failed tries) is checked by OrderStatusService when the agent reports.
//
// Only the review fields change, never Order.status, so this does not break
// the rule that OrderStatusService is the only writer of the status. Each
// update is conditional on the order still qualifying, so two API instances
// running the sweep at once cannot notify twice.
@Injectable()
export class FailedDeliveryReviewService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(FailedDeliveryReviewService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.tick();
    }, SWEEP_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.sweep();
    } catch (error) {
      // No customer data in the log line, only the error's name.
      this.logger.warn(
        `7-day review sweep failed: ${error instanceof Error ? error.name : 'unknown'}`,
      );
    } finally {
      this.running = false;
    }
  }

  // Returns how many orders went to the manager. Public for tests.
  async sweep(now = new Date()): Promise<number> {
    const due = {
      status: { in: [...TRYING_STATUSES] },
      needsManagerSince: null,
      managerReviewedAt: null,
      firstAttemptAt: { lte: daysLimitCutoff(now) },
    };
    const orders = await this.prisma.order.findMany({
      where: due,
      select: { id: true, orderNo: true, county: { select: { name: true } } },
      orderBy: { firstAttemptAt: 'asc' },
      take: BATCH,
    });
    let moved = 0;
    for (const order of orders) {
      const done = await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.order.updateMany({
          where: { id: order.id, ...due },
          data: { needsManagerSince: now, needsManagerWhy: 'TOO_MANY_DAYS' },
        });
        if (count === 0) return false;
        const managers = await this.notifications.managerIds(tx);
        await this.notifications.createMany(
          tx,
          managers.map((userId) => ({
            userId,
            type: 'ORDER_STATUS_CHANGED' as const,
            title: 'Order needs your decision',
            body: `${order.orderNo} in ${order.county.name} (7 days since the first try)`,
            orderId: order.id,
          })),
        );
        return true;
      });
      if (done) moved += 1;
    }
    return moved;
  }
}
