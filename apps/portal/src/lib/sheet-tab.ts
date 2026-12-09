// The manager types the number of an agent's `SYSTEM:` tab in the Google
// Sheet (its sheetId, the number after `gid=` in the tab's address, D51,
// D58). Empty means "no tab": the agent's orders are not written to the
// sheet. The API checks again.
export type SheetTabParse =
  { ok: true; value: number | null } | { ok: false; message: string };

// Postgres INTEGER, the column's limit.
const MAX_TAB = 2_147_483_647;

export function parseSheetTab(input: string): SheetTabParse {
  const text = input.trim();
  if (text === '') return { ok: true, value: null };
  if (!/^\d+$/.test(text)) {
    return {
      ok: false,
      message: 'Enter the tab number only (digits), or leave it empty.',
    };
  }
  const value = Number(text);
  if (value > MAX_TAB) {
    return { ok: false, message: 'That tab number is too large.' };
  }
  return { ok: true, value };
}
