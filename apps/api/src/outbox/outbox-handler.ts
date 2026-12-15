export type OutboxTypeName = 'SHEET_UPSERT_ORDER' | 'SMS_DISPATCH';

export interface OutboxJob {
  id: string;
  type: OutboxTypeName;
  orderId: string;
  // Never holds a customer's name, phone or address (AGENTS.md section 6).
  // A handler reads the order's current state from the database instead.
  payload: unknown;
  // 1 on the first try.
  attempt: number;
  // The worker's clock for this run. A handler that looks back in time (the
  // SMS limit per phone number, D65) measures from this, not from new Date().
  now: Date;
}

// One handler per type (for example the Google Sheet writer or the SMS
// sender). Delivery is at least once, so `handle` must be idempotent: running
// it twice for the same item must leave the same result.
//
// Throw to ask for a retry. Throw PermanentOutboxError when retrying cannot
// help (for example the order no longer exists). Keep error messages free of
// personal data: they are stored in `lastError`.
export interface OutboxHandler {
  readonly type: OutboxTypeName;
  handle(job: OutboxJob): Promise<void>;
}

export class PermanentOutboxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PermanentOutboxError';
  }
}
