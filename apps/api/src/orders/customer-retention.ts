// D66 customer data retention (Geofry's decision, 2026-12-15).
//
// - An agent sees a customer's name, phone and location while the order is
//   with them, and for 7 days after they delivered it. Access still ends at
//   once on reassignment or cancellation.
// - A customer's name, phone and location are removed 2 years after their
//   last order (scripts/remove-old-customer-details.ts, run by hand).
// - Order records (number, items, amounts, dates) are kept 5 years.
//   TODO(confirm): removing order records after 5 years is not built; no
//   order is that old yet.

const DAY_MS = 86_400_000;

export const AGENT_DAYS_AFTER_DELIVERY = 7;
export const CUSTOMER_DETAILS_YEARS = 2;

// What a removed order shows instead of the customer's details.
export const REMOVED_NAME = 'Removed';
export const REMOVED_PHONE = '';
export const REMOVED_LOCATION = 'Removed';

// Orders delivered at or after this instant are still open to their agent.
export function agentAccessSince(now: Date): Date {
  return new Date(now.getTime() - AGENT_DAYS_AFTER_DELIVERY * DAY_MS);
}

// Until when an agent may open a delivered order.
export function agentAccessUntil(deliveredAt: Date): Date {
  return new Date(deliveredAt.getTime() + AGENT_DAYS_AFTER_DELIVERY * DAY_MS);
}

// A customer whose last order is older than this has their details removed.
export function removalCutoff(now: Date): Date {
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - CUSTOMER_DETAILS_YEARS);
  return cutoff;
}
