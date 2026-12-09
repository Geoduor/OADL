import type { SheetCell, SheetsApi } from '../../src/sheets/sheets-api.js';

// An in-memory Google Sheet for tests: tabs by sheetId, each a list of rows.
// Row 0 is the header. Behaves like the real API in the ways the writer
// relies on: column A reads leave out trailing blank rows, a write must fit
// inside the tab's rows, and addRows grows the tab.
export class FakeSheetsApi implements SheetsApi {
  readonly tabs = new Map<number, { rowCount: number; rows: SheetCell[][] }>();
  calls: string[] = [];
  // Every row written, in order, including ones later overwritten.
  written: { tabId: number; cells: SheetCell[] }[] = [];
  // Set to make every call fail, like Google being down.
  failWith: Error | null = null;

  addTab(tabId: number, rowCount = 10): this {
    this.tabs.set(tabId, { rowCount, rows: [['Order ID', 'Status']] });
    return this;
  }

  rowsOf(tabId: number): SheetCell[][] {
    return this.tab(tabId).rows.slice(1);
  }

  rowCount(tabId: number): Promise<number | null> {
    return this.record(`rowCount ${tabId}`, () => {
      return this.tabs.get(tabId)?.rowCount ?? null;
    });
  }

  readOrderIds(tabId: number): Promise<string[]> {
    return this.record(`read ${tabId}`, () => {
      const ids = this.tab(tabId)
        .rows.slice(1)
        .map((row) => String(row[0] ?? '').trim());
      while (ids.length > 0 && ids[ids.length - 1] === '') ids.pop();
      return ids;
    });
  }

  writeRow(tabId: number, rowIndex: number, cells: SheetCell[]): Promise<void> {
    return this.record(`write ${tabId} ${rowIndex}`, () => {
      const tab = this.tab(tabId);
      if (rowIndex >= tab.rowCount) {
        throw new Error('Google Sheets HTTP 400'); // outside the grid
      }
      while (tab.rows.length <= rowIndex) tab.rows.push([]);
      tab.rows[rowIndex] = [...cells];
      this.written.push({ tabId, cells: [...cells] });
    });
  }

  addRows(tabId: number, count: number): Promise<void> {
    return this.record(`addRows ${tabId} ${count}`, () => {
      this.tab(tabId).rowCount += count;
    });
  }

  private tab(tabId: number) {
    const tab = this.tabs.get(tabId);
    if (!tab) throw new Error('Google Sheets HTTP 400'); // unknown sheetId
    return tab;
  }

  private record<T>(call: string, run: () => T): Promise<T> {
    this.calls.push(call);
    if (this.failWith) return Promise.reject(this.failWith);
    try {
      return Promise.resolve(run());
    } catch (error) {
      return Promise.reject(error as Error);
    }
  }
}
