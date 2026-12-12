import {
  openOrderLines,
  pastOrdersText,
  repeatBadgeText,
} from './same-phone.js';
import type { SamePhoneSummary } from './types.js';

const empty: SamePhoneSummary = {
  openOrders: [],
  delivered: 0,
  cancelled: 0,
  unresponsiveTimes: 0,
};

describe('openOrderLines', () => {
  it('names each other open order and its status', () => {
    expect(
      openOrderLines({
        ...empty,
        openOrders: [
          {
            id: 'o1',
            orderNo: 'OADL-0042',
            status: 'ASSIGNED',
            createdAt: '2026-12-10T08:00:00Z',
          },
        ],
      }),
    ).toEqual(['OADL-0042 · Assigned']);
  });
});

describe('pastOrdersText', () => {
  it('says nothing for a first-time number', () => {
    expect(pastOrdersText(empty)).toBeNull();
  });

  it('lists delivered, cancelled and missed calls', () => {
    expect(
      pastOrdersText({
        ...empty,
        delivered: 2,
        cancelled: 1,
        unresponsiveTimes: 3,
      }),
    ).toBe(
      'Earlier orders from this number: 2 delivered, 1 cancelled. Did not answer 3 times.',
    );
  });

  it('says "once" for a single missed call', () => {
    expect(pastOrdersText({ ...empty, unresponsiveTimes: 1 })).toBe(
      'Other orders from this number: Did not answer once.',
    );
  });
});

describe('repeatBadgeText', () => {
  it('shows only when another open order shares the number', () => {
    expect(repeatBadgeText(0)).toBeNull();
    expect(repeatBadgeText(1)).toBe('Same number: 1 other open order');
    expect(repeatBadgeText(3)).toBe('Same number: 3 other open orders');
  });
});
