import { nairobiDayStart, nairobiToday } from './nairobi.js';

// Kenya is UTC+03:00 all year, so a Nairobi day starts at 21:00 UTC the day
// before. These tests pin that, because the "new date cannot be in the past"
// rule and the history ranges depend on it.
describe('Nairobi calendar day', () => {
  it('starts at 21:00 UTC on the previous day', () => {
    expect(nairobiDayStart('2026-12-06').toISOString()).toBe(
      '2026-12-05T21:00:00.000Z',
    );
    expect(nairobiDayStart('2026-01-01').toISOString()).toBe(
      '2025-12-31T21:00:00.000Z',
    );
  });

  it('changes date exactly at 21:00 UTC', () => {
    expect(nairobiToday(new Date('2026-12-05T20:59:59.999Z'))).toBe(
      '2026-12-05',
    );
    expect(nairobiToday(new Date('2026-12-05T21:00:00.000Z'))).toBe(
      '2026-12-06',
    );
  });

  it('rolls over a year end and a leap day', () => {
    expect(nairobiToday(new Date('2026-12-31T21:00:00.000Z'))).toBe(
      '2027-01-01',
    );
    expect(nairobiToday(new Date('2028-02-28T21:00:00.000Z'))).toBe(
      '2028-02-29',
    );
  });

  it('agrees with the day start: the first instant of a day is that day', () => {
    for (const date of ['2026-03-01', '2026-06-15', '2028-02-29']) {
      expect(nairobiToday(nairobiDayStart(date))).toBe(date);
      expect(
        nairobiToday(new Date(nairobiDayStart(date).getTime() - 1)),
      ).not.toBe(date);
    }
  });

  it('uses the current time when none is given', () => {
    expect(nairobiToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
