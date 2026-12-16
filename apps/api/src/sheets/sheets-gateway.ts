import { readFileSync } from 'node:fs';
import { Injectable, Logger } from '@nestjs/common';
import {
  ExternalAccountClient,
  type BaseExternalAccountClient,
  JWT,
} from 'google-auth-library';
import { AppsScriptSheetsApi } from './apps-script-api.js';
import {
  GoogleSheetsApi,
  type SheetsApi,
  type TokenSource,
} from './sheets-api.js';
import { sheetsConfig, type SheetsAuth } from './sheets.config.js';

// Read/write access to spreadsheets. Sheets scopes cannot be limited to one
// tab; the `SYSTEM:` tabs are protected on the sheet itself.
// https://developers.google.com/workspace/sheets/api/scopes (read 2026-12-09)
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';

// The only place that reads the Sheets configuration and builds the Google
// client. Kept behind a class so tests can replace it (same idea as
// SmsSender) and never call Google.
//
// Sign-in uses google-auth-library's JWT client for a service account
// (README pattern: `new JWT({ email, key, scopes })`; the package moved to
// github.com/googleapis/google-cloud-node-core, npm google-auth-library
// 11.4.0). Its getAccessToken() "Get[s] a non-expired access token, after
// refreshing if necessary" (OAuth2Client type docs), so the token is cached.
//
// Without a key, sign-in goes through Workload Identity Federation: on
// Render with OIDC, GOOGLE_APPLICATION_CREDENTIALS points at a credential
// configuration file that Render writes and keeps fresh
// (https://render.com/docs/oidc, read 2026-12-16). ExternalAccountClient reads
// that file ("Using External Identities", google-auth-library README) and, as the file
// names a service account to impersonate, gets a token for that account with
// the scopes asked for here (checked locally against 11.4.0: an
// IdentityPoolClient with the spreadsheets scope). The sheet is shared with
// that service account.
//
// With the Apps Script web app (GOOGLE_SHEET_SCRIPT_URL), no Google sign-in
// happens here at all: the script runs as the sheet's owner, and requests
// carry the shared secret instead (apps-script-api.ts).
@Injectable()
export class SheetsGateway {
  private readonly logger = new Logger(SheetsGateway.name);
  private client: SheetsApi | null | undefined;

  isEnabled(): boolean {
    return this.resolve() !== null;
  }

  api(): SheetsApi {
    const client = this.resolve();
    if (!client) throw new Error('Google Sheet sync is not configured');
    return client;
  }

  private resolve(): SheetsApi | null {
    if (this.client !== undefined) return this.client;
    const result = sheetsConfig();
    if (result.kind !== 'on') {
      if (result.kind === 'invalid') {
        this.logger.warn(
          `Google Sheet sync is off: its sign-in settings are unusable (${result.reason})`,
        );
      }
      this.client = null;
      return null;
    }
    const { spreadsheetId, auth } = result.config;
    this.client =
      auth.kind === 'script'
        ? new AppsScriptSheetsApi(auth.url, auth.secret, spreadsheetId)
        : new GoogleSheetsApi(spreadsheetId, tokenSource(auth));
    this.logger.log(`Google Sheet sync is on (${SIGN_IN[auth.kind]})`);
    return this.client;
  }
}

const SIGN_IN: Record<SheetsAuth['kind'], string> = {
  key: 'service account key',
  script: 'Apps Script web app',
  federated: 'Workload Identity Federation',
};

export function tokenSource(
  auth: Exclude<SheetsAuth, { kind: 'script' }>,
): TokenSource {
  if (auth.kind === 'key') {
    const jwt = new JWT({
      email: auth.clientEmail,
      key: auth.privateKey,
      scopes: [SCOPE],
    });
    return async () => {
      const { token } = await jwt.getAccessToken();
      if (!token) throw new Error('No access token');
      return token;
    };
  }
  // Built from the file itself, not through GoogleAuth: GoogleAuth's
  // Application Default Credentials also look up the project id through Cloud
  // Resource Manager, which the service account has no role for, and its
  // keyFilename option is deprecated in 11.x. The file is Render's own, so
  // fromJSON's warning about untrusted configurations does not apply.
  let client: BaseExternalAccountClient | null = null;
  return async () => {
    client ??= externalClient(auth.credentialsFile);
    const { token } = await client.getAccessToken();
    if (!token) throw new Error('No access token');
    return token;
  };
}

function externalClient(file: string): BaseExternalAccountClient {
  const json: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const client = ExternalAccountClient.fromJSON({
    ...(json as object),
    scopes: [SCOPE],
  } as Parameters<typeof ExternalAccountClient.fromJSON>[0]);
  if (!client) throw new Error('Not an external account credential file');
  return client;
}
