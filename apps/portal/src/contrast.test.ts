import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// WCAG 2.2 AA: 4.5:1 for text, 3:1 for borders and other parts of a control.
const TEXT = 4.5;
const UI = 3;

const css = readFileSync(resolve(import.meta.dirname, 'styles.css'), 'utf8');

const colours: Record<string, string> = {};
for (const m of css.matchAll(
  /--color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g,
)) {
  colours[m[1]] = m[2].toLowerCase();
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(fg: string, bg: string): number {
  const [hi, lo] = [luminance(colours[fg]), luminance(colours[bg])].sort(
    (x, y) => y - x,
  );
  return (hi + 0.05) / (lo + 0.05);
}

describe('colour contrast (WCAG AA)', () => {
  // [foreground, background, what uses it]
  const text: [string, string, string][] = [
    ['ink', 'paper', 'body text'],
    ['grey-600', 'paper', 'secondary text, placeholders, cancelled badge'],
    ['grey-600', 'canvas', 'secondary text on the page background'],
    ['grey-600', 'grey-50', 'secondary text on panels'],
    ['grey-600', 'grey-100', 'secondary text on hover rows'],
    ['ink', 'grey-200', 'placed, unresponsive and warning badges'],
    ['paper', 'ink', 'dispatched badge, primary buttons'],
    ['grey-800', 'grey-200', 'disabled buttons'],
    ['grey-200', 'ink', 'sidebar text'],
    ['grey-200', 'grey-800', 'sidebar text on hover'],
    ['danger', 'paper', 'error text'],
  ];
  // The measured ratio is part of each test's name, so the test output
  // (locally and in the CI log) doubles as the contrast report.
  it.each(text.map(([fg, bg, use]) => [fg, bg, use, ratio(fg, bg).toFixed(2)]))(
    '%s on %s (%s): %s:1, needs 4.5:1',
    (fg, bg) => {
      expect(ratio(fg, bg)).toBeGreaterThanOrEqual(TEXT);
    },
  );

  const borders: [string, string, string][] = [
    ['grey-400', 'paper', 'field, button and chip borders'],
    ['grey-600', 'paper', 'cancelled badge border, field hover'],
  ];
  it.each(
    borders.map(([fg, bg, use]) => [fg, bg, use, ratio(fg, bg).toFixed(2)]),
  )('%s on %s (%s): %s:1, needs 3:1', (fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(UI);
  });

  it('gives form fields a grey-400 border or darker', () => {
    // Card and table outlines may stay light: they are decoration, not
    // controls, so WCAG 1.4.11 does not ask 3:1 of them.
    expect(css).not.toMatch(/solid var\(--color-grey-300\)/);
    expect(css).toMatch(
      /textarea\s*{[^}]*border: 1\.5px solid var\(--color-grey-400\)/,
    );
  });

  it('sets a readable placeholder colour', () => {
    expect(css).toMatch(/::placeholder\s*{\s*color: var\(--color-grey-600\)/);
  });
});
