import type { NextConfig } from 'next';

// Security headers. Sources (read 2026-12-05):
// - Next.js: https://nextjs.org/docs/app/guides/content-security-policy
//   ("Without Nonces": a static policy in next.config, which needs
//   'unsafe-inline' for the scripts and styles Next.js writes into the page)
// - Turnstile: https://developers.cloudflare.com/turnstile/reference/content-security-policy/
//   (script-src and frame-src need https://challenges.cloudflare.com)
//
// Enforced since 2026-12-16 (security review L1), after a production build
// was loaded in Chrome with no violation on the home, product, thank-you,
// tracking and 404 pages, with the order form working and the Turnstile
// script allowed. If a page breaks after a change, look for "violates the
// following Content Security Policy" in the DevTools console.
// HSTS is not set here: Vercel sends Strict-Transport-Security:
// max-age=63072000 on custom domains by default
// (https://vercel.com/docs/headers/response-headers).
// TODO(confirm): a nonce-based policy would remove 'unsafe-inline' but forces
// every page to render dynamically; not worth it for a public shop yet.

const isDev = process.env.NODE_ENV === 'development';

// The browser calls the API directly (order form, tracking page).
function apiOrigin(): string {
  const value = process.env['NEXT_PUBLIC_API_URL'];
  if (value) {
    try {
      return new URL(value).origin;
    } catch {
      return '';
    }
  }
  return isDev ? 'http://localhost:3000' : '';
}

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} https://challenges.cloudflare.com`,
  "style-src 'self' 'unsafe-inline'",
  // Product images come from the API's product data and may be any https host.
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${apiOrigin()}`.trim(),
  'frame-src https://challenges.cloudflare.com',
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const config: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          // Older browsers ignore frame-ancestors; this one is enforced now.
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=()',
          },
        ],
      },
    ];
  },
};

export default config;
