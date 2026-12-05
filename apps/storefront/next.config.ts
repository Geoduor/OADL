import type { NextConfig } from 'next';

// Security headers. Sources (read 2026-12-05):
// - Next.js: https://nextjs.org/docs/app/guides/content-security-policy
//   ("Without Nonces": a static policy in next.config, which needs
//   'unsafe-inline' for the scripts and styles Next.js writes into the page)
// - Turnstile: https://developers.cloudflare.com/turnstile/reference/content-security-policy/
//   (script-src and frame-src need https://challenges.cloudflare.com)
//
// The policy is sent as Report-Only first: the browser reports what it would
// block in the DevTools console but blocks nothing, so a missed origin cannot
// break ordering. Once a real order has been placed with the console clean,
// rename the header to Content-Security-Policy (see docs/DEPLOYMENT.md).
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
          { key: 'Content-Security-Policy-Report-Only', value: csp },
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
