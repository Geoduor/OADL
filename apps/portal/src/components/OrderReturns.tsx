import { useState } from 'react';
import { api } from '../lib/api.js';
import { formatKes, formatNairobi } from '../lib/format.js';
import {
  RETURN_OUTCOMES,
  RETURN_REASONS,
  returnError,
  returnOutcomeLabel,
  returnReasonLabel,
  returnWindowEnds,
} from '../lib/returns.js';
import type {
  ManagerOrderDetail,
  ReturnOutcome,
  ReturnReason,
} from '../lib/types.js';

// Manager: returns after delivery (D67). A damaged, wrong or expired product
// reported within 48 hours on WhatsApp gets a replacement or an M-Pesa
// refund. The refund is sent outside the app; this records it. Stock is not
// moved: use the Stock screen for the returned and replacement bottles.
export function OrderReturns({
  order,
  onSaved,
}: {
  order: ManagerOrderDetail;
  onSaved: (detail: ManagerOrderDetail) => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReturnReason>('DAMAGED');
  const [outcome, setOutcome] = useState<ReturnOutcome>('REPLACEMENT');
  const [refund, setRefund] = useState('');
  const [code, setCode] = useState('');
  const [reportedAt, setReportedAt] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (order.status !== 'DELIVERED' && order.returns.length === 0) return null;
  const windowEnds = returnWindowEnds(order.deliveredAt);
  const refundKes = Number(refund);
  const ready =
    note.trim().length >= 2 &&
    (outcome === 'REPLACEMENT' ||
      (Number.isInteger(refundKes) && refundKes >= 1));

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const detail = await api<ManagerOrderDetail>(
        `/manager/orders/${order.id}/returns`,
        {
          method: 'POST',
          body: {
            reason,
            outcome,
            note: note.trim(),
            ...(outcome === 'REFUND' ? { refundKes } : {}),
            ...(outcome === 'REFUND' && code.trim()
              ? { mpesaCode: code.trim() }
              : {}),
            // datetime-local is the manager's clock, which is Nairobi.
            ...(reportedAt
              ? { reportedAt: new Date(`${reportedAt}:00+03:00`).toISOString() }
              : {}),
          },
        },
      );
      onSaved(detail);
      setOpen(false);
      setNote('');
      setRefund('');
      setCode('');
      setReportedAt('');
    } catch (caught: unknown) {
      setError(returnError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="item">
      <h2>Returns</h2>
      {order.returns.length === 0 && (
        <p className="muted">
          None.{' '}
          {windowEnds &&
            `The customer can report a damaged, wrong or expired product until ${formatNairobi(windowEnds.toISOString())}.`}
        </p>
      )}
      <ul className="plain">
        {order.returns.map((row) => (
          <li key={row.id}>
            {returnReasonLabel(row.reason)}: {returnOutcomeLabel(row.outcome)}
            {row.refundKes !== null ? ` of ${formatKes(row.refundKes)}` : ''}
            {row.mpesaCode ? ` (${row.mpesaCode})` : ''}. {row.note}. Reported{' '}
            {formatNairobi(row.reportedAt)}, recorded by {row.recordedBy.name}.
          </li>
        ))}
      </ul>

      {order.status === 'DELIVERED' && !open && (
        <div className="actions">
          <button
            type="button"
            className="secondary"
            onClick={() => setOpen(true)}
          >
            Record a return
          </button>
        </div>
      )}

      {open && (
        <form
          className="editor"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label className="field">
            What was wrong
            <select
              value={reason}
              onChange={(event) =>
                setReason(event.target.value as ReturnReason)
              }
            >
              {RETURN_REASONS.map((entry) => (
                <option key={entry.value} value={entry.value}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            What the customer gets
            <select
              value={outcome}
              onChange={(event) =>
                setOutcome(event.target.value as ReturnOutcome)
              }
            >
              {RETURN_OUTCOMES.map((entry) => (
                <option key={entry.value} value={entry.value}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
          {outcome === 'REFUND' && (
            <>
              <label className="field">
                Refund amount (KES)
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  required
                  value={refund}
                  onChange={(event) => setRefund(event.target.value)}
                />
              </label>
              <label className="field">
                M-Pesa code of the refund (optional)
                <input
                  maxLength={12}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                />
              </label>
            </>
          )}
          <label className="field">
            When the customer reported it (leave empty for now)
            <input
              type="datetime-local"
              value={reportedAt}
              onChange={(event) => setReportedAt(event.target.value)}
            />
          </label>
          <label className="field">
            Note
            <input
              required
              maxLength={500}
              placeholder="For example: cracked bottle, photo on WhatsApp"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
          <p className="muted">
            Stock does not change here. Use the Stock screen for the returned
            and replacement bottles.
          </p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="actions">
            <button
              type="submit"
              className="primary flex-1"
              disabled={busy || !ready}
            >
              {busy ? 'Saving…' : 'Save return'}
            </button>
            <button
              type="button"
              className="link"
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
