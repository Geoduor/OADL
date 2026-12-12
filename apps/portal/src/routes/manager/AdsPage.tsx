import { useEffect, useState } from 'react';
import { api } from '../../lib/api.js';
import { rateText } from '../../lib/campaigns.js';
import { formatKes, nairobiDate } from '../../lib/format.js';
import type { CampaignReport } from '../../lib/types.js';

// Manager: orders per ad, by the ad tags saved on each storefront order
// (US-8), and how many of them were delivered. With payment on delivery an
// ad is only as good as the orders customers accept, so the delivered count
// and the cash collected matter more than the orders placed.
export function AdsPage() {
  const [from, setFrom] = useState(() => nairobiDate(new Date(), 29));
  const [to, setTo] = useState(() => nairobiDate());
  const [data, setData] = useState<CampaignReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    const query = new URLSearchParams();
    if (from) query.set('from', from);
    if (to) query.set('to', to);
    api<CampaignReport>(`/manager/reports/campaigns?${query.toString()}`)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(
            caught instanceof Error ? caught.message : 'Could not load report',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [from, to]);

  function preset(daysBack: number) {
    setFrom(nairobiDate(new Date(), daysBack));
    setTo(nairobiDate());
  }

  return (
    <section>
      <h1>Orders by ad</h1>
      <p className="page-intro">
        Orders placed in these dates, grouped by the ad they came from, and how
        many were delivered. Delivered rate counts finished orders only
        (delivered or cancelled); open orders are still on their way.
      </p>

      <div className="actions wrap">
        <button type="button" className="secondary" onClick={() => preset(6)}>
          Last 7 days
        </button>
        <button type="button" className="secondary" onClick={() => preset(29)}>
          Last 30 days
        </button>
        <button type="button" className="secondary" onClick={() => preset(89)}>
          Last 90 days
        </button>
      </div>
      <div className="actions wrap">
        <label className="inline-row">
          From
          <input
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label className="inline-row">
          To
          <input
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p className="status">Loading…</p>}
      {data && data.rows.length === 0 && (
        <p className="muted">No orders placed in these dates.</p>
      )}
      {data && data.rows.length > 0 && (
        <>
          <ul className="list md:hidden">
            {data.rows.map((row) => (
              <li key={row.key} className="item">
                <div className="flex items-baseline justify-between gap-3">
                  <strong className="break-all">{row.key}</strong>
                  <span className="whitespace-nowrap">
                    <strong className="text-lg">
                      {rateText(row.deliveredRate)}
                    </strong>
                    {row.deliveredRate !== null && (
                      <span className="text-sm text-grey-600"> delivered</span>
                    )}
                  </span>
                </div>
                <div className="mt-1 border-t border-grey-100 pt-1">
                  <div className="fact">
                    <span>Orders</span>
                    <span>{row.orders}</span>
                  </div>
                  <div className="fact">
                    <span>Delivered</span>
                    <span>{row.delivered}</span>
                  </div>
                  <div className="fact">
                    <span>Cancelled</span>
                    <span>{row.cancelled}</span>
                  </div>
                  <div className="fact">
                    <span>Still open</span>
                    <span>{row.open}</span>
                  </div>
                  <div className="fact">
                    <span>Collected</span>
                    <span>{formatKes(row.collectedKes)}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="table-wrap hidden md:block">
            <table>
              <thead>
                <tr>
                  <th>Ad (source / campaign)</th>
                  <th>Orders</th>
                  <th>Delivered</th>
                  <th>Cancelled</th>
                  <th>Still open</th>
                  <th>Delivered rate</th>
                  <th>Collected</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.key}>
                    <td className="break-all">{row.key}</td>
                    <td>{row.orders}</td>
                    <td>{row.delivered}</td>
                    <td>{row.cancelled}</td>
                    <td>{row.open}</td>
                    <td>{rateText(row.deliveredRate)}</td>
                    <td className="whitespace-nowrap">
                      {formatKes(row.collectedKes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
