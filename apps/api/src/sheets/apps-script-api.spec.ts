import { PermanentOutboxError } from '../outbox/outbox-handler.js';
import { AppsScriptSheetsApi } from './apps-script-api.js';

const URL_ = 'https://script.google.com/macros/s/abc_DEF-1/exec';
const SECRET = 's'.repeat(40);

function fakeFetch(respond: () => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = ((url: string, init: RequestInit) => {
    calls.push({ url, init });
    return Promise.resolve(respond());
  }) as unknown as typeof fetch;
  return { fn, calls };
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const api = (fn: typeof fetch) =>
  new AppsScriptSheetsApi(URL_, SECRET, 'sheet-1', fn);

describe('AppsScriptSheetsApi', () => {
  it('posts the secret, the sheet id and the operation as JSON', async () => {
    const { fn, calls } = fakeFetch(() => json({ ok: true, result: 1000 }));
    expect(await api(fn).rowCount(1001)).toBe(1000);
    expect(calls[0]!.url).toBe(URL_);
    expect(calls[0]!.init.method).toBe('POST');
    expect(calls[0]!.init.redirect).toBe('follow');
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({
      secret: SECRET,
      spreadsheetId: 'sheet-1',
      op: 'rowCount',
      tabId: 1001,
    });
  });

  it('reads a missing tab as null', async () => {
    const { fn } = fakeFetch(() => json({ ok: true, result: null }));
    expect(await api(fn).rowCount(42)).toBeNull();
  });

  it('returns order ids as trimmed text', async () => {
    const { fn } = fakeFetch(() =>
      json({ ok: true, result: [' OADL-1 ', '', 7, 'OADL-2'] }),
    );
    expect(await api(fn).readOrderIds(1001)).toEqual([
      'OADL-1',
      '',
      '',
      'OADL-2',
    ]);
  });

  it('sends a row and the number of rows to add', async () => {
    const { fn, calls } = fakeFetch(() => json({ ok: true, result: null }));
    await api(fn).writeRow(1001, 5, ['OADL-1', '0712345678', 1500]);
    await api(fn).addRows(1001, 100);
    expect(JSON.parse(calls[0]!.init.body as string)).toMatchObject({
      op: 'writeRow',
      tabId: 1001,
      rowIndex: 5,
      cells: ['OADL-1', '0712345678', 1500],
    });
    expect(JSON.parse(calls[1]!.init.body as string)).toMatchObject({
      op: 'addRows',
      tabId: 1001,
      count: 100,
    });
  });

  it('does not retry a request the script calls malformed', async () => {
    const { fn } = fakeFetch(() => json({ ok: false, code: 'bad_request' }));
    await expect(api(fn).addRows(1001, 1)).rejects.toBeInstanceOf(
      PermanentOutboxError,
    );
  });

  it('retries a wrong secret, a busy sheet and unknown failures', async () => {
    for (const code of ['forbidden', 'busy', 'wrong_sheet', 'whatever']) {
      const { fn } = fakeFetch(() => json({ ok: false, code }));
      const error = await api(fn)
        .rowCount(1)
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(Error);
      expect(error).not.toBeInstanceOf(PermanentOutboxError);
    }
  });

  it('explains a sign-in page instead of JSON, without keeping the body', async () => {
    const { fn } = fakeFetch(
      () => new Response('<html>Sign in 0712345678</html>', { status: 200 }),
    );
    const error = (await api(fn)
      .rowCount(1)
      .catch((e: unknown) => e)) as Error;
    expect(error.message).toContain('access for Anyone');
    expect(error.message).not.toContain('0712345678');
  });

  it('keeps only the status of an HTTP error', async () => {
    const { fn } = fakeFetch(
      () => new Response('secret 0712345678', { status: 500 }),
    );
    await expect(api(fn).rowCount(1)).rejects.toThrow('Apps Script HTTP 500');
  });

  it('reports a network failure without details', async () => {
    const fn = (() =>
      Promise.reject(new Error(`boom ${SECRET}`))) as unknown as typeof fetch;
    const error = (await api(fn)
      .rowCount(1)
      .catch((e: unknown) => e)) as Error;
    expect(error.message).toBe('Apps Script request failed or timed out');
  });

  it('refuses a row wider than columns A to I', async () => {
    const { fn, calls } = fakeFetch(() => json({ ok: true }));
    await expect(
      api(fn).writeRow(
        1,
        1,
        Array.from({ length: 10 }, () => 'x'),
      ),
    ).rejects.toBeInstanceOf(PermanentOutboxError);
    expect(calls).toHaveLength(0);
  });
});
