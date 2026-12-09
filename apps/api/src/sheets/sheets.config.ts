// Google Sheet sync is off unless both variables are set (docs/DEPLOYMENT.md):
// GOOGLE_SERVICE_ACCOUNT_JSON holds the service account's JSON key, as the
// JSON itself or base64 of it; GOOGLE_SHEET_ID is the spreadsheet id (the part
// of the sheet's address between /d/ and /edit).
export interface SheetsConfig {
  spreadsheetId: string;
  clientEmail: string;
  privateKey: string;
}

export type SheetsConfigResult =
  | { kind: 'off' }
  | { kind: 'invalid'; reason: string }
  | { kind: 'on'; config: SheetsConfig };

export function sheetsConfig(
  env: NodeJS.ProcessEnv = process.env,
): SheetsConfigResult {
  const raw = env['GOOGLE_SERVICE_ACCOUNT_JSON']?.trim();
  const spreadsheetId = env['GOOGLE_SHEET_ID']?.trim();
  if (!raw || !spreadsheetId) return { kind: 'off' };

  const text = raw.startsWith('{')
    ? raw
    : Buffer.from(raw, 'base64').toString('utf8');
  let key: unknown;
  try {
    key = JSON.parse(text);
  } catch {
    // Never echo the value: it is a secret.
    return { kind: 'invalid', reason: 'the key is not valid JSON or base64' };
  }
  if (typeof key !== 'object' || key === null) {
    return { kind: 'invalid', reason: 'the key is not a JSON object' };
  }
  const { client_email: clientEmail, private_key: privateKey } = key as Record<
    string,
    unknown
  >;
  if (typeof clientEmail !== 'string' || typeof privateKey !== 'string') {
    return {
      kind: 'invalid',
      reason: 'the key has no client_email or private_key',
    };
  }
  return { kind: 'on', config: { spreadsheetId, clientEmail, privateKey } };
}
