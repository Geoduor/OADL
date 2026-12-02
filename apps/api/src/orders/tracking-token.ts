import { randomBytes } from 'node:crypto';

// The secret in a customer's tracking link (docs/OPEN_QUESTIONS.md D49, Q43).
// 16 random bytes from the operating system's secure generator, written as 22
// URL-safe characters: 128 bits, so a link cannot be guessed. The order number
// must never be used for this: its last four digits are random but only
// 10,000 of them exist per day.
export function generateTrackingToken(): string {
  return randomBytes(16).toString('base64url');
}

export const TRACKING_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export function isTrackingToken(value: string): boolean {
  return TRACKING_TOKEN_PATTERN.test(value);
}
