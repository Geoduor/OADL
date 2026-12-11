import type { OrderSource, OrderStatus } from '../generated/prisma/client.js';

// Orders per ad (UTM tags saved on each storefront order, US-8), and how many
// of them ended in a delivery. Read-only. The point is to compare ads by
// delivered orders and cash collected, not by orders placed: with payment on
// delivery, an ad that brings many orders nobody accepts costs money.

export interface CampaignOrder {
  source: OrderSource;
  utmSource: string | null;
  utmCampaign: string | null;
  status: OrderStatus;
  totalKes: number;
  payments: { amountKes: number }[];
}

export interface CampaignRow {
  // How the group is named on screen: "facebook / black-friday", "No ad tag"
  // or "Entered by manager".
  key: string;
  utmSource: string | null;
  utmCampaign: string | null;
  manager: boolean;
  orders: number;
  delivered: number;
  cancelled: number;
  open: number;
  // Delivered out of orders that are finished (delivered or cancelled), in
  // whole percent; null while none is finished.
  deliveredRate: number | null;
  collectedKes: number;
}

const tag = (value: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

export function campaignReport(orders: CampaignOrder[]): CampaignRow[] {
  const rows = new Map<string, CampaignRow>();
  for (const order of orders) {
    const manager = order.source === 'MANAGER_CREATED';
    const utmSource = manager ? null : tag(order.utmSource);
    const utmCampaign = manager ? null : tag(order.utmCampaign);
    const key = manager
      ? 'Entered by manager'
      : utmSource || utmCampaign
        ? `${utmSource ?? '(no source)'} / ${utmCampaign ?? '(no campaign)'}`
        : 'No ad tag';
    const row = rows.get(key) ?? {
      key,
      utmSource,
      utmCampaign,
      manager,
      orders: 0,
      delivered: 0,
      cancelled: 0,
      open: 0,
      deliveredRate: null,
      collectedKes: 0,
    };
    row.orders += 1;
    if (order.status === 'DELIVERED') row.delivered += 1;
    else if (order.status === 'CANCELLED') row.cancelled += 1;
    else row.open += 1;
    row.collectedKes += order.payments.reduce((sum, p) => sum + p.amountKes, 0);
    rows.set(key, row);
  }
  for (const row of rows.values()) {
    const finished = row.delivered + row.cancelled;
    row.deliveredRate =
      finished === 0 ? null : Math.round((row.delivered / finished) * 100);
  }
  // Most orders first; ties by name so the order is stable.
  return [...rows.values()].sort(
    (a, b) => b.orders - a.orders || a.key.localeCompare(b.key),
  );
}
