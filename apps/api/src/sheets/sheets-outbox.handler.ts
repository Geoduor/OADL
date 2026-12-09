import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  PermanentOutboxError,
  type OutboxHandler,
  type OutboxJob,
} from '../outbox/outbox-handler.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  buildSheetRow,
  type SheetOrderFacts,
  type SheetStatus,
} from './sheet-row.js';
import { updateOrderRowIfPresent, upsertOrderRow } from './sheet-writer.js';
import { SheetsGateway } from './sheets-gateway.js';

const payloadSchema = z.object({
  // The agent the order was just taken from, if any. Their row is marked
  // REASSIGNED (D58).
  releasedAgentId: z.string().optional(),
});

const SHEET_STATUSES: readonly string[] = [
  'ASSIGNED',
  'DISPATCHED',
  'RESCHEDULED',
  'UNRESPONSIVE',
  'DELIVERED',
  'CANCELLED',
];

// Writes one order to the Google Sheet (docs/INTEGRATIONS.md, D51, D52, D58).
// The payload holds ids only; the row is built from the order's current state
// when the item runs, so a late or repeated item still writes the truth.
// One-way: nothing is ever read back into the database except the Order IDs
// used to find the row.
@Injectable()
export class SheetsOutboxHandler implements OutboxHandler {
  readonly type = 'SHEET_UPSERT_ORDER' as const;

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: SheetsGateway,
  ) {}

  async handle(job: OutboxJob, now: Date = new Date()): Promise<void> {
    const parsed = payloadSchema.safeParse(job.payload ?? {});
    if (!parsed.success) throw new PermanentOutboxError('Unknown sheet job');
    const { releasedAgentId } = parsed.data;

    const order = await this.prisma.order.findUnique({
      where: { id: job.orderId },
      select: {
        orderNo: true,
        status: true,
        scheduledDate: true,
        customerName: true,
        customerPhone: true,
        totalKes: true,
        location: true,
        assignedAgentId: true,
        assignedAgent: { select: { sheetTabId: true } },
        county: { select: { name: true } },
        items: {
          select: { quantity: true, product: { select: { name: true } } },
        },
      },
    });
    if (!order) throw new PermanentOutboxError('Order no longer exists');

    const facts: SheetOrderFacts = {
      orderNo: order.orderNo,
      scheduledDate: order.scheduledDate,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      items: order.items.map((i) => ({
        name: i.product.name,
        quantity: i.quantity,
      })),
      totalKes: order.totalKes,
      countyName: order.county.name,
      location: order.location,
    };
    const api = this.gateway.api();

    // The previous agent's row, unless the order has come back to them since
    // this item was queued. The upsert below would rewrite that row anyway;
    // skipping it avoids a moment where the agent's own order shows
    // REASSIGNED in their tab.
    if (releasedAgentId && releasedAgentId !== order.assignedAgentId) {
      const released = await this.prisma.agent.findUnique({
        where: { id: releasedAgentId },
        select: { sheetTabId: true },
      });
      // No tab linked: nothing was ever written for them, nothing to mark.
      if (released?.sheetTabId != null) {
        const result = await updateOrderRowIfPresent(
          api,
          released.sheetTabId,
          order.orderNo,
          buildSheetRow(facts, 'REASSIGNED', now),
        );
        if (result === 'missing-tab') {
          throw new PermanentOutboxError(
            "The previous agent's sheet tab was not found",
          );
        }
      }
    }

    if (!order.assignedAgentId) return; // back with the manager (D32 retry)
    const tabId = order.assignedAgent?.sheetTabId;
    if (tabId == null) {
      // Shown on the Sync screen; "Try again" works once the tab is linked.
      throw new PermanentOutboxError('The agent has no sheet tab linked');
    }
    if (!SHEET_STATUSES.includes(order.status)) {
      // Not reachable today: an order with an agent is ASSIGNED or later.
      throw new PermanentOutboxError(`No sheet status for ${order.status}`);
    }
    const result = await upsertOrderRow(
      api,
      tabId,
      order.orderNo,
      buildSheetRow(facts, order.status as SheetStatus, now),
    );
    if (result === 'missing-tab') {
      throw new PermanentOutboxError("The agent's sheet tab was not found");
    }
  }
}
