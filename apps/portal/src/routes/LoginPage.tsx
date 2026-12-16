import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { useAuth } from '../app/auth.js';
import { BrandLogo } from '../components/BrandLogo.js';
import { Turnstile } from '../components/Turnstile.js';
import { ApiError } from '../lib/api.js';
import {
  BOT_CHECK_AVAILABLE,
  DEV_TOKEN,
  SITE_KEY,
} from '../lib/bot-check.js';

export function LoginPage() {
  const { user, signIn } = useAuth();
  const location = useLocation();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [resetCount, setResetCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? '/'} replace />;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const turnstileToken = SITE_KEY ? token : DEV_TOKEN;
    if (!turnstileToken) {
      setError('Wait until the security check shows Success, then press the button again.');
      return;
    }
    setBusy(true);
    try {
      await signIn(phone, password, turnstileToken);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : 'Could not reach the server. Check your connection and try again.',
      );
      // A Turnstile token works once, so ask for a new one.
      setToken(null);
      setResetCount((count) => count + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <form className="card" onSubmit={(event) => void submit(event)}>
        <h1 className="logo-heading">
          <BrandLogo large />
        </h1>
        <p className="muted">Sign in with your phone number and password.</p>
        <label>
          Phone number
          <input
            type="tel"
            inputMode="tel"
            autoComplete="username"
            placeholder="07XX XXX XXX"
            required
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {SITE_KEY && (
          <Turnstile
            siteKey={SITE_KEY}
            onToken={setToken}
            resetCount={resetCount}
          />
        )}
        {!BOT_CHECK_AVAILABLE && (
          <p className="error" role="alert">
            Sign-in is not available right now. Please contact the manager.
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="primary"
          disabled={busy || !BOT_CHECK_AVAILABLE}
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="muted">
          New agent? <Link to="/register">Register here</Link>
        </p>
      </form>
    </main>
  );
}
