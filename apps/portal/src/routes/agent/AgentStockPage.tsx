import { useEffect, useState } from 'react';
import { api } from '../../lib/api.js';
import { friendlyError } from '../../lib/errors.js';
import type { StockRow } from '../../lib/types.js';

// Agent: the stock I carry. Issued by the manager (D35); deliveries reduce it.
export function AgentStockPage() {
  const [rows, setRows] = useState<StockRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ignore = false;
    setError(null);
    api<StockRow[]>('/agent/stock')
      .then((data) => {
        if (ignore) return;
        if (Array.isArray(data)) setRows(data);
        else setError(friendlyError(null));
      })
      .catch((caught: unknown) => {
        if (!ignore) setError(friendlyError(caught));
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  return (
    <section>
      <h1>My stock</h1>
      <p className="page-intro">
        What you hold. Free units can go to new orders; reserved units are for
        orders you already have.
      </p>
      {error && (
        <div className="error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </button>
        </div>
      )}
      {!rows && !error && (
        <p className="status" role="status">
          Loading…
        </p>
      )}
      {rows?.length === 0 && (
        <p className="muted">No stock has been issued to you yet.</p>
      )}
      <ul className="list">
        {rows?.map((row) => (
          <li key={row.productId} className="item">
            <div className="row">
              <strong>{row.productName}</strong>
              <span>{row.onHand} on hand</span>
            </div>
            <div className="muted">
              {row.reserved} reserved for open orders · {row.available} free
            </div>
            {row.needsAttention && (
              <p className="error">
                Your count is below zero. Tell the manager so it can be fixed.
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
