import { readFileSync } from 'node:fs';
import { SCRIPT_SRC } from './components/Turnstile.js';
import {
  portalCsp,
  portalHeaders,
  TURNSTILE_ORIGIN,
} from './security-headers.js';

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), 'utf8');

function directive(policy: string, name: string): string[] {
  const found = policy
    .split(';')
    .map((part) => part.trim().split(/\s+/))
    .find(([key]) => key === name);
  return found ? found.slice(1) : [];
}

describe('portal Content-Security-Policy', () => {
  const policy = portalCsp();

  it('allows the Turnstile script and frame the sign-up page loads', () => {
    expect(new URL(SCRIPT_SRC).origin).toBe(TURNSTILE_ORIGIN);
    expect(directive(policy, 'script-src')).toContain(TURNSTILE_ORIGIN);
    expect(directive(policy, 'frame-src')).toContain(TURNSTILE_ORIGIN);
  });

  it('allows no inline script, and the page has none', () => {
    expect(directive(policy, 'script-src')).not.toContain("'unsafe-inline'");
    expect(directive(policy, 'style-src')).not.toContain("'unsafe-inline'");
    const html = read('../index.html');
    // Every <script> must load a file; inline code would be blocked.
    for (const tag of html.match(/<script\b[^>]*>/g) ?? []) {
      expect(tag).toMatch(/\bsrc=/);
    }
    expect(html).not.toMatch(/<style\b/);
    expect(html).not.toMatch(/\son[a-z]+=/i);
  });

  it('cannot be framed and keeps plugins and base tags out', () => {
    expect(directive(policy, 'frame-ancestors')).toEqual(["'none'"]);
    expect(directive(policy, 'object-src')).toEqual(["'none'"]);
    expect(directive(policy, 'base-uri')).toEqual(["'self'"]);
  });

  it('talks only to its own origin through the /api rewrite', () => {
    expect(directive(policy, 'connect-src')).toEqual(["'self'"]);
  });

  it('adds the https and wss origins of a direct API address', () => {
    expect(
      directive(portalCsp('https://api.example.com/'), 'connect-src'),
    ).toEqual(["'self'", 'https://api.example.com', 'wss://api.example.com']);
  });
});

describe('docs/DEPLOYMENT.md', () => {
  it('lists every portal header with the value from this module', () => {
    const doc = read('../../../docs/DEPLOYMENT.md');
    for (const { name, value } of portalHeaders()) {
      expect(doc).toContain(`\`${name}\` = \`${value}\``);
    }
  });
});
