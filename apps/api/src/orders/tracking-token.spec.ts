import { generateTrackingToken, isTrackingToken } from './tracking-token.js';

describe('tracking token', () => {
  it('is 22 URL-safe characters', () => {
    for (let i = 0; i < 50; i++) {
      const token = generateTrackingToken();
      expect(token).toHaveLength(22);
      expect(isTrackingToken(token)).toBe(true);
    }
  });

  it('is different every time', () => {
    const tokens = new Set(
      Array.from({ length: 1000 }, () => generateTrackingToken()),
    );
    expect(tokens.size).toBe(1000);
  });

  it('rejects anything that is not a token', () => {
    expect(isTrackingToken('')).toBe(false);
    expect(isTrackingToken('OADL-261202-0001')).toBe(false);
    expect(isTrackingToken('a'.repeat(21))).toBe(false);
    expect(isTrackingToken('a'.repeat(23))).toBe(false);
    expect(isTrackingToken(`${'a'.repeat(21)}/`)).toBe(false);
    expect(isTrackingToken(`${'a'.repeat(21)}\n`)).toBe(false);
  });
});
