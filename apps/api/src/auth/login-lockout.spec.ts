import {
  LOCK_MS,
  MAX_FAILED_LOGINS,
  isLocked,
  lockedUntilAfterFailure,
  minutesLeft,
} from './login-lockout.js';

const NOW = new Date('2026-12-05T08:00:00.000Z');

describe('login lockout rules', () => {
  it('does not pause the account below the limit', () => {
    expect(lockedUntilAfterFailure(1, NOW)).toBeNull();
    expect(lockedUntilAfterFailure(MAX_FAILED_LOGINS - 1, NOW)).toBeNull();
  });

  it('pauses the account at the limit and beyond it', () => {
    const until = new Date(NOW.getTime() + LOCK_MS);
    expect(lockedUntilAfterFailure(MAX_FAILED_LOGINS, NOW)).toEqual(until);
    expect(lockedUntilAfterFailure(MAX_FAILED_LOGINS + 5, NOW)).toEqual(until);
  });

  it('is locked only while the pause lies in the future', () => {
    expect(isLocked(null, NOW)).toBe(false);
    expect(isLocked(new Date(NOW.getTime() + 1), NOW)).toBe(true);
    expect(isLocked(NOW, NOW)).toBe(false);
    expect(isLocked(new Date(NOW.getTime() - 1), NOW)).toBe(false);
  });

  it('rounds the minutes left up and never shows zero', () => {
    expect(minutesLeft(new Date(NOW.getTime() + LOCK_MS), NOW)).toBe(15);
    expect(minutesLeft(new Date(NOW.getTime() + 61_000), NOW)).toBe(2);
    expect(minutesLeft(new Date(NOW.getTime() + 1), NOW)).toBe(1);
  });
});
