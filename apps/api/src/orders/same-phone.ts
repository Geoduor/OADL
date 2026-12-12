import type { OrderStatus } from '../generated/prisma/client.js';

// "Same phone number" facts for the manager (duplicate and repeat-order
// warning). Information only: nothing is blocked or changed because of it,
// and it never reaches the public order endpoint, which answers the same way
// for every phone (docs/CUSTOMER_RECORDS.md 1.2).

export const FINAL_STATUSES = ['DELIVERED', 'CANCELLED'] as const;

export interface SamePhoneOrder {
  id: string;
  orderNo: string;
  status: OrderStatus;
  createdAt: Date;
}

export interface SamePhoneSummary {
  // Other orders from this phone that are not delivered or cancelled: the
  // likely duplicates. Newest first, at most OPEN_LIMIT.
  openOrders: SamePhoneOrder[];
  delivered: number;
  cancelled: number;
  // Times any other order from this phone was marked UNRESPONSIVE.
  unresponsiveTimes: number;
}

export const OPEN_LIMIT = 10;

export function summarizeSamePhone(
  openOrders: SamePhoneOrder[],
  counts: { status: OrderStatus; count: number }[],
  unresponsiveTimes: number,
): SamePhoneSummary {
  const countOf = (status: OrderStatus) =>
    counts.find((row) => row.status === status)?.count ?? 0;
  return {
    openOrders,
    delivered: countOf('DELIVERED'),
    cancelled: countOf('CANCELLED'),
    unresponsiveTimes,
  };
}

// For the list: how many other open orders share each listed order's phone.
export function otherOpenCounts(
  listed: { id: string; customerPhone: string }[],
  open: { id: string; customerPhone: string }[],
): Map<string, number> {
  const result = new Map<string, number>();
  for (const order of listed) {
    result.set(
      order.id,
      open.filter(
        (other) =>
          other.customerPhone === order.customerPhone && other.id !== order.id,
      ).length,
    );
  }
  return result;
}
