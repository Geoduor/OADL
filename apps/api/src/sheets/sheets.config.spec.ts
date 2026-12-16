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
        auth: {
          kind: 'key',
          clientEmail: 'sync@example.iam.gserviceaccount.com',
          privateKey:
            '-----BEGIN PRIVATE KEY-----\nfake\n-----END PRIVATE KEY-----\n',
        },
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

  it('signs in through Render OIDC when Render set the credentials file', () => {
    expect(
      sheetsConfig({
        GOOGLE_SHEET_ID: 'abc',
        GCP_WORKLOAD_IDENTITY_PROVIDER: 'projects/1/locations/global/x',
        GOOGLE_APPLICATION_CREDENTIALS: '/etc/render/gcp.json',
      }),
    ).toEqual({
      kind: 'on',
      config: {
        spreadsheetId: 'abc',
        auth: { kind: 'federated', credentialsFile: '/etc/render/gcp.json' },
      },
    });
  });

  it('prefers the key when both ways are set', () => {
    const result = sheetsConfig({
      GOOGLE_SHEET_ID: 'abc',
      GOOGLE_SERVICE_ACCOUNT_JSON: KEY,
      GOOGLE_APPLICATION_CREDENTIALS: '/etc/render/gcp.json',
    });
    expect(result.kind === 'on' && result.config.auth.kind).toBe('key');
  });

  it('stays off without the sheet id, whatever the sign-in', () => {
    expect(
      sheetsConfig({ GOOGLE_APPLICATION_CREDENTIALS: '/etc/render/gcp.json' }),
    ).toEqual({ kind: 'off' });
  });

  it('reports OIDC that Render did not finish setting up', () => {
    expect(
      sheetsConfig({
        GOOGLE_SHEET_ID: 'abc',
        GCP_WORKLOAD_IDENTITY_PROVIDER: 'projects/1/locations/global/x',
      }),
    ).toEqual({
      kind: 'invalid',
      reason:
        'GCP_WORKLOAD_IDENTITY_PROVIDER is set but GOOGLE_APPLICATION_CREDENTIALS is not',
    });
  });
});

describe('sheetsConfig with the Apps Script web app', () => {
  const URL_ = 'https://script.google.com/macros/s/AKfy_cb-123/exec';
  const SECRET = 'x'.repeat(32);

  it('is on with the address, the secret and the sheet id', () => {
    expect(
      sheetsConfig({
        GOOGLE_SHEET_ID: 'abc',
        GOOGLE_SHEET_SCRIPT_URL: ` ${URL_} `,
        GOOGLE_SHEET_SCRIPT_SECRET: SECRET,
      }),
    ).toEqual({
      kind: 'on',
      config: {
        spreadsheetId: 'abc',
        auth: { kind: 'script', url: URL_, secret: SECRET },
      },
    });
  });

  it('takes a Google Workspace address', () => {
    const result = sheetsConfig({
      GOOGLE_SHEET_ID: 'abc',
      GOOGLE_SHEET_SCRIPT_URL:
        'https://script.google.com/a/example.co.ke/macros/s/AKfy/exec',
      GOOGLE_SHEET_SCRIPT_SECRET: SECRET,
    });
    expect(result.kind).toBe('on');
  });

  it('stays off without the sheet id', () => {
    expect(
      sheetsConfig({
        GOOGLE_SHEET_SCRIPT_URL: URL_,
        GOOGLE_SHEET_SCRIPT_SECRET: SECRET,
      }),
    ).toEqual({ kind: 'off' });
  });

  it('refuses half a setup, other hosts and short secrets, without echoing them', () => {
    const cases: Record<string, string>[] = [
      { GOOGLE_SHEET_SCRIPT_URL: URL_ },
      { GOOGLE_SHEET_SCRIPT_SECRET: SECRET },
      {
        GOOGLE_SHEET_SCRIPT_URL: 'not a url',
        GOOGLE_SHEET_SCRIPT_SECRET: SECRET,
      },
      {
        GOOGLE_SHEET_SCRIPT_URL: URL_.replace('https', 'http'),
        GOOGLE_SHEET_SCRIPT_SECRET: SECRET,
      },
      {
        GOOGLE_SHEET_SCRIPT_URL:
          'https://script.google.com.evil.example/macros/s/a/exec',
        GOOGLE_SHEET_SCRIPT_SECRET: SECRET,
      },
      {
        GOOGLE_SHEET_SCRIPT_URL: URL_.replace('/exec', '/dev'),
        GOOGLE_SHEET_SCRIPT_SECRET: SECRET,
      },
      {
        GOOGLE_SHEET_SCRIPT_URL: `${URL_}?to=elsewhere`,
        GOOGLE_SHEET_SCRIPT_SECRET: SECRET,
      },
      {
        GOOGLE_SHEET_SCRIPT_URL: URL_,
        GOOGLE_SHEET_SCRIPT_SECRET: 'short-secret',
      },
    ];
    for (const env of cases) {
      const result = sheetsConfig({ GOOGLE_SHEET_ID: 'abc', ...env });
      expect(result.kind).toBe('invalid');
      const reason = (result as { reason: string }).reason;
      expect(reason).not.toContain(SECRET);
      expect(reason).not.toContain('short-secret');
    }
  });

  it('lets a service account key win over the web app', () => {
    const result = sheetsConfig({
      GOOGLE_SHEET_ID: 'abc',
      GOOGLE_SERVICE_ACCOUNT_JSON: KEY,
      GOOGLE_SHEET_SCRIPT_URL: URL_,
      GOOGLE_SHEET_SCRIPT_SECRET: SECRET,
    });
    expect(result.kind === 'on' && result.config.auth.kind).toBe('key');
  });

  it('wins over a broken Render OIDC setup', () => {
    const result = sheetsConfig({
      GOOGLE_SHEET_ID: 'abc',
      GCP_WORKLOAD_IDENTITY_PROVIDER: 'projects/1/locations/global/x',
      GOOGLE_SHEET_SCRIPT_URL: URL_,
      GOOGLE_SHEET_SCRIPT_SECRET: SECRET,
    });
    expect(result.kind === 'on' && result.config.auth.kind).toBe('script');
  });
});
