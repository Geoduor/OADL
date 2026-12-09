import { PermanentOutboxError } from '../outbox/outbox-handler.js';
import { GoogleSheetsApi } from './sheets-api.js';

type Call = { url: string; init: RequestInit };

function fakeFetch(respond: (call: Call) => Response) {
  const calls: Call[] = [];
  const fn = ((url: string, init: RequestInit) => {
    const call = { url, init };
    calls.push(call);
    return Promise.resolve(respond(call));
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const token = () => Promise.resolve('test-token');
const BASE = 'https://sheets.googleapis.com/v4/spreadsheets/sheet-1';

describe('GoogleSheetsApi', () => {
  it('finds a grid tab by sheetId and returns its row count', async () => {
    const { fn, calls } = fakeFetch(() =>
      json({
        sheets: [
          {
            properties: {
              sheetId: 0,
              sheetType: 'GRID',
              gridProperties: { rowCount: 50 },
            },
          },
          {
            properties: {
              sheetId: 1001,
              sheetType: 'GRID',
              gridProperties: { rowCount: 1000 },
            },
          },
          { properties: { sheetId: 7, sheetType: 'OBJECT' } },
        ],
      }),
    );
    const api = new GoogleSheetsApi('sheet-1', token, fn);

    expect(await api.rowCount(1001)).toBe(1000);
    expect(await api.rowCount(7)).toBeNull(); // a chart, no grid
    expect(await api.rowCount(42)).toBeNull(); // no such tab
    expect(calls[0]!.url).toBe(
      `${BASE}?fields=${encodeURIComponent(
        'sheets.properties(sheetId,sheetType,gridProperties)',
      )}`,
    );
    expect(calls[0]!.init.method).toBe('GET');
    expect(new Headers(calls[0]!.init.headers).get('Authorization')).toBe(
      'Bearer test-token',
    );
  });

  it('reads column A below the header by sheetId, blanks as empty strings', async () => {
    const { fn, calls } = fakeFetch(() =>
      json({
        valueRanges: [
          { valueRange: { values: [['OADL-1'], [], [' OADL-3 '], [42]] } },
        ],
      }),
    );
    const api = new GoogleSheetsApi('sheet-1', token, fn);

    expect(await api.readOrderIds(1001)).toEqual([
      'OADL-1',
      '',
      'OADL-3',
      '42',
    ]);
    expect(calls[0]!.url).toBe(`${BASE}/values:batchGetByDataFilter`);
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({
      dataFilters: [
        {
          gridRange: {
            sheetId: 1001,
            startRowIndex: 1,
            startColumnIndex: 0,
            endColumnIndex: 1,
          },
        },
      ],
      majorDimension: 'ROWS',
      valueRenderOption: 'FORMATTED_VALUE',
    });
  });

  it('reads an empty tab as no orders', async () => {
    const { fn } = fakeFetch(() => json({ valueRanges: [{ valueRange: {} }] }));
    expect(
      await new GoogleSheetsApi('sheet-1', token, fn).readOrderIds(1001),
    ).toEqual([]);
  });

  it('writes one row A to I as RAW, addressed by sheetId', async () => {
    const { fn, calls } = fakeFetch(() => json({}));
    await new GoogleSheetsApi('sheet-1', token, fn).writeRow(1001, 5, [
      'OADL-1',
      'ASSIGNED',
      '',
      'Name',
      '0700000001',
      '1 X',
      3999,
      'County, place',
      '09/12/2026 12:00',
    ]);

    expect(calls[0]!.url).toBe(`${BASE}/values:batchUpdateByDataFilter`);
    const body = JSON.parse(calls[0]!.init.body as string);
    expect(body.valueInputOption).toBe('RAW');
    expect(body.data[0].dataFilter.gridRange).toEqual({
      sheetId: 1001,
      startRowIndex: 5,
      endRowIndex: 6,
      startColumnIndex: 0,
      endColumnIndex: 9,
    });
    expect(body.data[0].values[0][4]).toBe('0700000001');
  });

  it('grows a tab with an AppendDimension request', async () => {
    const { fn, calls } = fakeFetch(() => json({}));
    await new GoogleSheetsApi('sheet-1', token, fn).addRows(1001, 100);
    expect(calls[0]!.url).toBe(`${BASE}:batchUpdate`);
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({
      requests: [
        { appendDimension: { sheetId: 1001, dimension: 'ROWS', length: 100 } },
      ],
    });
  });

  it('gives up at once on a 400, and keeps the response body out of the error', async () => {
    const { fn } = fakeFetch(() =>
      json({ error: { message: 'echo: Secret Customer 0700000001' } }, 400),
    );
    const error = await new GoogleSheetsApi('sheet-1', token, fn)
      .readOrderIds(1001)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PermanentOutboxError);
    expect((error as Error).message).toBe('Google Sheets HTTP 400');
  });

  it('asks for a retry on quota, server and network errors', async () => {
    for (const status of [429, 500, 503, 403]) {
      const { fn } = fakeFetch(() => json({}, status));
      const error = await new GoogleSheetsApi('sheet-1', token, fn)
        .addRows(1001, 1)
        .catch((e: unknown) => e);
      expect(error).not.toBeInstanceOf(PermanentOutboxError);
      expect((error as Error).message).toBe(`Google Sheets HTTP ${status}`);
    }

    const failing = (() =>
      Promise.reject(
        new Error('socket hang up near 0700000001'),
      )) as unknown as typeof fetch;
    await expect(
      new GoogleSheetsApi('sheet-1', token, failing).addRows(1001, 1),
    ).rejects.toThrow('Google Sheets request failed or timed out');
  });

  it('hides sign-in errors, which could mention the key', async () => {
    const { fn, calls } = fakeFetch(() => json({}));
    const badToken = () => Promise.reject(new Error('invalid_grant key=abc'));
    await expect(
      new GoogleSheetsApi('sheet-1', badToken, fn).addRows(1001, 1),
    ).rejects.toThrow(/^Google sign-in failed$/);
    expect(calls).toEqual([]);
  });
});
