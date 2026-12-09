import { parseSheetTab } from './sheet-tab.js';

describe('parseSheetTab', () => {
  it('reads a tab number', () => {
    expect(parseSheetTab('1001')).toEqual({ ok: true, value: 1001 });
    expect(parseSheetTab(' 0 ')).toEqual({ ok: true, value: 0 });
  });

  it('treats an empty field as "no tab"', () => {
    expect(parseSheetTab('')).toEqual({ ok: true, value: null });
    expect(parseSheetTab('   ')).toEqual({ ok: true, value: null });
  });

  it('refuses anything that is not a whole number in range', () => {
    for (const input of ['-1', '1.5', '10a', 'gid=1001', '1e3']) {
      expect(parseSheetTab(input).ok).toBe(false);
    }
    expect(parseSheetTab('2147483648')).toEqual({
      ok: false,
      message: 'That tab number is too large.',
    });
    expect(parseSheetTab('2147483647')).toEqual({
      ok: true,
      value: 2147483647,
    });
  });
});
