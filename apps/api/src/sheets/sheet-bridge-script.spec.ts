import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

// Runs docs/sheet-bridge/Code.gs, the Apps Script that the sheet's owner
// pastes into the sheet, against a fake spreadsheet. The fakes copy only the
// Apps Script calls the script makes; they do not prove Google's behaviour.
const CODE = readFileSync(
  resolve(import.meta.dirname, '../../../../docs/sheet-bridge/Code.gs'),
  'utf8',
);
const SECRET = 'k'.repeat(40);

interface FakeTab {
  id: number;
  type: 'GRID' | 'OBJECT';
  rows: string[][];
  formats: Record<string, string>;
}

function setUp(options: { secret?: string | null; sheetId?: string } = {}) {
  const tabs: FakeTab[] = [
    { id: 0, type: 'GRID', rows: [['old']], formats: {} },
    {
      id: 1001,
      type: 'GRID',
      rows: [
        ['Order ID'],
        ['OADL-1'],
        [' OADL-2 '],
        [''],
        ['OADL-3'],
        [''],
        [''],
      ],
      formats: {},
    },
    { id: 7, type: 'OBJECT', rows: [], formats: {} },
  ];
  const writes: { tab: number; row: number; values: unknown[] }[] = [];
  let locked = false;
  const a1 = (row: number, col: number) =>
    `${String.fromCharCode(64 + col)}${row}`;
  const sheetOf = (tab: FakeTab) => ({
    getSheetId: () => tab.id,
    getType: () => tab.type,
    getMaxRows: () => tab.rows.length,
    insertRowsAfter: (after: number, count: number) => {
      expect(after).toBe(tab.rows.length);
      for (let i = 0; i < count; i++) tab.rows.push(['']);
    },
    getRange: (row: number, col: number, numRows = 1, numCols = 1) => ({
      getA1Notation: () => a1(row, col),
      getDisplayValues: () =>
        tab.rows.slice(row - 1, row - 1 + numRows).map((r) => [r[0] ?? '']),
      setValues: (values: unknown[][]) => {
        expect(values[0]).toHaveLength(numCols);
        writes.push({ tab: tab.id, row, values: values[0]! });
      },
    }),
    getRangeList: (cells: string[]) => ({
      setNumberFormat: (format: string) => {
        for (const cell of cells) tab.formats[cell] = format;
      },
    }),
  });
  const output = { text: '', mime: '' };
  const context = {
    console,
    SpreadsheetApp: {
      SheetType: { GRID: 'GRID', OBJECT: 'OBJECT' },
      getActiveSpreadsheet: () => ({
        getId: () => options.sheetId ?? 'sheet-1',
        getSheets: () => tabs.map(sheetOf),
      }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (key: string) =>
          key === 'OADL_SECRET'
            ? options.secret === undefined
              ? SECRET
              : options.secret
            : null,
      }),
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => {
          if (locked) return false;
          locked = true;
          return true;
        },
        releaseLock: () => {
          locked = false;
        },
      }),
    },
    ContentService: {
      MimeType: { JSON: 'JSON' },
      createTextOutput: (text: string) => {
        output.text = text;
        return {
          setMimeType: (mime: string) => {
            output.mime = mime;
            return output;
          },
        };
      },
    },
  };
  runInNewContext(CODE, context);
  const post = (body: unknown) => {
    (context as unknown as { doPost: (e: unknown) => void }).doPost({
      postData: {
        contents: typeof body === 'string' ? body : JSON.stringify(body),
      },
    });
    expect(output.mime).toBe('JSON');
    return JSON.parse(output.text) as {
      ok: boolean;
      result?: unknown;
      code?: string;
    };
  };
  const signed = (body: object) =>
    post({ secret: SECRET, spreadsheetId: 'sheet-1', ...body });
  return { tabs, writes, post, signed, isLocked: () => locked };
}

