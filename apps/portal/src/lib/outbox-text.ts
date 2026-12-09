// Plain words for the manager's "Sync" screen. Types match the API's
// OutboxType enum (apps/api/prisma/schema.prisma).
const LABELS: Record<string, string> = {
  SHEET_UPSERT_ORDER: 'Google Sheet update',
  // One type for every SMS: to the customer (received, dispatched,
  // delivered) and to the agent (assigned). The list does not say which.
  SMS_DISPATCH: 'SMS',
};

export function outboxTypeLabel(type: string): string {
  return LABELS[type] ?? 'Background task';
}
