import { useEffect, useRef, useState } from 'react';
import { botCheckProblem } from '../lib/bot-check.js';

// Copy of apps/storefront/src/components/Turnstile.tsx (the shared package
// will hold it once it exists). Cloudflare Turnstile, explicit rendering.
// Docs (read 2026-11-26):
// https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/
// Tokens expire after 300 seconds and work once, so the form resets the
// widget after every submit attempt.
// The portal shows the widget all the time (appearance: always), unlike the
// shop: staff and agents need to see that the check is running and when it
// has passed. A hidden widget left a manager stuck on "Please wait for the
// security check" with nothing on screen (2026-12-16). When the check fails,
// this component says so with Cloudflare's error code and offers a retry.

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      appearance?: 'always' | 'execute' | 'interaction-only';
      theme?: 'auto' | 'light' | 'dark';
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': (code: string) => void;
      'unsupported-callback'?: () => void;
    },
  ) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export const SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

function loadScript(): Promise<TurnstileApi> {
  return new Promise((resolve, reject) => {
    if (window.turnstile) {
      resolve(window.turnstile);
      return;
    }
    let script = document.querySelector<HTMLScriptElement>(
      `script[src="${SCRIPT_SRC}"]`,
    );
    if (!script) {
      script = document.createElement('script');
      script.src = SCRIPT_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', () => {
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error('Turnstile did not load'));
    });
    script.addEventListener('error', () =>
      reject(new Error('Turnstile did not load')),
    );
  });
}

interface Props {
  siteKey: string;
  onToken: (token: string | null) => void;
  // Change this number to ask for a fresh token.
  resetCount: number;
}

export function Turnstile({ siteKey, onToken, resetCount }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const [problem, setProblem] = useState<string | null>(null);

  // Keep the latest callback without re-rendering the widget.
  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    let cancelled = false;
    const element = container.current;
    if (!element) return;
    loadScript()
      .then((api) => {
        if (cancelled) return;
        widgetId.current = api.render(element, {
          sitekey: siteKey,
          appearance: 'always',
          theme: 'auto',
          callback: (token) => {
            setProblem(null);
            onTokenRef.current(token);
          },
          'expired-callback': () => onTokenRef.current(null),
          'error-callback': (code) => {
            onTokenRef.current(null);
            setProblem(code || 'unknown');
          },
          'unsupported-callback': () => {
            onTokenRef.current(null);
            setProblem('unsupported');
          },
        });
      })
      .catch(() => {
        if (cancelled) return;
        onTokenRef.current(null);
        setProblem('script');
      });
    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile) {
        window.turnstile.remove(widgetId.current);
      }
      widgetId.current = null;
    };
  }, [siteKey]);

  useEffect(() => {
    if (resetCount > 0 && widgetId.current && window.turnstile) {
      onTokenRef.current(null);
      window.turnstile.reset(widgetId.current);
    }
  }, [resetCount]);

  function tryAgain() {
    setProblem(null);
    if (widgetId.current && window.turnstile) {
      window.turnstile.reset(widgetId.current);
    } else {
      window.location.reload();
    }
  }

  return (
    <div className="bot-check">
      <div ref={container} />
      {problem && (
        <div className="error" role="alert">
          <p>{botCheckProblem(problem)}</p>
          <button type="button" onClick={tryAgain}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
