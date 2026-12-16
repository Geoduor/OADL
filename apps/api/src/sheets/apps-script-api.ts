import { PermanentOutboxError } from '../outbox/outbox-handler.js';
import type { SheetCell, SheetsApi } from './sheets-api.js';

// SheetsApi through the Apps Script web app in docs/sheet-bridge/Code.gs,
// which the sheet's owner pastes into the sheet (Extensions > Apps Script)
// and deploys to run as themselves. It needs no Google Cloud project, no
// service account key and no paid Render plan: the script edits the sheet
// with its owner's own access.
//
// Sources, read 2026-12-16:
// - Web apps: doPost(e) runs when "a program sends the app an HTTP POST
//   request", and e.postData.contents is "The content text of the POST body".
//   The page does not say that request headers reach the script, so the
//   secret goes in the body. https://developers.google.com/apps-script/guides/web
// - Content service: "content returned by the Content service is redirected
//   to a one-time URL at script.googleusercontent.com", and clients must
//   follow redirects. fetch follows them by default.
//   https://developers.google.com/apps-script/guides/content
// - Deployment access ANYONE_ANONYMOUS: "Anyone can run it, including people
//   who aren't signed in." The script itself refuses any request without the
//   shared secret. https://developers.google.com/apps-script/manifest/web-app-api-executable
//
// Every answer is HTTP 200 with {ok: true, result} or {ok: false, code}. The
// script never sends back cell contents in an error, and this class never
// keeps an answer's body in an error either.

// Apps Script can take several seconds to start a cold web app, and waits up
// to 20 s for the sheet lock (Code.gs), so this is longer than the Sheets
// API's 8 s.
const TIMEOUT_MS = 30_000;
const COLUMNS = 9; // A to I

type Op =
  | { op: 'rowCount'; tabId: number }
  | { op: 'readOrderIds'; tabId: number }
  | { op: 'writeRow'; tabId: number; rowIndex: number; cells: SheetCell[] }
  | { op: 'addRows'; tabId: number; count: number };

// What each error code from Code.gs means here. bad_request is a request the
// script will never accept, so it is not retried (like a Sheets API 400).
// Everything else is retried and shows on the manager's Sync screen.
const MESSAGES: Record<string, string> = {
  bad_request: 'Apps Script refused the request as malformed',
  forbidden:
    'Apps Script refused the secret (check GOOGLE_SHEET_SCRIPT_SECRET and the script property OADL_SECRET)',
  wrong_sheet:
    'Apps Script is in a different sheet from GOOGLE_SHEET_ID (paste the script into the orders sheet)',
  not_set_up:
    'Apps Script has no OADL_SECRET of 32 or more characters in its script properties',
  busy: 'Apps Script was busy with another write; will try again',
  error: 'Apps Script failed while writing; see the script executions log',
};

export class AppsScriptSheetsApi implements SheetsApi {
  constructor(
    private readonly url: string,
    private readonly secret: string,
    private readonly spreadsheetId: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async rowCount(tabId: number): Promise<number | null> {
    const result = await this.call({ op: 'rowCount', tabId });
    if (result === null) return null;
    if (typeof result !== 'number' || !Number.isInteger(result)) {
      throw new Error('Apps Script sent an unexpected row count');
    }
    return result;
  }

  async readOrderIds(tabId: number): Promise<string[]> {
    const result = await this.call({ op: 'readOrderIds', tabId });
    if (!Array.isArray(result)) {
      throw new Error('Apps Script sent unexpected order ids');
    }
    return result.map((value) =>
      typeof value === 'string' ? value.trim() : '',
    );
  }

  async writeRow(
    tabId: number,
    rowIndex: number,
    cells: SheetCell[],
  ): Promise<void> {
    if (cells.length > COLUMNS) {
      throw new PermanentOutboxError('A sheet row has more than 9 cells');
    }
    await this.call({ op: 'writeRow', tabId, rowIndex, cells });
  }

  async addRows(tabId: number, count: number): Promise<void> {
    await this.call({ op: 'addRows', tabId, count });
  }

  private async call(request: Op): Promise<unknown> {
    let response: Response;
    try {
      response = await this.fetchFn(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          secret: this.secret,
          spreadsheetId: this.spreadsheetId,
          ...request,
        }),
        redirect: 'follow',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new Error('Apps Script request failed or timed out');
    }
    if (!response.ok) {
      throw new Error(`Apps Script HTTP ${response.status}`);
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      // Usually a Google sign-in page: the deployment's access is not
      // "Anyone", or the address is the /dev test address.
      throw new Error(
        'Apps Script did not answer with JSON (check the web app is deployed with access for Anyone)',
      );
    }
    if (typeof body !== 'object' || body === null) {
      throw new Error('Apps Script sent an unexpected answer');
    }
    const answer = body as { ok?: unknown; result?: unknown; code?: unknown };
    if (answer.ok === true) return answer.result ?? null;
    const code = typeof answer.code === 'string' ? answer.code : 'error';
    const message = MESSAGES[code] ?? MESSAGES['error']!;
    if (code === 'bad_request') throw new PermanentOutboxError(message);
    throw new Error(message);
  }
}
