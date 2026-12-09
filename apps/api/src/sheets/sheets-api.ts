import { PermanentOutboxError } from '../outbox/outbox-handler.js';

// What the sheet writer needs from Google Sheets. Tabs are always addressed by
// their numeric sheetId, never by title (docs/INTEGRATIONS.md). Row indexes are
// zero-based, as in the API: row 1 of the sheet (the header) is index 0.
export interface SheetsApi {
  // The tab's current number of rows, or null when the spreadsheet has no
  // grid tab with that id.
  rowCount(tabId: number): Promise<number | null>;
  // Column A from row index 1 (below the header) down. Entry 0 is row index 1.
  // Blank cells are ''. Trailing blank rows are not included.
  readOrderIds(tabId: number): Promise<string[]>;
  // Writes one row of cells from column A, stored exactly as sent (RAW).
  writeRow(tabId: number, rowIndex: number, cells: SheetCell[]): Promise<void>;
  // Adds empty rows at the end of the tab.
  addRows(tabId: number, count: number): Promise<void>;
}

export type SheetCell = string | number;

// Sources, read 2026-12-09 (Google Sheets API v4 reference):
// - values:batchGetByDataFilter and values:batchUpdateByDataFilter
//   https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/batchGetByDataFilter
//   https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/batchUpdateByDataFilter
//   A DataFilter may be a GridRange (sheetId plus zero-based, half-open
//   indexes; a missing index is unbounded). Output leaves out trailing empty
//   rows and columns. "If the provided values exceed any of the ranges matched
//   by the data filter then the request fails."
// - ValueInputOption RAW: "The values the user has entered will not be parsed
//   and will be stored as-is." (so 07... phones and dd/mm/yyyy dates stay text)
//   https://developers.google.com/workspace/sheets/api/reference/rest/v4/ValueInputOption
// - spreadsheets.get with a `fields` mask; GridProperties.rowCount is "The
//   number of rows in the grid."
//   https://developers.google.com/workspace/sheets/api/guides/field-masks
// - spreadsheets:batchUpdate with AppendDimensionRequest {sheetId, dimension,
//   length}: "Appends rows or columns to the end of a sheet." The docs do not
//   say that a value write past the last row grows the sheet, so rows are
//   added first.
//   https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/request#AppendDimensionRequest
// - Limits: 60 reads and 60 writes per minute per user per project, and "API
//   calls by a service account are considered to be using a single account";
//   over the limit the API answers 429.
//   https://developers.google.com/workspace/sheets/api/limits
// - Errors: 400 means the request was malformed; 500 and 503 are on Google's
//   side. https://developers.google.com/workspace/sheets/api/troubleshoot-api-errors
//   TODO(confirm): the status for a sheet not shared with the service account
//   (403 or 404) is not documented there; it is retried like any other error
//   and then shows on the manager's Sync screen.
const BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

// A cell as read back: text, a number, a boolean, or missing (blank).
function cellText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return '';
}
const TIMEOUT_MS = 8_000;
const COLUMNS = 9; // A to I

export type TokenSource = () => Promise<string>;

export class GoogleSheetsApi implements SheetsApi {
  constructor(
    private readonly spreadsheetId: string,
    private readonly token: TokenSource,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async rowCount(tabId: number): Promise<number | null> {
    const fields = 'sheets.properties(sheetId,sheetType,gridProperties)';
    const body = (await this.call(
      'GET',
      `${this.base()}?fields=${encodeURIComponent(fields)}`,
    )) as {
      sheets?: {
        properties?: {
          sheetId?: number;
          sheetType?: string;
          gridProperties?: { rowCount?: number };
        };
      }[];
    };
    const tab = (body.sheets ?? []).find(
      (sheet) => sheet.properties?.sheetId === tabId,
    );
    const rows = tab?.properties?.gridProperties?.rowCount;
    // Object sheets (a chart or an image) have no grid.
    if (!tab || tab.properties?.sheetType !== 'GRID' || rows === undefined) {
      return null;
    }
    return rows;
  }

  async readOrderIds(tabId: number): Promise<string[]> {
    const body = (await this.call(
      'POST',
      `${this.base()}/values:batchGetByDataFilter`,
      {
        dataFilters: [
          {
            gridRange: {
              sheetId: tabId,
              startRowIndex: 1,
              startColumnIndex: 0,
              endColumnIndex: 1,
            },
          },
        ],
        majorDimension: 'ROWS',
        valueRenderOption: 'FORMATTED_VALUE',
      },
    )) as { valueRanges?: { valueRange?: { values?: unknown[][] } }[] };
    const rows = body.valueRanges?.[0]?.valueRange?.values ?? [];
    return rows.map((row) => cellText(row[0]));
  }

  async writeRow(
    tabId: number,
    rowIndex: number,
    cells: SheetCell[],
  ): Promise<void> {
    await this.call('POST', `${this.base()}/values:batchUpdateByDataFilter`, {
      valueInputOption: 'RAW',
      data: [
        {
          dataFilter: {
            gridRange: {
              sheetId: tabId,
              startRowIndex: rowIndex,
              endRowIndex: rowIndex + 1,
              startColumnIndex: 0,
              endColumnIndex: COLUMNS,
            },
          },
          majorDimension: 'ROWS',
          values: [cells],
        },
      ],
    });
  }

  async addRows(tabId: number, count: number): Promise<void> {
    await this.call('POST', `${this.base()}:batchUpdate`, {
      requests: [
        {
          appendDimension: { sheetId: tabId, dimension: 'ROWS', length: count },
        },
      ],
    });
  }

  private base(): string {
    return `${BASE}/${encodeURIComponent(this.spreadsheetId)}`;
  }

  private async call(
    method: 'GET' | 'POST',
    url: string,
    body?: unknown,
  ): Promise<unknown> {
    let token: string;
    try {
      token = await this.token();
    } catch {
      // The library's message could mention the key; keep it out of lastError.
      throw new Error('Google sign-in failed');
    }
    let response: Response;
    try {
      response = await this.fetchFn(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new Error('Google Sheets request failed or timed out');
    }
    if (!response.ok) {
      // The response body is not kept: it can echo the cells we sent, which
      // hold customer details. Only the status goes into lastError.
      const message = `Google Sheets HTTP ${response.status}`;
      if (response.status === 400) throw new PermanentOutboxError(message);
      throw new Error(message);
    }
    return response.json();
  }
}
