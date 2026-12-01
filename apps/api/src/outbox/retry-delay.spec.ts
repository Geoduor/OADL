import { BASE_DELAY_MS, MAX_DELAY_MS, retryDelayMs } from './retry-delay.js';

describe('retryDelayMs', () => {
  it('starts at the base delay and doubles', () => {
    expect(retryDelayMs(1)).toBe(BASE_DELAY_MS);
    expect(retryDelayMs(2)).toBe(BASE_DELAY_MS * 2);
    expect(retryDelayMs(3)).toBe(BASE_DELAY_MS * 4);
    expect(retryDelayMs(4)).toBe(BASE_DELAY_MS * 8);
  });

  it('never goes over the cap', () => {
    expect(retryDelayMs(8)).toBe(MAX_DELAY_MS);
    expect(retryDelayMs(50)).toBe(MAX_DELAY_MS);
    expect(retryDelayMs(1_000_000)).toBe(MAX_DELAY_MS);
  });

  it('treats a zero or negative count as the first retry', () => {
    expect(retryDelayMs(0)).toBe(BASE_DELAY_MS);
    expect(retryDelayMs(-3)).toBe(BASE_DELAY_MS);
  });
});
