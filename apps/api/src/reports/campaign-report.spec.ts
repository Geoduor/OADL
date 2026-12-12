import { campaignReport, type CampaignOrder } from './campaign-report.js';

const order = (over: Partial<CampaignOrder>): CampaignOrder => ({
  source: 'STOREFRONT',
  utmSource: 'facebook',
  utmCampaign: 'dec-ad',
  status: 'PLACED',
  totalKes: 3999,
  payments: [],
  ...over,
});

describe('campaignReport', () => {
  it('groups by source and campaign and counts outcomes', () => {
    const rows = campaignReport([
      order({ status: 'DELIVERED', payments: [{ amountKes: 3999 }] }),
      order({ status: 'DELIVERED', payments: [{ amountKes: 3500 }] }),
      order({ status: 'CANCELLED' }),
      order({ status: 'ASSIGNED' }),
      order({ utmCampaign: 'other-ad', status: 'CANCELLED' }),
    ]);
    expect(rows[0]).toEqual({
      key: 'facebook / dec-ad',
      utmSource: 'facebook',
      utmCampaign: 'dec-ad',
      manager: false,
      orders: 4,
      delivered: 2,
      cancelled: 1,
      open: 1,
      // 2 delivered of 3 finished; the open order is not counted.
      deliveredRate: 67,
      collectedKes: 7499,
    });
    expect(rows[1]).toMatchObject({
      key: 'facebook / other-ad',
      deliveredRate: 0,
    });
  });

  it('keeps untagged and manager-entered orders apart', () => {
    const rows = campaignReport([
      order({ utmSource: null, utmCampaign: null }),
      order({ utmSource: '  ', utmCampaign: '' }),
      order({ source: 'MANAGER_CREATED', utmSource: 'x', utmCampaign: 'y' }),
      order({ utmSource: 'facebook', utmCampaign: null }),
    ]);
    expect(rows.map((row) => [row.key, row.orders])).toEqual([
      ['No ad tag', 2],
      ['Entered by manager', 1],
      ['facebook / (no campaign)', 1],
    ]);
    expect(rows.find((row) => row.manager)?.utmSource).toBeNull();
  });

  it('has no rate while nothing is finished', () => {
    expect(campaignReport([order({ status: 'DISPATCHED' })])[0]).toMatchObject({
      deliveredRate: null,
      open: 1,
    });
  });

  it('is empty without orders', () => {
    expect(campaignReport([])).toEqual([]);
  });
});
