// Failed deliveries (D68) and when an order goes to the manager (D70). Pure:
// no database, so the rules are easy to test. OrderStatusService and the
// review sweep apply them.

export const FAILURE_REASONS = [
  'NO_ANSWER',
  'PHONE_OFF',
  'ANOTHER_DAY',
  'NO_MONEY',
  'WRONG_LOCATION',
  'REFUSED',
  'CUSTOMER_CANCELLED',
  'OTHER',
] as const;

export type FailureReasonName = (typeof FAILURE_REASONS)[number];

export type ManagerReviewWhy =
  'TOO_MANY_TRIES' | 'TOO_MANY_DAYS' | 'AGENT_REASON';

interface FailureRule {
  // The status the order moves to when the agent gives this reason.
  to: 'UNRESPONSIVE' | 'RESCHEDULED';
  // The manager decides the next step (D68).
  toManager: boolean;
  // A written note is required.
  needsNote: boolean;
}

// D68 (developer's decision 2026-12-15):
// - not picking up, phone off: Unresponsive, the agent tries again the next day;
// - asked for another day, no money now: Rescheduled to the customer's date;
// - wrong or unclear location: the agent calls; when that fails (which is
//   when the agent reports it) the manager confirms and reschedules;
// - refused or cancelled: Cancelled, stock back to the agent. Agents cannot
//   cancel (only the manager can, docs/ORDER_LIFECYCLE.md), so the order goes
//   to the manager to cancel. TODO(confirm): should the agent's report cancel
//   the order at once instead? Asked of the developer 2026-12-16;
// - other: the manager decides from the agent's note.
export const FAILURE_RULES: Record<FailureReasonName, FailureRule> = {
  NO_ANSWER: { to: 'UNRESPONSIVE', toManager: false, needsNote: false },
  PHONE_OFF: { to: 'UNRESPONSIVE', toManager: false, needsNote: false },
  ANOTHER_DAY: { to: 'RESCHEDULED', toManager: false, needsNote: false },
  NO_MONEY: { to: 'RESCHEDULED', toManager: false, needsNote: false },
  WRONG_LOCATION: { to: 'UNRESPONSIVE', toManager: true, needsNote: false },
  REFUSED: { to: 'UNRESPONSIVE', toManager: true, needsNote: false },
  CUSTOMER_CANCELLED: { to: 'UNRESPONSIVE', toManager: true, needsNote: false },
  OTHER: { to: 'UNRESPONSIVE', toManager: true, needsNote: true },
};

// D70: after 3 failed tries or 7 days from the first try, whichever comes
// first, the order goes to the manager.
export const MAX_FAILED_TRIES = 3;
export const MAX_DAYS_FROM_FIRST_TRY = 7;
const DAY_MS = 86_400_000;

// The statuses in which an agent is still trying. A delivered or cancelled
// order is finished; an order with no agent is already the manager's.
export const TRYING_STATUSES = [
  'ASSIGNED',
  'DISPATCHED',
  'UNRESPONSIVE',
  'RESCHEDULED',
] as const;

// The moves that count as a try: the first one starts the 7-day clock.
export function startsTry(to: string): boolean {
  return to === 'DISPATCHED' || to === 'UNRESPONSIVE' || to === 'RESCHEDULED';
}

export function daysLimitPassed(
  firstAttemptAt: Date | null,
  now: Date,
): boolean {
  return (
    firstAttemptAt !== null &&
    now.getTime() - firstAttemptAt.getTime() >= MAX_DAYS_FROM_FIRST_TRY * DAY_MS
  );
}

// The moment before which a first try is 7 or more days old.
export function daysLimitCutoff(now: Date): Date {
  return new Date(now.getTime() - MAX_DAYS_FROM_FIRST_TRY * DAY_MS);
}

// Why an agent's failed delivery sends the order to the manager, or null.
// `attemptCount` is the count after this change. The 7-day rule is checked
// here too only while the manager has not looked at the order yet.
export function reviewAfterAgentFailure(input: {
  reason: FailureReasonName;
  attemptCount: number;
  firstAttemptAt: Date | null;
  managerReviewedAt: Date | null;
  now: Date;
}): ManagerReviewWhy | null {
  if (input.attemptCount >= MAX_FAILED_TRIES) return 'TOO_MANY_TRIES';
  if (
    input.managerReviewedAt === null &&
    daysLimitPassed(input.firstAttemptAt, input.now)
  ) {
    return 'TOO_MANY_DAYS';
  }
  if (FAILURE_RULES[input.reason].toManager) return 'AGENT_REASON';
  return null;
}
