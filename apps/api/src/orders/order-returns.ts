// D67: a product can be returned after delivery only when the customer
// reports it within 48 hours of delivery.
export const RETURN_WINDOW_HOURS = 48;
const HOUR_MS = 3_600_000;

export function withinReturnWindow(
  deliveredAt: Date,
  reportedAt: Date,
): boolean {
  const gap = reportedAt.getTime() - deliveredAt.getTime();
  return gap >= 0 && gap <= RETURN_WINDOW_HOURS * HOUR_MS;
}

// Refunds never add up to more than the customer paid (or the order total
// when no payment was recorded).
export function refundRoom(
  paidKes: number,
  totalKes: number,
  refundedKes: number,
): number {
  const paidOrTotal = paidKes > 0 ? paidKes : totalKes;
  return Math.max(0, paidOrTotal - refundedKes);
}
