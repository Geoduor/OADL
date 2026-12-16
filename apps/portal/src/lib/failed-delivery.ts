import type { OrderStatus } from './types.js';

// The reasons an agent gives when a delivery fails, and what each leads to
// (D68). Display only: the server checks the same rules
// (apps/api/src/orders/failed-delivery.ts). Keep in step.

export type FailureReason =
  | 'NO_ANSWER'
  | 'PHONE_OFF'
  | 'ANOTHER_DAY'
  | 'NO_MONEY'
  | 'WRONG_LOCATION'
  | 'REFUSED'
  | 'CUSTOMER_CANCELLED'
  | 'OTHER';

export type ManagerReviewWhy =
  'TOO_MANY_TRIES' | 'TOO_MANY_DAYS' | 'AGENT_REASON';

export interface FailureOption {
  reason: FailureReason;
  // What the agent reads.
  label: string;
  // What happens next, shown under the choice.
  next: string;
  to: 'UNRESPONSIVE' | 'RESCHEDULED';
  needsNote: boolean;
}

export const FAILURE_OPTIONS: readonly FailureOption[] = [
  {
    reason: 'NO_ANSWER',
    label: 'Not picking up',
    next: 'Try again tomorrow.',
    to: 'UNRESPONSIVE',
    needsNote: false,
  },
  {
    reason: 'PHONE_OFF',
    label: 'Phone off',
    next: 'Try again tomorrow.',
    to: 'UNRESPONSIVE',
    needsNote: false,
  },
  {
    reason: 'ANOTHER_DAY',
    label: 'Asked for another day',
    next: 'Pick the day the customer gave.',
    to: 'RESCHEDULED',
    needsNote: false,
  },
  {
    reason: 'NO_MONEY',
    label: 'No money now',
    next: 'Pick the day the customer gave.',
    to: 'RESCHEDULED',
    needsNote: false,
  },
  {
    reason: 'WRONG_LOCATION',
    label: 'Wrong or unclear location, could not reach them',
    next: 'The manager will confirm the location.',
    to: 'UNRESPONSIVE',
    needsNote: false,
  },
  {
    reason: 'REFUSED',
    label: 'Refused the order',
    next: 'The manager will cancel it. Keep the stock.',
    to: 'UNRESPONSIVE',
    needsNote: false,
  },
  {
    reason: 'CUSTOMER_CANCELLED',
    label: 'Customer cancelled',
    next: 'The manager will cancel it. Keep the stock.',
    to: 'UNRESPONSIVE',
    needsNote: false,
  },
  {
    reason: 'OTHER',
    label: 'Something else',
    next: 'Write what happened. The manager decides.',
    to: 'UNRESPONSIVE',
    needsNote: true,
  },
];

// From UNRESPONSIVE the agent can only reschedule (or dispatch again).
export function failureOptionsFor(status: OrderStatus): FailureOption[] {
  if (status === 'ASSIGNED' || status === 'DISPATCHED') {
    return [...FAILURE_OPTIONS];
  }
  if (status === 'UNRESPONSIVE') {
    return FAILURE_OPTIONS.filter((option) => option.to === 'RESCHEDULED');
  }
  return [];
}

export function failureLabel(reason: string | null | undefined): string | null {
  if (!reason) return null;
  return (
    FAILURE_OPTIONS.find((option) => option.reason === reason)?.label ?? reason
  );
}

export function reviewWhyLabel(why: string | null | undefined): string {
  switch (why) {
    case 'TOO_MANY_TRIES':
      return '3 failed tries';
    case 'TOO_MANY_DAYS':
      return '7 days since the first try';
    case 'AGENT_REASON':
      return 'the agent asked you to decide';
    default:
      return 'waiting on you';
  }
}
