import { ApiError } from './api.js';
import { friendlyActionError } from './errors.js';
import { formatKes } from './format.js';
import type { ReturnOutcome, ReturnReason } from './types.js';

// D67: returns after delivery, only for a damaged, wrong or expired product
// reported within 48 hours.
export const RETURN_WINDOW_HOURS = 48;

export const RETURN_REASONS: { value: ReturnReason; label: string }[] = [
  { value: 'DAMAGED', label: 'Damaged' },
  { value: 'WRONG_PRODUCT', label: 'Wrong product' },
  { value: 'EXPIRED', label: 'Expired' },
];

export const RETURN_OUTCOMES: { value: ReturnOutcome; label: string }[] = [
  { value: 'REPLACEMENT', label: 'Replacement' },
  { value: 'REFUND', label: 'M-Pesa refund' },
];

export function returnReasonLabel(reason: ReturnReason): string {
  return (
    RETURN_REASONS.find((entry) => entry.value === reason)?.label ?? reason
  );
}

export function returnOutcomeLabel(outcome: ReturnOutcome): string {
  return (
    RETURN_OUTCOMES.find((entry) => entry.value === outcome)?.label ?? outcome
  );
}

// When the customer's 48 hours end, or null when the order is not delivered.
export function returnWindowEnds(deliveredAt: string | null): Date | null {
  if (!deliveredAt) return null;
  return new Date(
    new Date(deliveredAt).getTime() + RETURN_WINDOW_HOURS * 3_600_000,
  );
}

// The API refusals worth putting in the manager's words.
export function returnError(caught: unknown): string {
  if (
    caught instanceof ApiError &&
    typeof caught.body === 'object' &&
    caught.body !== null
  ) {
    const body = caught.body as { code?: unknown; maxKes?: unknown };
    if (body.code === 'RETURN_WINDOW_PASSED') {
      return 'The customer reported this more than 48 hours after delivery. If they reported it in time, set when they reported it.';
    }
    if (body.code === 'REFUND_TOO_BIG' && typeof body.maxKes === 'number') {
      return `The refund is more than the customer paid. The most left to refund is ${formatKes(body.maxKes)}.`;
    }
  }
  if (caught instanceof ApiError && caught.status === 409) {
    return 'Only a delivered order can have a return.';
  }
  return friendlyActionError(caught);
}
