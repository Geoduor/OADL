import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { REMOVED_PHONE } from './customer-retention.js';
import { returnSelect } from './order-returns.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ListOrdersInput } from './order-status.schemas.js';
import {
  FINAL_STATUSES,
  OPEN_LIMIT,
  otherOpenCounts,
  summarizeSamePhone,
  type SamePhoneSummary,
} from './same-phone.js';

// Manager view of orders. Explicit selects, never whole rows.
const listSelect = {
  id: true,
  orderNo: true,
  status: true,
  customerName: true,
  customerPhone: true,
  location: true,
  totalKes: true,
  scheduledDate: true,
  attemptCount: true,
  // D68, D70: why the agent could not deliver, and whether the order waits
  // on the manager's decision.
  lastFailureReason: true,
  needsManagerSince: true,
  needsManagerWhy: true,
  firstAttemptAt: true,
  createdAt: true,
  county: { select: { id: true, name: true } },
  assignedAgent: { select: { userId: true, displayName: true } },
  payments: { select: { amountKes: true } },
} as const;

const detailSelect = {
  ...listSelect,
  // The secret in the customer's tracking link (D49). Detail only, never the
  // list, so the manager can copy the link for an order made by phone.
  trackingToken: true,
  source: true,
  notes: true,
  deliveredAt: true,
  items: {
    select: {
      quantity: true,
      lineTotalKes: true,
      product: { select: { name: true } },
    },
  },
  // Who collected what, by which method (D34).
  payments: {
    orderBy: { createdAt: 'asc' },
    select: {
      method: true,
      amountKes: true,
      createdAt: true,
      agent: { select: { displayName: true } },
    },
  },
  // Returns after delivery (D67).
  returns: { orderBy: { createdAt: 'asc' }, select: returnSelect },
  history: {
    orderBy: { createdAt: 'asc' },
    select: {
      fromStatus: true,
      toStatus: true,
      reason: true,
      failureReason: true,
      createdAt: true,
      agent: { select: { displayName: true } },
      changedBy: { select: { name: true, role: true } },
    },
  },
} as const;

@Injectable()
export class ManagerOrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListOrdersInput) {
    const where: Prisma.OrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.countyId ? { countyId: query.countyId } : {}),
      ...(query.needsManager
        ? {
            needsManagerSince: { not: null },
            NOT: {
              status: { in: ['DELIVERED' as const, 'CANCELLED' as const] },
            },
          }
        : {}),
      ...(query.agentUserId
        ? { assignedAgent: { userId: query.agentUserId } }
        : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              // inclusive of the whole "to" day (UTC; display is Nairobi)
              ...(query.to
                ? { lt: new Date(new Date(query.to).getTime() + 86_400_000) }
                : {}),
            },
          }
        : {}),
    };
    const [total, orders] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        select: listSelect,
        orderBy: { createdAt: 'desc' },
        take: query.limit,
        skip: query.offset,
      }),
    ]);
    // Repeat-number flag (information only): other open orders that share
    // each listed order's phone. One query for the whole page.
    const phones = [...new Set(orders.map((order) => order.customerPhone))];
    const open =
      phones.length === 0
        ? []
        : await this.prisma.order.findMany({
            where: {
              customerPhone: { in: phones },
              status: { notIn: [...FINAL_STATUSES] },
            },
            select: { id: true, customerPhone: true },
          });
    const others = otherOpenCounts(orders, open);
    return {
      total,
      orders: orders.map((order) => ({
        ...withPaymentSummary(order),
        otherOpenOrders: others.get(order.id) ?? 0,
      })),
    };
  }

  async detail(id: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      select: detailSelect,
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    return {
      ...withPaymentSummary(order),
      samePhone: await this.samePhone(order.id, order.customerPhone),
    };
  }

  // Other orders from the same phone number, for the duplicate and repeat
  // customer warning on the order page. Manager only (the controller checks).
  private async samePhone(
    orderId: string,
    phone: string,
  ): Promise<SamePhoneSummary> {
    // A removed customer (D66) has no phone left to match on.
    if (phone === REMOVED_PHONE) {
      return summarizeSamePhone([], [], 0);
    }
    const others: Prisma.OrderWhereInput = {
      customerPhone: phone,
      id: { not: orderId },
    };
    const [openOrders, groups, unresponsiveTimes] = await Promise.all([
      this.prisma.order.findMany({
        where: { ...others, status: { notIn: [...FINAL_STATUSES] } },
        select: { id: true, orderNo: true, status: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: OPEN_LIMIT,
      }),
      this.prisma.order.groupBy({
        by: ['status'],
        where: others,
        _count: { _all: true },
      }),
      this.prisma.orderStatusHistory.count({
        where: { toStatus: 'UNRESPONSIVE', order: others },
      }),
    ]);
    return summarizeSamePhone(
      openOrders,
      groups.map((group) => ({
        status: group.status,
        count: group._count._all,
      })),
      unresponsiveTimes,
    );
  }
}

// D34: the agent records whatever they collected. When it differs from the
// order total the manager sees `paymentMismatch: true`. Null while nothing
// has been paid. Computed on read, never stored, so it cannot drift.
function withPaymentSummary<
  T extends { totalKes: number; payments: { amountKes: number }[] },
>(order: T) {
  const paidKes = order.payments.reduce((sum, p) => sum + p.amountKes, 0);
  const hasPayment = order.payments.length > 0;
  return {
    ...order,
    paidKes,
    paymentMismatch: hasPayment ? paidKes !== order.totalKes : null,
  };
}
