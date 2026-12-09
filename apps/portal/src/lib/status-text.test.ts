import { methodLabel, statusLabel } from './status-text.js';
import { ORDER_STATUSES } from './types.js';

describe('statusLabel', () => {
  it('gives every status a word, never the raw code', () => {
    for (const status of ORDER_STATUSES) {
      const label = statusLabel(status);
      expect(label).not.toBe(status);
      expect(label[0]).toBe(label[0]?.toUpperCase());
    }
  });

  it('falls back to the code for an unknown status', () => {
    expect(statusLabel('SOMETHING_NEW')).toBe('SOMETHING_NEW');
  });
});

describe('methodLabel', () => {
  it('names the payment methods', () => {
    expect(methodLabel('CASH')).toBe('Cash');
    expect(methodLabel('MPESA')).toBe('M-Pesa');
  });
});
