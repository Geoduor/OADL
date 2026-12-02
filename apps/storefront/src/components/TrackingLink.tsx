'use client';

import { useState } from 'react';
import { copy } from '../lib/copy';

// Shows the customer's tracking link as selectable text with a copy button.
// If the browser refuses to copy (some in-app browsers do), the text can still
// be pressed and held. Text is rendered as a React text node.
export function TrackingLink({ url }: { url: string }) {
  const [message, setMessage] = useState<string | null>(null);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage(copy.trackCopied);
    } catch {
      setMessage(copy.trackCopyFailed);
    }
  }

  return (
    <div className="card">
      <p>
        <a href={url} rel="noreferrer">
          {copy.trackLink}
        </a>
      </p>
      <p className="muted" style={{ overflowWrap: 'anywhere' }}>
        {url}
      </p>
      <button
        type="button"
        className="secondary"
        onClick={() => void copyLink()}
      >
        {copy.trackCopy}
      </button>
      <p role="status" className="muted">
        {message}
      </p>
      <p className="muted">{copy.trackKeepLink}</p>
    </div>
  );
}
