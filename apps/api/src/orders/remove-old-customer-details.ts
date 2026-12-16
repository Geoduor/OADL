import type { PrismaClient } from '../generated/prisma/client.js';
import {
  REMOVED_LOCATION,
  REMOVED_NAME,
  REMOVED_PHONE,
  removalCutoff,
} from './customer-retention.js';

// D66: remove a customer's name, phone and location from every order once
// their last order is more than 2 years old. Order numbers, items, amounts,
// payments and dates stay for the records. The order's free-text notes are
// cleared too, because they can hold the same details.
//
// A customer is matched by phone number, the way the same-phone warning
// matches them. Only finished orders (Delivered or Cancelled) are touched.
//
// TODO(confirm): free text in status history reasons is not cleared, and the
// company's Google Sheet is outside the app and not touched.

export interface RemovalResult {
  customers: number;
  orders: number;
  applied: boolean;
}

type Db = Pick<PrismaClient, 'order' | '$transaction'>;

export async function removeOldCustomerDetails(
  prisma: Db,
  options: { apply: boolean; now?: Date },
): Promise<RemovalResult> {
  const cutoff = removalCutoff(options.now ?? new Date());
  const lastOrders = await prisma.order.groupBy({
    by: ['customerPhone'],
    where: { customerPhone: { not: REMOVED_PHONE } },
    _max: { createdAt: true },
  });
  const phones = lastOrders
    .filter((row) => row._max.createdAt !== null && row._max.createdAt < cutoff)
    .map((row) => row.customerPhone);

  const where = {
    customerPhone: { in: phones },
    status: { in: ['DELIVERED', 'CANCELLED'] as ('DELIVERED' | 'CANCELLED')[] },
  };
  if (!options.apply || phones.length === 0) {
    const orders =
      phones.length === 0 ? 0 : await prisma.order.count({ where });
    return { customers: phones.length, orders, applied: false };
  }
  const updated = await prisma.order.updateMany({
    where,
    data: {
      customerName: REMOVED_NAME,
      customerPhone: REMOVED_PHONE,
      location: REMOVED_LOCATION,
      notes: null,
    },
  });
  return { customers: phones.length, orders: updated.count, applied: true };
}
