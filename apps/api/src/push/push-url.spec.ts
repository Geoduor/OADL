import { pushUrl } from './push-url.js';

describe('pushUrl', () => {
  it('opens the order for its role', () => {
    expect(pushUrl('MANAGER', 'ORDER_PLACED', 'o1')).toBe('/manager/orders/o1');
    expect(pushUrl('AGENT', 'ORDER_ASSIGNED', 'o1')).toBe('/agent/orders/o1');
  });

  it('does not link an agent to an order taken off them', () => {
    expect(pushUrl('AGENT', 'ORDER_RELEASED', 'o1')).toBe('/notifications');
  });

  it('opens the Stock page for a stock alert', () => {
    expect(pushUrl('MANAGER', 'STOCK_SHORT', null)).toBe('/manager/stock');
    expect(pushUrl('AGENT', 'STOCK_SHORT', null)).toBe('/notifications');
  });
});
