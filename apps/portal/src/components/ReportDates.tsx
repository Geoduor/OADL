import { useState } from 'react';
import { nairobiDate } from '../lib/format.js';

// The date range of a manager report: Nairobi calendar days, both included.
// Starts on the last 30 days.
export function useReportDates() {
  const [from, setFrom] = useState(() => nairobiDate(new Date(), 29));
  const [to, setTo] = useState(() => nairobiDate());
  return { from, to, setFrom, setTo };
}

export function ReportDates({
  from,
  to,
  setFrom,
  setTo,
}: ReturnType<typeof useReportDates>) {
  function preset(daysBack: number) {
    setFrom(nairobiDate(new Date(), daysBack));
    setTo(nairobiDate());
  }
  return (
    <>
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
    </>
  );
}
