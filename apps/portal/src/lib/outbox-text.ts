// Plain words for the manager's "Sync" screen. Types match the API's
// OutboxType enum (apps/api/prisma/schema.prisma).
const LABELS: Record<string, string> = {
  SHEET_UPSERT_ORDER: 'Google Sheet update',
  SMS_DISPATCH: 'SMS to customer',
};

export function outboxTypeLabel(type: string): string {
  return LABELS[type] ?? 'Background task';
}
