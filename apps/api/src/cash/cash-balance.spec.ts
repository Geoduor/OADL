import {
  expenseDayAllowed,
  heldFromEarlierDays,
  parseCountFrom,
  previousDay,
  stillHeld,
} from './cash-balance.js';

describe('stillHeld', () => {
  it('is collected minus expenses minus sent', () => {
    expect(
      stillHeld({ collectedKes: 10_000, expensesKes: 500, sentKes: 9_000 }),
    ).toBe(500);
  });
});

describe('heldFromEarlierDays', () => {
  it('shows what earlier days left unsent', () => {
    expect(
      heldFromEarlierDays({ collectedKes: 8_000, expensesKes: 300 }, 7_000),
    ).toBe(700);
  });

  it('is cleared by a send made today', () => {
    expect(
      heldFromEarlierDays({ collectedKes: 8_000, expensesKes: 300 }, 7_700),
    ).toBe(0);
  });

  it('is never below zero when today has been sent too', () => {
    expect(
      heldFromEarlierDays({ collectedKes: 1_000, expensesKes: 0 }, 5_000),
    ).toBe(0);
  });
});

describe('expenseDayAllowed', () => {
  it('takes today and yesterday only', () => {
    expect(expenseDayAllowed('2027-01-05', '2027-01-05')).toBe(true);
    expect(expenseDayAllowed('2027-01-04', '2027-01-05')).toBe(true);
    expect(expenseDayAllowed('2027-01-03', '2027-01-05')).toBe(false);
    expect(expenseDayAllowed('2027-01-06', '2027-01-05')).toBe(false);
  });

  it('crosses a month and a year', () => {
    expect(previousDay('2027-03-01')).toBe('2027-02-28');
    expect(previousDay('2027-01-01')).toBe('2026-12-31');
  });
});

describe('parseCountFrom', () => {
  it.each([undefined, '', '  '])('is null when %j', (raw) => {
    expect(parseCountFrom(raw)).toBeNull();
  });

  it('reads a date', () => {
    expect(parseCountFrom(' 2027-01-04 ')).toBe('2027-01-04');
  });

  it('refuses anything else', () => {
    expect(() => parseCountFrom('4/1/2027')).toThrow(/not a date/);
  });
});
