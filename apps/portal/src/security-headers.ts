// Response headers for the portal. The portal is a Render Static Site, which
// cannot send headers from code: these values are pasted into the Render
// Dashboard (portal service, Headers tab, path /*), as docs/DEPLOYMENT.md 0b
// lists them. This module is the source of truth; security-headers.test.ts
// fails if the page, the Turnstile loader or the docs drift from it.
// Nothing in the app imports this file, so it is not shipped to browsers.
//
// Sources (read 2026-12-11):
// - Render static site headers: https://render.com/docs/static-site-headers
// - Turnstile CSP: https://developers.cloudflare.com/turnstile/reference/content-security-policy/
//   (script-src and frame-src need https://challenges.cloudflare.com)
// - worker-src falls back to child-src, script-src, then default-src; and
//   manifest-src to default-src (MDN, Content-Security-Policy/worker-src and
//   /manifest-src), so 'self' covers sw.js and manifest.webmanifest.
// - CSP3 section 1.3: 'self' matches the wss: variant of an https page's
//   origin, which covers the live pop-up through the /api rewrite (N2).
//
// The built page has no inline script or style element (Vite writes one
// module script and one stylesheet), so neither script-src nor style-src
// needs 'unsafe-inline'. React's style={...} sets styles through the DOM,
// which CSP does not block.

export const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';

// apiUrl: VITE_API_URL when the portal calls the API on its own address
// instead of through the /api rewrite. Its https and wss origins are added.
export function portalCsp(apiUrl?: string): string {
  const connect = ["'self'"];
  if (apiUrl) {
    const origin = new URL(apiUrl).origin;
    connect.push(origin, origin.replace(/^http/, 'ws'));
  }
  return [
    "default-src 'self'",
    `script-src 'self' ${TURNSTILE_ORIGIN}`,
    "style-src 'self'",
    "img-src 'self'",
    "font-src 'self'",
    `connect-src ${connect.join(' ')}`,
    `frame-src ${TURNSTILE_ORIGIN}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export interface Header {
  name: string;
  value: string;
}

// Enforced since 2026-12-16 (security review L1), after a production build
// served with these headers showed no violation in Chrome on the sign-in,
// registration, manager and agent pages. HSTS: Render does not add it to
// static sites; its custom headers are the way to send it
// (https://community.render.com/t/enforcing-hsts/24249). Two years, this
// host only (no includeSubDomains or preload), as Vercel does for the shop.
export function portalHeaders(apiUrl?: string): Header[] {
  return [
    { name: 'Content-Security-Policy', value: portalCsp(apiUrl) },
    { name: 'Strict-Transport-Security', value: 'max-age=63072000' },
    { name: 'X-Frame-Options', value: 'DENY' },
    { name: 'X-Content-Type-Options', value: 'nosniff' },
    { name: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    {
      name: 'Permissions-Policy',
      value: 'camera=(), microphone=(), geolocation=()',
    },
  ];
}
