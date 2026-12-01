// How long to wait before the next try of an outbox item, by how many tries
// have failed so far: 30 s, 1 min, 2 min, 4 min ... capped at 1 hour.
//
// TODO(confirm): the numbers (and OUTBOX_MAX_ATTEMPTS in outbox.service.ts) are
// technical placeholders chosen by the assistant, not client rules. With
// 8 attempts an item gives up after about an hour. See Q38.
export const BASE_DELAY_MS = 30_000;
export const MAX_DELAY_MS = 60 * 60 * 1000;

export function retryDelayMs(failedAttempts: number): number {
  const n = Math.max(1, Math.floor(failedAttempts));
  // Cap the exponent first so a huge attempt count cannot overflow.
  const exponent = Math.min(n - 1, 20);
  return Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** exponent);
}
