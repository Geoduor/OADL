import { statusLabel } from '../lib/status-text.js';

// A status as a badge; its shape comes from the status (see styles.css).
export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`badge ${status.toLowerCase()}`}>
      {statusLabel(status)}
    </span>
  );
}
