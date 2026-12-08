import { outboxTypeLabel } from './outbox-text.js';

describe('outboxTypeLabel', () => {
  it('names the known task types', () => {
    expect(outboxTypeLabel('SHEET_UPSERT_ORDER')).toBe('Google Sheet update');
    expect(outboxTypeLabel('SMS_DISPATCH')).toBe('SMS to customer');
  });

  it('falls back to a plain label for a type added later', () => {
    expect(outboxTypeLabel('SOMETHING_NEW')).toBe('Background task');
  });
});
