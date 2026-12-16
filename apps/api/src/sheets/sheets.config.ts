// Google Sheet sync is off unless GOOGLE_SHEET_ID is set together with one
// way to sign in to Google (docs/DEPLOYMENT.md, docs/INTEGRATIONS.md):
//
// - GOOGLE_SERVICE_ACCOUNT_JSON: the service account's JSON key, as the JSON
//   itself or base64 of it.
// - GOOGLE_APPLICATION_CREDENTIALS: the path of a credential configuration
//   file. Render writes this file and sets the variable itself when the
//   service has GCP_WORKLOAD_IDENTITY_PROVIDER (Render OIDC, no long-lived
//   key; https://render.com/docs/oidc, read 2026-12-16). Needs a paid
//   Render workspace.
// - GOOGLE_SHEET_SCRIPT_URL with GOOGLE_SHEET_SCRIPT_SECRET: the address of
//   the Apps Script web app in docs/sheet-bridge/Code.gs, pasted into the
//   sheet and deployed by its owner, and the shared secret saved in that
//   script's properties. No Google Cloud project and no paid plan needed.
//
// GOOGLE_SHEET_ID is the spreadsheet id (the part of the sheet's address
// between /d/ and /edit). When more than one way is set, the key wins, then
// the Apps Script web app.
export type SheetsAuth =
  | { kind: 'key'; clientEmail: string; privateKey: string }
  | { kind: 'script'; url: string; secret: string }
  | { kind: 'federated'; credentialsFile: string };

// Shorter secrets are refused, so a placeholder or a typo is not accepted.
export const MIN_SCRIPT_SECRET_LENGTH = 32;

export interface SheetsConfig {
  spreadsheetId: string;
  auth: SheetsAuth;
}

export type SheetsConfigResult =
  | { kind: 'off' }
  | { kind: 'invalid'; reason: string }
  | { kind: 'on'; config: SheetsConfig };

export function sheetsConfig(
  env: NodeJS.ProcessEnv = process.env,
): SheetsConfigResult {
  const spreadsheetId = env['GOOGLE_SHEET_ID']?.trim();
  if (!spreadsheetId) return { kind: 'off' };

  const raw = env['GOOGLE_SERVICE_ACCOUNT_JSON']?.trim();
  if (raw) {
    const auth = keyAuth(raw);
    if ('reason' in auth) return { kind: 'invalid', reason: auth.reason };
    return { kind: 'on', config: { spreadsheetId, auth } };
  }

  const scriptUrl = env['GOOGLE_SHEET_SCRIPT_URL']?.trim();
  const scriptSecret = env['GOOGLE_SHEET_SCRIPT_SECRET']?.trim();
  if (scriptUrl || scriptSecret) {
    const auth = scriptAuth(scriptUrl, scriptSecret);
    if ('reason' in auth) return { kind: 'invalid', reason: auth.reason };
    return { kind: 'on', config: { spreadsheetId, auth } };
  }

  const credentialsFile = env['GOOGLE_APPLICATION_CREDENTIALS']?.trim();
  if (credentialsFile) {
    return {
      kind: 'on',
      config: { spreadsheetId, auth: { kind: 'federated', credentialsFile } },
    };
  }
  if (env['GCP_WORKLOAD_IDENTITY_PROVIDER']?.trim()) {
    // Render sets GOOGLE_APPLICATION_CREDENTIALS during the deploy; without
    // it the OIDC setup did not take (for example, not a Pro workspace).
    return {
      kind: 'invalid',
      reason:
        'GCP_WORKLOAD_IDENTITY_PROVIDER is set but GOOGLE_APPLICATION_CREDENTIALS is not',
    };
  }
  return { kind: 'off' };
}

function keyAuth(
  raw: string,
): Extract<SheetsAuth, { kind: 'key' }> | { reason: string } {
  const text = raw.startsWith('{')
    ? raw
    : Buffer.from(raw, 'base64').toString('utf8');
  let key: unknown;
  try {
    key = JSON.parse(text);
  } catch {
    // Never echo the value: it is a secret.
    return { reason: 'the key is not valid JSON or base64' };
  }
  if (typeof key !== 'object' || key === null) {
    return { reason: 'the key is not a JSON object' };
  }
  const { client_email: clientEmail, private_key: privateKey } = key as Record<
    string,
    unknown
  >;
  if (typeof clientEmail !== 'string' || typeof privateKey !== 'string') {
    return { reason: 'the key has no client_email or private_key' };
  }
  return { kind: 'key', clientEmail, privateKey };
}

// The web app's address is https://script.google.com/macros/s/<id>/exec, or
// /a/<domain>/macros/s/<id>/exec for a Google Workspace account
// (https://developers.google.com/apps-script/guides/web, read 2026-12-16).
// Only that host is accepted, so the secret and the customer details in each
// request cannot be sent anywhere else by a mistyped variable. Reasons never
// echo the values.
function scriptAuth(
  url: string | undefined,
  secret: string | undefined,
): Extract<SheetsAuth, { kind: 'script' }> | { reason: string } {
  if (!url) return { reason: 'GOOGLE_SHEET_SCRIPT_URL is not set' };
  if (!secret) return { reason: 'GOOGLE_SHEET_SCRIPT_SECRET is not set' };
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { reason: 'GOOGLE_SHEET_SCRIPT_URL is not a web address' };
  }
  if (
    parsed.protocol !== 'https:' ||
    parsed.hostname !== 'script.google.com' ||
    !/^(\/a\/[\w.-]+)?\/macros\/s\/[\w-]+\/exec$/.test(parsed.pathname) ||
    parsed.search !== '' ||
    parsed.hash !== ''
  ) {
    return {
      reason:
        'GOOGLE_SHEET_SCRIPT_URL is not an Apps Script web app address ending in /exec',
    };
  }
  if (secret.length < MIN_SCRIPT_SECRET_LENGTH) {
    return {
      reason: `GOOGLE_SHEET_SCRIPT_SECRET is shorter than ${MIN_SCRIPT_SECRET_LENGTH} characters`,
    };
  }
  return { kind: 'script', url: parsed.href, secret };
}
