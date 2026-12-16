import { ApiError } from './api.js';
import {
  returnError,
  returnOutcomeLabel,
  returnReasonLabel,
  returnWindowEnds,
} from './returns.js';

describe('returns', () => {
  it('labels reasons and outcomes', () => {
    expect(returnReasonLabel('WRONG_PRODUCT')).toBe('Wrong product');
    expect(returnOutcomeLabel('REFUND')).toBe('M-Pesa refund');
  });

  it('ends the window 48 hours after delivery', () => {
    expect(returnWindowEnds('2027-01-05T10:00:00.000Z')?.toISOString()).toBe(
      '2027-01-07T10:00:00.000Z',
    );
    expect(returnWindowEnds(null)).toBeNull();
  });

  it('explains the refusals', () => {
    expect(
      returnError(new ApiError(400, 'x', { code: 'RETURN_WINDOW_PASSED' })),
    ).toMatch(/48 hours/);
    expect(
      returnError(
        new ApiError(400, 'x', { code: 'REFUND_TOO_BIG', maxKes: 2500 }),
      ),
    ).toMatch(/KES 2,500/);
    expect(returnError(new ApiError(409, 'x', {}))).toMatch(/delivered order/);
  });
});
