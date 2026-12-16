// D69 cash hand-over: what an agent still holds. Customers pay the agent in
// cash or by M-Pesa to the agent's own account (D34), so both count as money
// the agent holds until they send it on.

export interface CashTotals {
  collectedKes: number;
  expensesKes: number;
  sentKes: number;
}

// Collected minus expenses minus sent. Sent counts as soon as the agent
// records it; the manager's confirmation is shown separately.
export function stillHeld(totals: CashTotals): number {
  return totals.collectedKes - totals.expensesKes - totals.sentKes;
}

// Money from earlier days that has not been sent. Everything sent so far
// counts against the oldest money first, so sending in the morning clears
// yesterday's balance. Never below zero.
export function heldFromEarlierDays(
  beforeToday: { collectedKes: number; expensesKes: number },
  sentKes: number,
): number {
  return Math.max(
    0,
    beforeToday.collectedKes - beforeToday.expensesKes - sentKes,
  );
}

// The day an expense is for: today, or yesterday for a late evening record.
export function expenseDayAllowed(spentOn: string, today: string): boolean {
  return spentOn === today || spentOn === previousDay(today);
}

export function previousDay(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

// CASH_COUNT_FROM (YYYY-MM-DD, a Nairobi day): payments, expenses and
// hand-overs before it are left out, so money handled before cash tracking
// started does not show as still held. Not set: everything counts.
// TODO(confirm): the day to start counting on the live system.
export function parseCountFrom(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
    throw new Error(`CASH_COUNT_FROM=${value} is not a date like 2027-01-04`);
  }
  return value;
}
