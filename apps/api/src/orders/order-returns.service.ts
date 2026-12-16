import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth-types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  refundRoom,
  RETURN_WINDOW_HOURS,
  withinReturnWindow,
} from './order-returns.js';
import type { RecordReturnInput } from './order-returns.schemas.js';

export const returnSelect = {
  id: true,
  reason: true,
  outcome: true,
  refundKes: true,
  mpesaCode: true,
  reportedAt: true,
  note: true,
  createdAt: true,
  recordedBy: { select: { name: true } },
} as const;

// D67: the manager records a return after delivery: damaged, wrong or
// expired, reported within 48 hours, settled by a replacement or an M-Pesa
// refund. The order stays DELIVERED and its status is not touched.
//
// Stock is not moved here. TODO(confirm): how the returned bottle and the
// replacement are counted; until then the manager uses the stock screen.
// The refund itself is sent outside the app; this only records it.
@Injectable()
export class OrderReturnsService {
  constructor(private readonly prisma: PrismaService) {}

  async record(
    orderId: string,
    user: AuthUser,
    input: RecordReturnInput,
    now = new Date(),
  ) {
    const reportedAt = input.reportedAt ? new Date(input.reportedAt) : now;
    if (reportedAt.getTime() > now.getTime()) {
      throw new BadRequestException('The report time cannot be in the future');
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
      const order = await tx.order.findUnique({
        where: { id: orderId },
        select: {
          status: true,
          totalKes: true,
          deliveredAt: true,
          payments: { select: { amountKes: true } },
          returns: { select: { refundKes: true } },
        },
      });
      if (!order) throw new NotFoundException('Order not found');
      if (order.status !== 'DELIVERED' || !order.deliveredAt) {
        throw new ConflictException('Only a delivered order can have a return');
      }
      if (!withinReturnWindow(order.deliveredAt, reportedAt)) {
        throw new BadRequestException({
          message: `Returns must be reported within ${RETURN_WINDOW_HOURS} hours of delivery`,
          code: 'RETURN_WINDOW_PASSED',
        });
      }
      if (input.outcome === 'REFUND') {
        const paid = order.payments.reduce((sum, p) => sum + p.amountKes, 0);
        const refunded = order.returns.reduce(
          (sum, r) => sum + (r.refundKes ?? 0),
          0,
        );
        const room = refundRoom(paid, order.totalKes, refunded);
        if ((input.refundKes ?? 0) > room) {
          throw new BadRequestException({
            message: `The refund is more than the customer paid (up to KES ${room})`,
            code: 'REFUND_TOO_BIG',
            maxKes: room,
          });
        }
      }
      return tx.orderReturn.create({
        data: {
          orderId,
          reason: input.reason,
          outcome: input.outcome,
          refundKes: input.refundKes ?? null,
          mpesaCode: input.mpesaCode ?? null,
          reportedAt,
          note: input.note,
          recordedByUserId: user.id,
        },
        select: returnSelect,
      });
    });
  }
}
