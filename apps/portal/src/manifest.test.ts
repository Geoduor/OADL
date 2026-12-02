import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const publicDir = resolve(import.meta.dirname, '..', 'public');
const manifest = JSON.parse(
  readFileSync(resolve(publicDir, 'manifest.webmanifest'), 'utf8'),
) as { icons: { src: string; sizes: string; purpose?: string }[] };

describe('web app manifest', () => {
  it('has 192 and 512 icons, and a separate maskable one', () => {
    const sizes = manifest.icons
      .filter((icon) => icon.purpose !== 'maskable')
      .map((icon) => icon.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(
      true,
    );
  });

  it('points only at files that exist', () => {
    for (const icon of manifest.icons) {
      expect(existsSync(resolve(publicDir, icon.src.replace(/^\//, '')))).toBe(
        true,
      );
    }
  });

  it('has the Apple touch icon the page links to', () => {
    expect(existsSync(resolve(publicDir, 'apple-touch-icon.png'))).toBe(true);
  });
});
