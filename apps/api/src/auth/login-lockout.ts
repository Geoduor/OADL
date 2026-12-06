// Login lockout (D50). After MAX_FAILED_LOGINS wrong passwords in a row the
// account is paused for LOCK_MS. A correct password resets the count. The
// count is not reset when a pause ends, so after a pause one more wrong
// password pauses the account again (one guess per pause, not ten).
// TODO(confirm): both numbers are technical defaults, not client rules.
export const MAX_FAILED_LOGINS = 10;
export const LOCK_MS = 15 * 60 * 1000;

export function isLocked(lockedUntil: Date | null, now: Date): boolean {
  return lockedUntil !== null && lockedUntil.getTime() > now.getTime();
}

// The pause to set after a wrong password, given the new failure count.
// Null while the account is still under the limit.
export function lockedUntilAfterFailure(
  failedCount: number,
  now: Date,
): Date | null {
  return failedCount >= MAX_FAILED_LOGINS
    ? new Date(now.getTime() + LOCK_MS)
    : null;
}

// Whole minutes left, rounded up, for the message shown to the person.
export function minutesLeft(lockedUntil: Date, now: Date): number {
  return Math.max(
    1,
    Math.ceil((lockedUntil.getTime() - now.getTime()) / 60_000),
  );
}
