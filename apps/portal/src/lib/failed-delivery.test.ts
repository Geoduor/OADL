import {
  FAILURE_OPTIONS,
  failureLabel,
  failureOptionsFor,
  reviewWhyLabel,
} from './failed-delivery.js';

describe('failed-delivery reasons (D68)', () => {
  it('offers every reason before and during a delivery trip', () => {
    expect(failureOptionsFor('ASSIGNED')).toHaveLength(FAILURE_OPTIONS.length);
    expect(failureOptionsFor('DISPATCHED')).toHaveLength(
      FAILURE_OPTIONS.length,
    );
  });

  it('offers only reschedule reasons on an unresponsive order', () => {
    const options = failureOptionsFor('UNRESPONSIVE');
    expect(options.map((o) => o.reason).sort()).toEqual(
      ['ANOTHER_DAY', 'NO_MONEY'].sort(),
    );
    expect(options.every((o) => o.to === 'RESCHEDULED')).toBe(true);
  });

  it('offers nothing on other statuses', () => {
    for (const status of ['RESCHEDULED', 'DELIVERED', 'CANCELLED'] as const) {
      expect(failureOptionsFor(status)).toEqual([]);
    }
  });

  it('asks for a note only for "something else"', () => {
    expect(
      FAILURE_OPTIONS.filter((o) => o.needsNote).map((o) => o.reason),
    ).toEqual(['OTHER']);
  });

  it('labels reasons and review causes in plain words', () => {
    expect(failureLabel('NO_MONEY')).toBe('No money now');
    expect(failureLabel(null)).toBeNull();
    expect(reviewWhyLabel('TOO_MANY_TRIES')).toBe('3 failed tries');
  });
});
