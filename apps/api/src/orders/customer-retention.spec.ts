import {
  agentAccessSince,
  agentAccessUntil,
  removalCutoff,
} from './customer-retention.js';

describe('customer retention (D66)', () => {
  const now = new Date('2027-03-10T12:00:00Z');

  it('keeps a delivered order open to its agent for 7 days', () => {
    expect(agentAccessSince(now).toISOString()).toBe(
      '2027-03-03T12:00:00.000Z',
    );
    expect(
      agentAccessUntil(new Date('2027-03-03T12:00:00Z')).toISOString(),
    ).toBe('2027-03-10T12:00:00.000Z');
  });

  it('removes customer details 2 years after the last order', () => {
    expect(removalCutoff(now).toISOString()).toBe('2025-03-10T12:00:00.000Z');
  });

  it('handles 29 February', () => {
    expect(removalCutoff(new Date('2028-02-29T00:00:00Z')).toISOString()).toBe(
      '2026-03-01T00:00:00.000Z',
    );
  });
});
