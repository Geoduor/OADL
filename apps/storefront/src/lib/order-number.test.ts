import { describe, expect, it } from 'vitest';
import { isOrderNo } from './order-number';

describe('isOrderNo', () => {
  it('accepts the real order number format', () => {
    expect(isOrderNo('OADL-261216-0042')).toBe(true);
  });

  it('refuses any other text', () => {
    for (const value of [
      'SEND-MPESA-TO-0712345678',
      'oadl-261216-0042',
      'OADL-261216-42',
      'OADL-2612160-0042',
      'OADL-261216-0042-X',
      ' OADL-261216-0042',
      '',
    ]) {
      expect(isOrderNo(value)).toBe(false);
    }
  });
});
