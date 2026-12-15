// Login lockout (D50). After MAX_FAILED_LOGINS wrong passwords in a row the
// account is paused for LOCK_MS. A correct password resets the count, and so
// does the start of a pause, so after a pause ends the account gets the full
// number of tries again. Sign-in also needs a bot check, so keeping someone
// locked out takes MAX_FAILED_LOGINS solved checks per pause, not one script.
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
