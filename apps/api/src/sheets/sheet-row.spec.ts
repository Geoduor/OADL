import {
  buildSheetRow,
  dateOnly,
  localPhone,
  nairobiDateTime,
  type SheetOrderFacts,
} from './sheet-row.js';

const order: SheetOrderFacts = {
  orderNo: 'OADL-1001',
  scheduledDate: null,
  customerName: 'Test Customer',
  customerPhone: '+254700000001',
  items: [
    { name: 'PROSTGUARD', quantity: 2 },
    { name: 'OTHER', quantity: 1 },
  ],
  totalKes: 9499,
  countyName: 'Nairobi',
  location: 'Test estate',
};

// 2026-12-09 09:05 UTC is 12:05 in Nairobi (UTC+3, no daylight saving).
const NOW = new Date('2026-12-09T09:05:00Z');

describe('buildSheetRow', () => {
  it('fills columns A to I in the documented order', () => {
    expect(buildSheetRow(order, 'ASSIGNED', NOW)).toEqual([
      'OADL-1001',
      'ASSIGNED',
      '',
      'Test Customer',
      '0700000001',
      '2 PROSTGUARD + 1 OTHER',
      9499,
      'Nairobi, Test estate',
      '09/12/2026 12:05',
    ]);
  });

  it('writes the scheduled date when there is one', () => {
    const row = buildSheetRow(
      { ...order, scheduledDate: new Date('2026-12-24T00:00:00Z') },
      'RESCHEDULED',
      NOW,
    );
    expect(row[2]).toBe('24/12/2026');
  });

  it('writes REASSIGNED for the previous agent', () => {
    expect(buildSheetRow(order, 'REASSIGNED', NOW)[1]).toBe('REASSIGNED');
  });

  it('keeps every value that must stay text as a string', () => {
    const row = buildSheetRow(
      { ...order, scheduledDate: new Date('2026-01-02T00:00:00Z') },
      'ASSIGNED',
      NOW,
    );
    for (const column of [0, 2, 4, 8]) {
      expect(typeof row[column]).toBe('string');
    }
    expect(typeof row[6]).toBe('number');
  });
});

describe('localPhone', () => {
  it('turns +254 numbers into the local 0 form', () => {
    expect(localPhone('+254712345678')).toBe('0712345678');
    expect(localPhone('+254112345678')).toBe('0112345678');
  });

  it('leaves anything else unchanged', () => {
    expect(localPhone('+441234567890')).toBe('+441234567890');
  });
});

describe('dates', () => {
  it('reads a date-only value without shifting the day', () => {
    expect(dateOnly(new Date('2026-03-01T00:00:00Z'))).toBe('01/03/2026');
  });

  it('shows the time in Nairobi, 24-hour', () => {
    expect(nairobiDateTime(new Date('2026-12-31T21:30:00Z'))).toBe(
      '01/01/2027 00:30',
    );
  });
});
