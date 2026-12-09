import type { SheetCell, SheetsApi } from './sheets-api.js';

// Rows added at once when a tab is full, so a busy tab does not grow one row
// per order. A technical choice, not a client rule.
const GROW_BY = 100;

export type MissingTab = 'missing-tab';

// Finds the order's row by Order ID in column A (never by position, so the
// tab may be sorted or filtered by hand) and writes the cells over it. With no
// row yet, writes below the last filled Order ID, adding rows first if the tab
// is full. Idempotent: running it twice leaves the same single row.
//
// Assumes one writer per tab at a time: the outbox worker runs items one after
// another in a single API process (D43). Two writers could both pick the same
// empty row for different orders. Revisit with several API instances.
export async function upsertOrderRow(
  api: SheetsApi,
  tabId: number,
  orderNo: string,
  cells: SheetCell[],
): Promise<'updated' | 'added' | MissingTab> {
  const rowCount = await api.rowCount(tabId);
  if (rowCount === null) return 'missing-tab';

  const ids = await api.readOrderIds(tabId);
  const found = ids.indexOf(orderNo);
  if (found !== -1) {
    await api.writeRow(tabId, found + 1, cells);
    return 'updated';
  }
  // ids[0] is row index 1, so the first free row after them is ids.length + 1.
  const next = ids.length + 1;
  if (next >= rowCount) {
    await api.addRows(tabId, next - rowCount + GROW_BY);
  }
  await api.writeRow(tabId, next, cells);
  return 'added';
}

// Writes the cells over the order's row only if the tab already has one. Used
// for the tab of an agent the order was taken from: there is nothing to mark
// if the order never reached their tab.
export async function updateOrderRowIfPresent(
  api: SheetsApi,
  tabId: number,
  orderNo: string,
  cells: SheetCell[],
): Promise<'updated' | 'absent' | MissingTab> {
  const rowCount = await api.rowCount(tabId);
  if (rowCount === null) return 'missing-tab';
  const found = (await api.readOrderIds(tabId)).indexOf(orderNo);
  if (found === -1) return 'absent';
  await api.writeRow(tabId, found + 1, cells);
  return 'updated';
}
