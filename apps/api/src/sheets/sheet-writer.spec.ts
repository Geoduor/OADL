import { FakeSheetsApi } from '../../test/support/fake-sheets-api.js';
import { updateOrderRowIfPresent, upsertOrderRow } from './sheet-writer.js';

const TAB = 1001;
const row = (orderNo: string, status: string) => [orderNo, status, 'x'];

describe('upsertOrderRow', () => {
  it('adds a new order below the header, then below the last order', async () => {
    const api = new FakeSheetsApi().addTab(TAB);
    expect(await upsertOrderRow(api, TAB, 'A1', row('A1', 'ASSIGNED'))).toBe(
      'added',
    );
    expect(await upsertOrderRow(api, TAB, 'A2', row('A2', 'ASSIGNED'))).toBe(
      'added',
    );
    expect(api.rowsOf(TAB)).toEqual([
      row('A1', 'ASSIGNED'),
      row('A2', 'ASSIGNED'),
    ]);
  });

  it('finds the row by Order ID, wherever it is, and updates it in place', async () => {
    const api = new FakeSheetsApi().addTab(TAB);
    await upsertOrderRow(api, TAB, 'A1', row('A1', 'ASSIGNED'));
    await upsertOrderRow(api, TAB, 'A2', row('A2', 'ASSIGNED'));
    // Someone sorted the tab by hand: A2 is now above A1.
    const tab = api.tabs.get(TAB)!;
    tab.rows = [tab.rows[0]!, tab.rows[2]!, tab.rows[1]!];

    expect(await upsertOrderRow(api, TAB, 'A1', row('A1', 'DELIVERED'))).toBe(
      'updated',
    );
    expect(api.rowsOf(TAB)).toEqual([
      row('A2', 'ASSIGNED'),
      row('A1', 'DELIVERED'),
    ]);
  });

  it('is idempotent: the same write twice leaves one row', async () => {
    const api = new FakeSheetsApi().addTab(TAB);
    await upsertOrderRow(api, TAB, 'A1', row('A1', 'DISPATCHED'));
    await upsertOrderRow(api, TAB, 'A1', row('A1', 'DISPATCHED'));
    expect(api.rowsOf(TAB)).toEqual([row('A1', 'DISPATCHED')]);
  });

  it('adds after the last Order ID even when a row above is blank', async () => {
    const api = new FakeSheetsApi().addTab(TAB);
    api.tabs
      .get(TAB)!
      .rows.push(row('A1', 'ASSIGNED'), [], row('A3', 'ASSIGNED'));
    await upsertOrderRow(api, TAB, 'A4', row('A4', 'ASSIGNED'));
    expect(api.rowsOf(TAB)[3]).toEqual(row('A4', 'ASSIGNED'));
    expect(api.rowsOf(TAB)[1]).toEqual([]);
  });

  it('grows a full tab before writing', async () => {
    // Header plus two rows: no room for a third order.
    const api = new FakeSheetsApi().addTab(TAB, 3);
    await upsertOrderRow(api, TAB, 'A1', row('A1', 'ASSIGNED'));
    await upsertOrderRow(api, TAB, 'A2', row('A2', 'ASSIGNED'));
    expect(api.calls.some((c) => c.startsWith('addRows'))).toBe(false);

    await upsertOrderRow(api, TAB, 'A3', row('A3', 'ASSIGNED'));
    expect(api.calls).toContain(`addRows ${TAB} 100`);
    expect(api.rowsOf(TAB)[2]).toEqual(row('A3', 'ASSIGNED'));
  });

  it('reports a tab that does not exist, and writes nothing', async () => {
    const api = new FakeSheetsApi().addTab(TAB);
    expect(await upsertOrderRow(api, 999, 'A1', row('A1', 'ASSIGNED'))).toBe(
      'missing-tab',
    );
    expect(api.calls.filter((c) => c.startsWith('write'))).toEqual([]);
  });
});

describe('updateOrderRowIfPresent', () => {
  it('updates an existing row', async () => {
    const api = new FakeSheetsApi().addTab(TAB);
    await upsertOrderRow(api, TAB, 'A1', row('A1', 'ASSIGNED'));
    expect(
      await updateOrderRowIfPresent(api, TAB, 'A1', row('A1', 'REASSIGNED')),
    ).toBe('updated');
    expect(api.rowsOf(TAB)).toEqual([row('A1', 'REASSIGNED')]);
  });

  it('never adds a row for an order the tab does not have', async () => {
    const api = new FakeSheetsApi().addTab(TAB);
    expect(
      await updateOrderRowIfPresent(api, TAB, 'A1', row('A1', 'REASSIGNED')),
    ).toBe('absent');
    expect(api.rowsOf(TAB)).toEqual([]);
  });
});
