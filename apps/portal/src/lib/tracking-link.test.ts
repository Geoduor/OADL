import { describe, expect, it } from 'vitest';
import { trackingLink } from './tracking-link.js';

const token = 'abcdefghijklmnopqrstuv';

describe('trackingLink', () => {
  it('joins the storefront address and the token', () => {
    expect(trackingLink('https://oadl.co.ke', token)).toBe(
      `https://oadl.co.ke/track/${token}`,
    );
  });

  it('ignores a trailing slash', () => {
    expect(trackingLink('https://oadl.co.ke/', token)).toBe(
      `https://oadl.co.ke/track/${token}`,
    );
  });

  it('is null when the address is missing or not a plain address', () => {
    expect(trackingLink(undefined, token)).toBeNull();
    expect(trackingLink('', token)).toBeNull();
    expect(trackingLink('oadl.co.ke', token)).toBeNull();
    expect(trackingLink('https://oadl.co.ke/shop', token)).toBeNull();
  });

  it('is null when the order has no valid token', () => {
    expect(trackingLink('https://oadl.co.ke', null)).toBeNull();
    expect(trackingLink('https://oadl.co.ke', 'short')).toBeNull();
  });
});
