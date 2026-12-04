import { parseTrustProxy } from './trust-proxy.js';

describe('parseTrustProxy', () => {
  it.each([undefined, '', '   '])('trusts no proxy when it is %j', (raw) => {
    expect(parseTrustProxy(raw)).toBeUndefined();
  });

  it.each([
    ['0', 0],
    ['1', 1],
    ['2', 2],
    [' 2 ', 2],
    ['10', 10],
  ])('reads %j as the hop count %d', (raw, expected) => {
    expect(parseTrustProxy(raw)).toBe(expected);
  });

  it.each(['loopback', 'uniquelocal', '10.0.0.0/8', 'loopback, 10.0.0.0/8'])(
    'passes the Express keyword or address list %j through',
    (raw) => {
      expect(parseTrustProxy(raw)).toBe(raw);
    },
  );

  it.each(['true', 'false', 'TRUE', 'False', ' true '])(
    'refuses %j with a clear message',
    (raw) => {
      expect(() => parseTrustProxy(raw)).toThrow(/not allowed/);
    },
  );

  it('does not turn a negative or decimal number into a hop count', () => {
    expect(parseTrustProxy('-1')).toBe('-1');
    expect(parseTrustProxy('1.5')).toBe('1.5');
  });
});
