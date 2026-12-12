import { rateText } from './campaigns.js';

describe('rateText', () => {
  it('shows a percentage, or a dash before any order has finished', () => {
    expect(rateText(67)).toBe('67%');
    expect(rateText(0)).toBe('0%');
    expect(rateText(null)).toBe('—');
  });
});