describe('docs/sheet-bridge/Code.gs', () => {
  it('counts rows of a grid tab, and gives null for a missing or chart tab', () => {
    const { signed } = setUp();
    expect(signed({ op: 'rowCount', tabId: 1001 })).toEqual({
      ok: true,
      result: 7,
    });
    expect(signed({ op: 'rowCount', tabId: 42 })).toEqual({
      ok: true,
      result: null,
    });
    expect(signed({ op: 'rowCount', tabId: 7 })).toEqual({
      ok: true,
      result: null,
    });
  });

  it('reads column A below the header, trimmed, without trailing blanks', () => {
    const { signed } = setUp();
    expect(signed({ op: 'readOrderIds', tabId: 1001 })).toEqual({
      ok: true,
      result: ['OADL-1', 'OADL-2', '', 'OADL-3'],
    });
  });

  it('writes a row with text cells set to Plain text and numbers left alone', () => {
    const { signed, writes, tabs } = setUp();
    const cells = ['OADL-9', 'Nairobi', '0712345678', 1500, '16/12/2026 10:00'];
    expect(signed({ op: 'writeRow', tabId: 1001, rowIndex: 4, cells })).toEqual(
      {
        ok: true,
        result: null,
      },
    );
    expect(writes).toEqual([{ tab: 1001, row: 5, values: cells }]);
    expect(tabs[1]!.formats).toEqual({ A5: '@', B5: '@', C5: '@', E5: '@' });
  });

  it('adds rows at the end', () => {
    const { signed, tabs } = setUp();
    expect(signed({ op: 'addRows', tabId: 1001, count: 3 }).ok).toBe(true);
    expect(tabs[1]!.rows).toHaveLength(10);
  });

  it('refuses a wrong or missing secret before touching the sheet', () => {
    const { post, writes } = setUp();
    const row = {
      spreadsheetId: 'sheet-1',
      op: 'writeRow',
      tabId: 1001,
      rowIndex: 1,
      cells: ['x'],
    };
    expect(post({ ...row, secret: 'k'.repeat(39) })).toEqual({
      ok: false,
      code: 'forbidden',
    });
    expect(post({ ...row, secret: 'k'.repeat(41) })).toEqual({
      ok: false,
      code: 'forbidden',
    });
    expect(post(row)).toEqual({ ok: false, code: 'forbidden' });
    expect(writes).toHaveLength(0);
  });

  it('stays shut until a long enough OADL_SECRET is saved', () => {
    expect(
      setUp({ secret: null }).signed({ op: 'rowCount', tabId: 1001 }),
    ).toEqual({
      ok: false,
      code: 'not_set_up',
    });
    const short = setUp({ secret: 'short' });
    expect(
      short.post({
        secret: 'short',
        spreadsheetId: 'sheet-1',
        op: 'rowCount',
        tabId: 1001,
      }),
    ).toEqual({
      ok: false,
      code: 'not_set_up',
    });
  });

  it('only works in the sheet named by the request', () => {
    const { signed } = setUp({ sheetId: 'another-sheet' });
    expect(signed({ op: 'rowCount', tabId: 1001 })).toEqual({
      ok: false,
      code: 'wrong_sheet',
    });
  });

  it('refuses malformed requests', () => {
    const { post, signed, writes } = setUp();
    expect(post('not json')).toEqual({ ok: false, code: 'bad_request' });
    for (const body of [
      { op: 'rowCount', tabId: '1001' },
      { op: 'drop', tabId: 1001 },
      { op: 'readOrderIds', tabId: 42 },
      { op: 'writeRow', tabId: 1001, rowIndex: 0, cells: ['header'] },
      { op: 'writeRow', tabId: 1001, rowIndex: 1, cells: [] },
      { op: 'writeRow', tabId: 1001, rowIndex: 1, cells: Array(10).fill('x') },
      { op: 'writeRow', tabId: 1001, rowIndex: 1, cells: [{ formula: '=1' }] },
      { op: 'writeRow', tabId: 1001, rowIndex: 99, cells: ['x'] },
      { op: 'addRows', tabId: 1001, count: 0 },
      { op: 'addRows', tabId: 1001, count: 10001 },
    ]) {
      expect(signed(body)).toEqual({ ok: false, code: 'bad_request' });
    }
    expect(writes).toHaveLength(0);
  });

  it('releases the lock after every request', () => {
    const { signed, isLocked } = setUp();
    signed({ op: 'rowCount', tabId: 1001 });
    signed({ op: 'writeRow', tabId: 1001, rowIndex: 99, cells: ['x'] });
    expect(isLocked()).toBe(false);
  });
});
