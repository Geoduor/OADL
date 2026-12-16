import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { agentAccessSince } from './customer-retention.js';

// What an agent sees of an order. Explicit select, never a whole row: no
// other agent, no history, no internal notes. Customer name, phone and
// location are shown because the agent must deliver (D27).
const agentOrderSelect = {
  id: true,
  orderNo: true,
  status: true,
  customerName: true,
  customerPhone: true,
  location: true,
  totalKes: true,
  scheduledDate: true,
  attemptCount: true,
  // D68, D70: the last failed-delivery reason, and whether the order waits
  // on the manager (the agent cannot move it until he decides).
  lastFailureReason: true,
  needsManagerSince: true,
  createdAt: true,
  deliveredAt: true,
  county: { select: { name: true } },
  items: {
    select: {
      quantity: true,
      lineTotalKes: true,
      product: { select: { name: true } },
    },
  },
} as const;

// D66 (answers Q30): an agent's list holds the open orders assigned to them.
// A delivered order leaves the list but the agent can still open it, with the
// customer's details, for 7 days after delivery (for a return or a question).
// A cancelled or reassigned order is closed to them at once.
const OPEN_STATUSES = [
  'ASSIGNED',
  'DISPATCHED',
  'UNRESPONSIVE',
  'RESCHEDULED',
] as const;

@Injectable()
export class AgentOrdersService {
  constructor(private readonly prisma: PrismaService) {}

  // The filter on the agent's own user id is part of every query (D27); it
  // is not left to the controller.
  list(agentUserId: string) {
    return this.prisma.order.findMany({
      where: {
        status: { in: [...OPEN_STATUSES] },
        assignedAgent: { userId: agentUserId },
      },
      select: agentOrderSelect,
      orderBy: [{ scheduledDate: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async detail(agentUserId: string, id: string, now: Date = new Date()) {
    const order = await this.prisma.order.findFirst({
      where: {
        id,
        assignedAgent: { userId: agentUserId },
        OR: [
          { status: { in: [...OPEN_STATUSES] } },
          { status: 'DELIVERED', deliveredAt: { gte: agentAccessSince(now) } },
        ],
      },
      select: agentOrderSelect,
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    return order;
  }
}
