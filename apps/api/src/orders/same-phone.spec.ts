import { otherOpenCounts, summarizeSamePhone } from './same-phone.js';

describe('summarizeSamePhone', () => {
  it('reads delivered and cancelled counts and keeps the open orders', () => {
    const open = [
      {
        id: 'o2',
        orderNo: 'OADL-2',
        status: 'ASSIGNED' as const,
        createdAt: new Date('2026-12-10T08:00:00Z'),
      },
    ];
    expect(
      summarizeSamePhone(
        open,
        [
          { status: 'DELIVERED', count: 2 },
          { status: 'CANCELLED', count: 1 },
          { status: 'ASSIGNED', count: 1 },
        ],
        3,
      ),
    ).toEqual({
      openOrders: open,
      delivered: 2,
      cancelled: 1,
      unresponsiveTimes: 3,
    });
  });

  it('is all zeros for a first-time number', () => {
    expect(summarizeSamePhone([], [], 0)).toEqual({
      openOrders: [],
      delivered: 0,
      cancelled: 0,
      unresponsiveTimes: 0,
    });
  });
});

describe('otherOpenCounts', () => {
  it('counts other open orders with the same phone, never the order itself', () => {
    const listed = [
      { id: 'a', customerPhone: '+254700000001' },
      { id: 'b', customerPhone: '+254700000001' },
      { id: 'c', customerPhone: '+254700000002' },
    ];
    const open = [
      { id: 'a', customerPhone: '+254700000001' },
      { id: 'b', customerPhone: '+254700000001' },
      { id: 'x', customerPhone: '+254700000001' },
      { id: 'c', customerPhone: '+254700000002' },
    ];
    const counts = otherOpenCounts(listed, open);
    expect(counts.get('a')).toBe(2);
    expect(counts.get('b')).toBe(2);
    expect(counts.get('c')).toBe(0);
  });
});
