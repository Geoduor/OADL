import { statusLabel } from './status-text.js';
import type { SamePhoneSummary } from './types.js';

// Wording for the "same phone number" box on the manager's order page.
// Facts only: the manager decides whether it is a duplicate, a second
// genuine order or a customer worth calling first. Nothing is blocked.

// One line per other open order, e.g. "OADL-0042 · Assigned".
export function openOrderLines(summary: SamePhoneSummary): string[] {
  return summary.openOrders.map(
    (order) => `${order.orderNo} · ${statusLabel(order.status)}`,
  );
}

// "Earlier orders from this number: 2 delivered, 1 cancelled. Did not
// answer 3 times." Null for a first-time number.
export function pastOrdersText(summary: SamePhoneSummary): string | null {
  const parts: string[] = [];
  if (summary.delivered > 0) parts.push(`${summary.delivered} delivered`);
  if (summary.cancelled > 0) parts.push(`${summary.cancelled} cancelled`);
  const answered =
    summary.unresponsiveTimes > 0
      ? ` Did not answer ${times(summary.unresponsiveTimes)}.`
      : '';
  if (parts.length === 0 && !answered) return null;
  const orders =
    parts.length > 0
      ? `Earlier orders from this number: ${parts.join(', ')}.`
      : 'Other orders from this number:';
  return `${orders}${answered}`;
}

function times(count: number): string {
  return count === 1 ? 'once' : `${count} times`;
}

// The flag in the order list.
export function repeatBadgeText(otherOpenOrders: number): string | null {
  if (otherOpenOrders <= 0) return null;
  return otherOpenOrders === 1
    ? 'Same number: 1 other open order'
    : `Same number: ${otherOpenOrders} other open orders`;
}
