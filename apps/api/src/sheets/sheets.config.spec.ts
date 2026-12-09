import { sheetsConfig } from './sheets.config.js';

// A fake key: the real one is a secret and never in the repository.
const KEY = JSON.stringify({
  type: 'service_account',
  client_email: 'sync@example.iam.gserviceaccount.com',
  private_key: '-----BEGIN PRIVATE KEY-----\nfake\n-----END PRIVATE KEY-----\n',
});

describe('sheetsConfig', () => {
  it('is off unless both variables are set', () => {
    expect(sheetsConfig({})).toEqual({ kind: 'off' });
    expect(sheetsConfig({ GOOGLE_SHEET_ID: 'sheet' })).toEqual({ kind: 'off' });
    expect(sheetsConfig({ GOOGLE_SERVICE_ACCOUNT_JSON: KEY })).toEqual({
      kind: 'off',
    });
    expect(
      sheetsConfig({ GOOGLE_SERVICE_ACCOUNT_JSON: ' ', GOOGLE_SHEET_ID: 'x' }),
    ).toEqual({ kind: 'off' });
  });

  it('reads the key as JSON', () => {
    expect(
      sheetsConfig({
        GOOGLE_SERVICE_ACCOUNT_JSON: KEY,
        GOOGLE_SHEET_ID: 'abc',
      }),
    ).toEqual({
      kind: 'on',
      config: {
        spreadsheetId: 'abc',
        clientEmail: 'sync@example.iam.gserviceaccount.com',
        privateKey:
          '-----BEGIN PRIVATE KEY-----\nfake\n-----END PRIVATE KEY-----\n',
      },
    });
  });

  it('reads the key as base64 too', () => {
    const result = sheetsConfig({
      GOOGLE_SERVICE_ACCOUNT_JSON: Buffer.from(KEY).toString('base64'),
      GOOGLE_SHEET_ID: 'abc',
    });
    expect(result.kind).toBe('on');
  });

  it('reports an unusable key without echoing it', () => {
    const bad = sheetsConfig({
      GOOGLE_SERVICE_ACCOUNT_JSON: '{not json secret-value',
      GOOGLE_SHEET_ID: 'abc',
    });
    expect(bad.kind).toBe('invalid');
    expect(JSON.stringify(bad)).not.toContain('secret-value');

    const missing = sheetsConfig({
      GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'a@b.c' }),
      GOOGLE_SHEET_ID: 'abc',
    });
    expect(missing).toEqual({
      kind: 'invalid',
      reason: 'the key has no client_email or private_key',
    });
  });
});
