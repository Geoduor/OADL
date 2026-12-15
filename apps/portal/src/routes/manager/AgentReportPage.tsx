import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ReportDates, useReportDates } from '../../components/ReportDates.js';
import { api } from '../../lib/api.js';
import { rateText } from '../../lib/campaigns.js';
import type { AgentReport } from '../../lib/types.js';

// Manager: what each agent did with their orders in the chosen dates
// (ROADMAP Reports R4), from the order history. Counts only; the cash
// collected is on the Payments screen.
export function AgentReportPage() {
  const dates = useReportDates();
  const { from, to } = dates;
  const [data, setData] = useState<AgentReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    const query = new URLSearchParams();
    if (from) query.set('from', from);
    if (to) query.set('to', to);
    api<AgentReport>(`/manager/reports/agents?${query.toString()}`)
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

  return (
    <section>
      <p>
        <Link to="/manager/agents">← Agents</Link>
      </p>
      <h1>Deliveries per agent</h1>
      <p className="page-intro">
        What each agent did with their orders in these dates. Delivered rate
        counts finished orders only (delivered, or cancelled while with the
        agent). Not answering and rescheduled count every time an order was
        marked, so one order can count twice. "Open now" is today, whatever the
        dates. Cash collected is on the{' '}
        <Link to="/manager/payments">Payments</Link> screen.
      </p>

      <ReportDates {...dates} />

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p className="status">Loading…</p>}
      {data && data.rows.length === 0 && (
        <p className="muted">No agents yet.</p>
      )}
      {data && data.rows.length > 0 && (
        <>
          {/* Phone: one card per agent. */}
          <ul className="list md:hidden">
            {data.rows.map((row) => (
              <li key={row.agentId} className="item">
                <div className="flex items-baseline justify-between gap-3">
                  <strong>
                    {row.agentName}{' '}
                    {!row.active && (
                      <span className="badge cancelled">Disabled</span>
                    )}
                  </strong>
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
                  <Fact label="Orders given" value={row.assigned} />
                  <Fact label="Delivered" value={row.delivered} />
                  <Fact label="Not answering" value={row.unresponsive} />
                  <Fact label="Rescheduled" value={row.rescheduled} />
                  <Fact label="Cancelled" value={row.cancelled} />
                  <Fact label="Open now" value={row.openNow} />
                </div>
              </li>
            ))}
          </ul>
          <div className="table-wrap hidden md:block">
            <table>
              <thead>
                <tr>
                  <th>Agent</th>
                  <th>Orders given</th>
                  <th>Delivered</th>
                  <th>Not answering</th>
                  <th>Rescheduled</th>
                  <th>Cancelled</th>
                  <th>Delivered rate</th>
                  <th>Open now</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.agentId}>
                    <td>
                      {row.agentName}
                      {!row.active && ' (disabled)'}
                    </td>
                    <td>{row.assigned}</td>
                    <td>{row.delivered}</td>
                    <td>{row.unresponsive}</td>
                    <td>{row.rescheduled}</td>
                    <td>{row.cancelled}</td>
                    <td>{rateText(row.deliveredRate)}</td>
                    <td>{row.openNow}</td>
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

function Fact({ label, value }: { label: string; value: number }) {
  return (
    <div className="fact">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
