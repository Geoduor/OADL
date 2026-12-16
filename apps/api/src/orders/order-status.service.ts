import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth-types.js';
import {
  NotificationsService,
  type NewNotification,
} from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SheetsService } from '../sheets/sheets.service.js';
import { SmsService } from '../sms/sms.service.js';
import { StockService } from '../stock/stock.service.js';
import {
  daysLimitPassed,
  FAILURE_RULES,
  reviewAfterAgentFailure,
  startsTry,
  type FailureReasonName,
  type ManagerReviewWhy,
} from './failed-delivery.js';
import type { ChangeStatusInput } from './order-status.schemas.js';
import { findTransition, type OrderStatusName } from './order-transitions.js';

// What a status change may carry. Agents add a failed-delivery reason (D68).
export type StatusChange = ChangeStatusInput & {
  failureReason?: FailureReasonName;
};

// The only code that writes Order.status (AGENTS.md section 5). One call
// checks the rule, changes the order and writes the history row in one
// transaction.
//
// SMS (D54, D56) is queued inside the transaction below: the agent on
// ASSIGNED, the customer on DISPATCHED and DELIVERED. The Google Sheet update
// (D51, D52, D58) is queued there too, for every change of an order that has
// or had an agent.
@Injectable()
export class OrderStatusService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly notifications: NotificationsService,
    private readonly sms: SmsService,
    private readonly sheets: SheetsService,
  ) {}

  async change(orderId: string, actor: AuthUser, input: StatusChange) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderNo: true,
        status: true,
        assignedAgentId: true,
        assignedAgent: { select: { userId: true } },
        county: { select: { name: true } },
        attemptCount: true,
        firstAttemptAt: true,
        needsManagerSince: true,
        managerReviewedAt: true,
      },
    });
    // An agent only ever sees orders assigned to them (D27); anything else
    // looks like a missing order.
    if (
      !order ||
      (actor.role === 'AGENT' && order.assignedAgent?.userId !== actor.id)
    ) {
      throw new NotFoundException('Order not found');
    }

    const from = order.status as OrderStatusName;
    const rule = findTransition(from, input.to);
    if (!rule) {
      throw new ConflictException(
        `An order that is ${from} cannot become ${input.to}`,
      );
    }
    if (!rule.actors.includes(actor.role)) {
      throw new ForbiddenException();
    }

    const now = new Date();
    // D68: an agent who could not deliver says why, and the reason decides
    // whether the order is unresponsive or rescheduled.
    const failureReason =
      actor.role === 'AGENT' &&
      (input.to === 'UNRESPONSIVE' || input.to === 'RESCHEDULED')
        ? input.failureReason
        : undefined;
    if (actor.role === 'AGENT') {
      if (input.to === 'UNRESPONSIVE' || input.to === 'RESCHEDULED') {
        if (!failureReason) {
          throw new BadRequestException('Say why the delivery failed');
        }
        if (FAILURE_RULES[failureReason].to !== input.to) {
          throw new BadRequestException('That reason does not fit this change');
        }
        if (FAILURE_RULES[failureReason].needsNote && !input.reason) {
          throw new BadRequestException('Write a note for the manager');
        }
      }
      // D70: an order waiting on the manager stays with him until he
      // decides. The agent can still record a delivery if the customer pays.
      const waitingOnManager =
        order.needsManagerSince !== null ||
        (order.managerReviewedAt === null &&
          daysLimitPassed(order.firstAttemptAt, now));
      if (waitingOnManager && input.to !== 'DELIVERED') {
        throw new ConflictException({
          message: 'This order is with the manager now',
          code: 'WITH_MANAGER',
        });
      }
    }

    if (rule.needs === 'reason' && !input.reason) {
      throw new BadRequestException('A reason is required');
    }
    if (rule.needs === 'payment' && !(input.paymentMethod && input.amountKes)) {
      throw new BadRequestException(
        'The payment method and the amount collected are required',
      );
    }
    if (rule.needs === 'date') {
      if (!input.scheduledDate) {
        throw new BadRequestException('A new delivery date is required');
      }
      // TODO(confirm): rejecting past dates is the assistant's choice, not a
      // client rule.
      if (input.scheduledDate < todayInNairobi()) {
        throw new BadRequestException('The new date cannot be in the past');
      }
    }

    let newAgentId: string | null = order.assignedAgentId;
    let newAgentUserId: string | null = null;
    let overridden = false;
    if (rule.needs === 'agent') {
      if (!input.agentUserId) {
        throw new BadRequestException('An agent is required');
      }
      const agent = await this.prisma.agent.findFirst({
        where: {
          userId: input.agentUserId,
          active: true,
          user: { status: 'ACTIVE', role: 'AGENT' },
        },
        select: { id: true, userId: true },
      });
      if (!agent) {
        throw new BadRequestException('That agent is not active');
      }
      if (rule.differentAgent && agent.id === order.assignedAgentId) {
        throw new BadRequestException('The order is already with that agent');
      }
      newAgentId = agent.id;
      newAgentUserId = agent.userId;

      // Stock check (D35): the agent needs enough available stock for every
      // item. The manager can override after being warned. The check is
      // advisory under concurrency: with one manager that is acceptable.
      const items = await this.prisma.orderItem.findMany({
        where: { orderId: order.id },
        select: {
          productId: true,
          quantity: true,
          product: { select: { name: true } },
        },
      });
      const shortfalls = await this.stock.shortfalls(
        this.prisma,
        agent.id,
        items,
        order.id,
      );
      if (shortfalls.length > 0 && !input.overrideStock) {
        const names = new Map(
          items.map((item) => [item.productId, item.product.name]),
        );
        throw new ConflictException({
          message: 'That agent does not have enough stock for this order',
          code: 'INSUFFICIENT_STOCK',
          shortfalls: shortfalls.map((s) => ({
            productName: names.get(s.productId) ?? 'Unknown product',
            needed: s.needed,
            available: s.available,
          })),
        });
      }
      overridden = shortfalls.length > 0;
      // TODO(confirm): manual assignment checks stock (above) but not county
      // coverage: the manager may pick any active agent. Auto-assign (D8,
      // auto-assign.service.ts) does check coverage. Should manual assignment
      // warn when the agent does not cover the order's county?
    }
    if (rule.clearsAgent) {
      newAgentId = null;
    }

    // D70: does this failure send the order to the manager?
    let review: ManagerReviewWhy | null = null;
    if (failureReason) {
      review = reviewAfterAgentFailure({
        reason: failureReason,
        attemptCount: order.attemptCount + (rule.countsAttempt ? 1 : 0),
        firstAttemptAt: order.firstAttemptAt ?? now,
        managerReviewedAt: order.managerReviewedAt,
        now,
      });
    }
    const finished = input.to === 'DELIVERED' || input.to === 'CANCELLED';
    // The manager acting on an order that waited on him is his decision.
    const managerDecides =
      actor.role === 'MANAGER' && order.needsManagerSince !== null;

    await this.prisma.$transaction(async (tx) => {
      // Stock alerts: assigning is the order change that can leave the new
      // agent short (the manager may override a shortfall, or two
      // assignments may race). Taken before the update.
      const shortagesBefore = await this.stock.snapshotShortages(
        tx,
        input.to === 'ASSIGNED' ? [newAgentId] : [],
      );
      // Conditional on the state we checked, so two clicks at once cannot
      // both win.
      const { count } = await tx.order.updateMany({
        where: {
          id: order.id,
          status: order.status,
          assignedAgentId: order.assignedAgentId,
        },
        data: {
          status: input.to,
          assignedAgentId: newAgentId,
          ...(rule.countsAttempt ? { attemptCount: { increment: 1 } } : {}),
          ...(rule.needs === 'payment' ? { deliveredAt: new Date() } : {}),
          ...(rule.needs === 'date' && input.scheduledDate
            ? { scheduledDate: new Date(input.scheduledDate) }
            : {}),
          ...(actor.role === 'AGENT' &&
          startsTry(input.to) &&
          order.firstAttemptAt === null
            ? { firstAttemptAt: now }
            : {}),
          ...(failureReason ? { lastFailureReason: failureReason } : {}),
          ...(review
            ? { needsManagerSince: now, needsManagerWhy: review }
            : {}),
          ...(managerDecides || finished
            ? { needsManagerSince: null, needsManagerWhy: null }
            : {}),
          ...(managerDecides ? { managerReviewedAt: now } : {}),
        },
      });
      if (count === 0) {
        throw new ConflictException('The order was changed by someone else');
      }
      // D34: the agent who delivered holds the money. The amount is whatever
      // the agent collected; a difference from the order total is shown to
      // the manager, not blocked. The row is append-only.
      if (rule.needs === 'payment' && input.paymentMethod && input.amountKes) {
        await tx.payment.create({
          data: {
            orderId: order.id,
            // Set: an agent can only act on an order assigned to them.
            agentId: order.assignedAgentId as string,
            method: input.paymentMethod,
            amountKes: input.amountKes,
            recordedByUserId: actor.id,
          },
        });
      }
      // Delivery takes the items out of the delivering agent's stock. It is
      // never blocked: if the ledger says the agent had less, on-hand goes
      // negative and the manager sees it flagged. The unique key on
      // (order, product, type) stops a second deduction.
      if (rule.needs === 'payment' && order.assignedAgentId) {
        const items = await tx.orderItem.findMany({
          where: { orderId: order.id },
          select: { productId: true, quantity: true },
        });
        // One row per product, even if an order had two lines for it (the
        // unique key allows one deduction per order and product).
        const perProduct = new Map<string, number>();
        for (const item of items) {
          perProduct.set(
            item.productId,
            (perProduct.get(item.productId) ?? 0) + item.quantity,
          );
        }
        await tx.stockMovement.createMany({
          data: [...perProduct].map(([productId, quantity]) => ({
            agentId: order.assignedAgentId as string, // checked just above
            productId,
            type: 'DELIVERY' as const,
            quantity: -quantity,
            orderId: order.id,
            createdByUserId: actor.id,
          })),
        });
      }
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: input.to,
          failureReason: failureReason ?? null,
          reason:
            input.reason ??
            (overridden
              ? 'Assigned without enough stock (manager override)'
              : null),
          agentId: newAgentId,
          changedByUserId: actor.id,
        },
      });
      // Queued in the same transaction, so an SMS exists exactly when the
      // change does. Does nothing while SMS is not configured.
      if (input.to === 'ASSIGNED' && newAgentId) {
        await this.sms.enqueue(tx, order.id, 'AGENT_ASSIGNED', newAgentId);
      } else if (input.to === 'DISPATCHED') {
        await this.sms.enqueue(tx, order.id, 'ORDER_DISPATCHED');
      } else if (input.to === 'DELIVERED') {
        await this.sms.enqueue(tx, order.id, 'ORDER_DELIVERED');
      }
      // The sheet only holds orders that reached an agent (ASSIGNED onwards,
      // docs/ORDER_LIFECYCLE.md). When the agent changes or is cleared, the
      // previous agent's row is marked REASSIGNED (D58). Does nothing while
      // the sync is not configured.
      if (newAgentId || order.assignedAgentId) {
        const released =
          order.assignedAgentId && order.assignedAgentId !== newAgentId
            ? order.assignedAgentId
            : undefined;
        await this.sheets.enqueue(tx, order.id, released);
      }
      // Written in the same transaction, so a notification exists exactly
      // when the change does. Bodies carry the order number and county only.
      await this.notifications.createMany(
        tx,
        await this.notificationsFor(tx, {
          order,
          actor,
          to: input.to,
          newAgentUserId,
          clearsAgent: rule.clearsAgent === true,
          review,
        }),
      );
      await this.stock.alertNewShortages(tx, shortagesBefore);
    });
  }

  // Who needs to know about this change:
  // - a newly assigned agent: the order is theirs now;
  // - the agent the order leaves (moved, cancelled, sent back): it is no
  //   longer theirs;
  // - the agent, when the manager reschedules or cancels their order;
  // - the managers, when an agent moves the order on.
  private async notificationsFor(
    tx: Parameters<NotificationsService['managerIds']>[0],
    change: {
      order: {
        id: string;
        orderNo: string;
        assignedAgent: { userId: string } | null;
        county: { name: string };
      };
      actor: AuthUser;
      to: ChangeStatusInput['to'];
      newAgentUserId: string | null;
      clearsAgent: boolean;
      review: ManagerReviewWhy | null;
    },
  ): Promise<NewNotification[]> {
    const { order, actor, to, newAgentUserId, clearsAgent, review } = change;
    const where = `${order.orderNo} in ${order.county.name}`;
    const items: NewNotification[] = [];
    const previousAgentUserId = order.assignedAgent?.userId ?? null;

    if (newAgentUserId) {
      items.push({
        userId: newAgentUserId,
        type: 'ORDER_ASSIGNED',
        title: 'New order assigned',
        body: where,
        orderId: order.id,
      });
    }
    // The previous agent loses the order when it is cancelled, sent back, or
    // given to someone else. Agents never need telling about their own moves.
    if (previousAgentUserId && actor.role === 'MANAGER') {
      const leaves =
        to === 'CANCELLED' ||
        clearsAgent ||
        (newAgentUserId !== null && newAgentUserId !== previousAgentUserId);
      if (leaves) {
        items.push({
          userId: previousAgentUserId,
          type: 'ORDER_RELEASED',
          title: to === 'CANCELLED' ? 'Order cancelled' : 'Order taken off you',
          body: where,
          orderId: order.id,
        });
      } else if (!newAgentUserId) {
        // The manager changed the order and the same agent keeps it
        // (rescheduled).
        items.push({
          userId: previousAgentUserId,
          type: 'ORDER_STATUS_CHANGED',
          title: `Order ${statusLabel(to)}`,
          body: where,
          orderId: order.id,
        });
      }
    }
    if (actor.role === 'AGENT') {
      for (const userId of await this.notifications.managerIds(tx)) {
        items.push({
          userId,
          type: 'ORDER_STATUS_CHANGED',
          title: review
            ? 'Order needs your decision'
            : `Order ${statusLabel(to)}`,
          body: `${where} (${actor.name})`,
          orderId: order.id,
        });
      }
    }
    return items;
  }
}

function statusLabel(status: string): string {
  return status.toLowerCase();
}

// YYYY-MM-DD in Kenya, so "today" matches the manager's calendar.
function todayInNairobi(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
  }).format(new Date());
}
