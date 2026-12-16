// Google Sheet sync is off unless GOOGLE_SHEET_ID is set together with one
// way to sign in to Google (docs/DEPLOYMENT.md, docs/INTEGRATIONS.md):
//
// - GOOGLE_SERVICE_ACCOUNT_JSON: the service account's JSON key, as the JSON
//   itself or base64 of it.
// - GOOGLE_APPLICATION_CREDENTIALS: the path of a credential configuration
//   file. Render writes this file and sets the variable itself when the
//   service has GCP_WORKLOAD_IDENTITY_PROVIDER (Render OIDC, no long-lived
//   key; https://render.com/docs/oidc, read 2026-12-16). Google's client
//   library reads it through Application Default Credentials.
//
// GOOGLE_SHEET_ID is the spreadsheet id (the part of the sheet's address
// between /d/ and /edit). When both ways are set, the key wins.
export type SheetsAuth =
  | { kind: 'key'; clientEmail: string; privateKey: string }
  | { kind: 'federated'; credentialsFile: string };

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
