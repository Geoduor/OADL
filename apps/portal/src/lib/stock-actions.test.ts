import {
  STOCK_ACTIONS,
  movementLabel,
  shortReason,
  shortRows,
  stockBody,
} from './stock-actions.js';

const [issue, , adjust] = STOCK_ACTIONS;
const base = { agentUserId: 'u1', productId: 'p1', quantity: '5', note: '' };

describe('stockBody', () => {
  it('builds an issue request without a note', () => {
    expect(stockBody(issue!, base)).toEqual({
      agentUserId: 'u1',
      productId: 'p1',
      quantity: 5,
    });
  });

  it('refuses zero, decimals and negatives for issue', () => {
    expect(stockBody(issue!, { ...base, quantity: '0' })).toBeNull();
    expect(stockBody(issue!, { ...base, quantity: '1.5' })).toBeNull();
    expect(stockBody(issue!, { ...base, quantity: '-2' })).toBeNull();
    expect(stockBody(issue!, { ...base, quantity: '' })).toBeNull();
  });

  it('allows a negative correction but only with a reason', () => {
    expect(stockBody(adjust!, { ...base, quantity: '-2' })).toBeNull();
    expect(
      stockBody(adjust!, { ...base, quantity: '-2', note: 'damaged' }),
    ).toEqual({
      agentUserId: 'u1',
      productId: 'p1',
      quantity: -2,
      reason: 'damaged',
    });
  });
});

describe('movementLabel', () => {
  it('uses plain words', () => {
    expect(movementLabel('RETURN_TO_STORE')).toBe('Returned');
  });
});

describe('shortRows', () => {
  const row = (productId: string, onHand: number, reserved: number) => ({
    productId,
    productName: `Product ${productId}`,
    onHand,
    reserved,
    available: onHand - reserved,
    needsAttention: onHand < 0,
  });

  it('lists agents short of a product, most short first', () => {
    expect(
      shortRows([
        {
          agentUserId: 'u1',
          agentName: 'Akinyi',
          active: true,
          products: [row('p', 2, 3), row('q', 5, 5)],
        },
        {
          agentUserId: 'u2',
          agentName: 'Baraka',
          active: true,
          products: [row('p', -1, 2)],
        },
      ]),
    ).toEqual([
      {
        key: 'u2:p',
        agentName: 'Baraka',
        productName: 'Product p',
        short: 3,
        onHand: -1,
        reserved: 2,
      },
      {
        key: 'u1:p',
        agentName: 'Akinyi',
        productName: 'Product p',
        short: 1,
        onHand: 2,
        reserved: 3,
      },
    ]);
  });

  it('is empty when every agent has enough', () => {
    expect(
      shortRows([
        {
          agentUserId: 'u1',
          agentName: 'A',
          active: true,
          products: [row('p', 3, 3)],
        },
      ]),
    ).toEqual([]);
  });
});

describe('shortReason', () => {
  it('blames open orders when the count is fine', () => {
    expect(shortReason({ onHand: 2, reserved: 3 })).toBe(
      'holds 2, open orders need 3',
    );
  });

  it('blames the count when it is below zero and nothing is reserved', () => {
    expect(shortReason({ onHand: -1, reserved: 0 })).toBe(
      'count is -1: more delivered than recorded',
    );
  });

  it('names both when the count is below zero and orders wait', () => {
    expect(shortReason({ onHand: -1, reserved: 2 })).toBe(
      'open orders need 2, and the count is -1: more delivered than recorded',
    );
  });
});
