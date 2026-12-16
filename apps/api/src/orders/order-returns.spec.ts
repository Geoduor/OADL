import { refundRoom, withinReturnWindow } from './order-returns.js';

describe('withinReturnWindow', () => {
  const delivered = new Date('2027-01-05T10:00:00Z');

  it('takes a report up to 48 hours after delivery', () => {
    expect(
      withinReturnWindow(delivered, new Date('2027-01-05T10:00:00Z')),
    ).toBe(true);
    expect(
      withinReturnWindow(delivered, new Date('2027-01-07T10:00:00Z')),
    ).toBe(true);
  });

  it('refuses a later report, or one before delivery', () => {
    expect(
      withinReturnWindow(delivered, new Date('2027-01-07T10:00:01Z')),
    ).toBe(false);
    expect(
      withinReturnWindow(delivered, new Date('2027-01-05T09:59:59Z')),
    ).toBe(false);
  });
});

describe('refundRoom', () => {
  it('is what was paid less earlier refunds', () => {
    expect(refundRoom(5500, 5500, 2000)).toBe(3500);
  });

  it('uses the order total when no payment was recorded', () => {
    expect(refundRoom(0, 3999, 0)).toBe(3999);
  });

  it('is never below zero', () => {
    expect(refundRoom(1000, 1000, 1500)).toBe(0);
  });
});
