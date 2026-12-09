import { Injectable, Logger } from '@nestjs/common';
import { JWT } from 'google-auth-library';
import { GoogleSheetsApi, type SheetsApi } from './sheets-api.js';
import { sheetsConfig } from './sheets.config.js';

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
          `Google Sheet sync is off: GOOGLE_SERVICE_ACCOUNT_JSON is unusable (${result.reason})`,
        );
      }
      this.client = null;
      return null;
    }
    const { spreadsheetId, clientEmail, privateKey } = result.config;
    const jwt = new JWT({
      email: clientEmail,
      key: privateKey,
      scopes: [SCOPE],
    });
    this.client = new GoogleSheetsApi(spreadsheetId, async () => {
      const { token } = await jwt.getAccessToken();
      if (!token) throw new Error('No access token');
      return token;
    });
    return this.client;
  }
}
