import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

// GHSA-37g9-w4hg-h9qr: ws before 8.23.0 keeps every automatic pong in memory
// when a client floods pings and never reads, until the API runs out of
// memory. The fix is a pnpm override (pnpm-workspace.yaml); this test fails if
// the API or Nest's WebSocket adapter ever resolves an older ws again.
const PATCHED = [8, 23, 0];

function atLeast(version: string, min: number[]): boolean {
  const parts = version.split('.').map((part) => Number.parseInt(part, 10));
  for (let i = 0; i < min.length; i++) {
    const have = parts[i] ?? 0;
    if (have !== min[i]) return have > min[i]!;
  }
  return true;
}

function wsVersionFrom(fromFile: string): string {
  const require = createRequire(fromFile);
  // ws's main entry; its package.json sits next to it.
  const entry = require.resolve('ws');
  const pkg = JSON.parse(
    readFileSync(join(dirname(entry), 'package.json'), 'utf8'),
  ) as { version: string };
  return pkg.version;
}

describe('ws version (GHSA-37g9-w4hg-h9qr)', () => {
  it('compares versions', () => {
    expect(atLeast('8.22.1', PATCHED)).toBe(false);
    expect(atLeast('8.23.0', PATCHED)).toBe(true);
    expect(atLeast('8.23.2', PATCHED)).toBe(true);
    expect(atLeast('9.0.0', PATCHED)).toBe(true);
  });

  it('the API uses a patched ws', () => {
    expect(atLeast(wsVersionFrom(import.meta.filename), PATCHED)).toBe(true);
  });

  it("Nest's WebSocket adapter uses a patched ws", () => {
    const require = createRequire(import.meta.filename);
    const adapter = require.resolve('@nestjs/platform-ws');
    expect(atLeast(wsVersionFrom(adapter), PATCHED)).toBe(true);
  });
});
