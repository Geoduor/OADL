import {
  daysLimitPassed,
  FAILURE_REASONS,
  FAILURE_RULES,
  reviewAfterAgentFailure,
} from './failed-delivery.js';

const now = new Date('2026-12-16T10:00:00Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);

describe('failed-delivery rules (D68, D70)', () => {
  it('has a rule for every reason', () => {
    for (const reason of FAILURE_REASONS) {
      expect(FAILURE_RULES[reason]).toBeDefined();
    }
  });

  it('reschedules "another day" and "no money now", the rest are unresponsive', () => {
    expect(FAILURE_RULES.ANOTHER_DAY.to).toBe('RESCHEDULED');
    expect(FAILURE_RULES.NO_MONEY.to).toBe('RESCHEDULED');
    expect(FAILURE_RULES.NO_ANSWER.to).toBe('UNRESPONSIVE');
    expect(FAILURE_RULES.PHONE_OFF.to).toBe('UNRESPONSIVE');
  });

  it('lets the manager decide on location, refusal, cancellation and other', () => {
    const toManager = FAILURE_REASONS.filter((r) => FAILURE_RULES[r].toManager);
    expect(toManager.sort()).toEqual(
      ['CUSTOMER_CANCELLED', 'OTHER', 'REFUSED', 'WRONG_LOCATION'].sort(),
    );
    expect(FAILURE_RULES.OTHER.needsNote).toBe(true);
  });

  it('counts 7 full days from the first try', () => {
    expect(daysLimitPassed(null, now)).toBe(false);
    expect(daysLimitPassed(daysAgo(6.9), now)).toBe(false);
    expect(daysLimitPassed(daysAgo(7), now)).toBe(true);
  });

  const base = {
    reason: 'NO_ANSWER' as const,
    attemptCount: 1,
    firstAttemptAt: daysAgo(1),
    managerReviewedAt: null,
    now,
  };

  it('keeps an ordinary failure with the agent', () => {
    expect(reviewAfterAgentFailure(base)).toBeNull();
  });

  it('sends the order to the manager at the third failed try', () => {
    expect(reviewAfterAgentFailure({ ...base, attemptCount: 2 })).toBeNull();
    expect(reviewAfterAgentFailure({ ...base, attemptCount: 3 })).toBe(
      'TOO_MANY_TRIES',
    );
  });

  it('sends the order to the manager after 7 days, unless he already decided', () => {
    expect(
      reviewAfterAgentFailure({ ...base, firstAttemptAt: daysAgo(8) }),
    ).toBe('TOO_MANY_DAYS');
    expect(
      reviewAfterAgentFailure({
        ...base,
        firstAttemptAt: daysAgo(8),
        managerReviewedAt: daysAgo(1),
      }),
    ).toBeNull();
  });

  it('sends a reason the manager decides on to him', () => {
    expect(reviewAfterAgentFailure({ ...base, reason: 'REFUSED' })).toBe(
      'AGENT_REASON',
    );
  });
});
