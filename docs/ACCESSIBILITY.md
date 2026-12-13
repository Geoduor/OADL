# Accessibility

OADL is used by agents on phones, often outdoors, and by a manager at a desk. The target is **WCAG 2.2 level AA** in the storefront and both portals.

## What is in place

- **Keyboard focus:** every button, link and field shows a 3px black outline when reached with the keyboard (`:focus-visible` in `apps/portal/src/styles.css` and `apps/storefront/src/app/globals.css`).
- **Statuses never rely on colour alone:** each order status has its own shape or mark (a thicker border, a filled or black badge, a tick, a dashed or struck-through outline). See `.badge` in `apps/portal/src/styles.css`.
- **Colour contrast:** every text colour meets 4.5:1 against its background (WCAG 1.4.3) and every form field border meets 3:1 (WCAG 1.4.11). Card and table outlines are decoration, not controls, so they may stay lighter.

## How contrast is checked

`contrast.test.ts` in each app reads the colour tokens from that app's CSS `@theme` block and computes the WCAG contrast ratio for every pair the interface uses. A pair below the threshold fails the test, and CI blocks the merge.

The measured ratio is part of each test's name, so the test output is the report. CI prints it in the **"Colour contrast report (WCAG AA)"** step of the "Lint, typecheck, unit tests" job on every pull request and every push to `main` ([CI runs](https://github.com/Geoduor/OADL/actions/workflows/ci.yml)).

To run it yourself:

```bash
pnpm --filter portal exec vitest run src/contrast.test.ts --reporter=verbose
pnpm --filter storefront exec vitest run src/lib/contrast.test.ts --reporter=verbose
```

## Latest results (13 December 2026)

### Portal (`apps/portal/src/contrast.test.ts`, 15 tests passed)

```
✓ ink on paper (body text): 21.00:1, needs 4.5:1
✓ grey-600 on paper (secondary text, placeholders, cancelled badge): 7.41:1, needs 4.5:1
✓ grey-600 on canvas (secondary text on the page background): 6.74:1, needs 4.5:1
✓ grey-600 on grey-50 (secondary text on panels): 6.92:1, needs 4.5:1
✓ grey-600 on grey-100 (secondary text on hover rows): 6.34:1, needs 4.5:1
✓ ink on grey-200 (placed, unresponsive and warning badges): 15.34:1, needs 4.5:1
✓ paper on ink (dispatched badge, primary buttons): 21.00:1, needs 4.5:1
✓ grey-800 on grey-200 (disabled buttons): 9.89:1, needs 4.5:1
✓ grey-200 on ink (sidebar text): 15.34:1, needs 4.5:1
✓ grey-200 on grey-800 (sidebar text on hover): 9.89:1, needs 4.5:1
✓ danger on paper (error text): 6.57:1, needs 4.5:1
✓ grey-400 on paper (field, button and chip borders): 3.35:1, needs 3:1
✓ grey-600 on paper (cancelled badge border, field hover): 7.41:1, needs 3:1
✓ gives form fields a grey-400 border or darker
✓ sets a readable placeholder colour
```

### Storefront (`apps/storefront/src/lib/contrast.test.ts`, 11 tests passed)

```
✓ ink on paper (body text): 21.00:1, needs 4.5:1
✓ grey-600 on paper (secondary text, placeholders, upcoming order steps): 7.00:1, needs 4.5:1
✓ grey-600 on grey-100 (placeholder product name): 5.88:1, needs 4.5:1
✓ grey-800 on grey-100 (text on light panels): 10.60:1, needs 4.5:1
✓ ink on grey-200 (filled pill, current order step): 14.88:1, needs 4.5:1
✓ paper on ink (primary buttons): 21.00:1, needs 4.5:1
✓ grey-800 on grey-200 (disabled buttons): 8.95:1, needs 4.5:1
✓ danger on paper (error text): 6.57:1, needs 4.5:1
✓ grey-400 on paper (field borders): 3.36:1, needs 3:1
✓ grey-600 on paper (upcoming order step borders): 7.00:1, needs 3:1
✓ sets a readable placeholder colour
```

Sources: [WCAG 2.2, 1.4.3 Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [1.4.11 Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html), [relative luminance](https://www.w3.org/TR/WCAG22/#dfn-relative-luminance).
