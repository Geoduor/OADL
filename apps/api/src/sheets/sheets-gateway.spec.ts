import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tokenSource } from './sheets-gateway.js';

describe('tokenSource with Render OIDC', () => {
  it('refuses a credential file that is not an external account', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'oadl-sheets-'));
    const file = join(dir, 'creds.json');
    writeFileSync(file, JSON.stringify({ type: 'authorized_user' }));
    const token = tokenSource({ kind: 'federated', credentialsFile: file });
    await expect(token()).rejects.toThrow(
      'Not an external account credential file',
    );
  });

  it('builds nothing until the first token is asked for', () => {
    expect(() =>
      tokenSource({ kind: 'federated', credentialsFile: '/nowhere.json' }),
    ).not.toThrow();
  });
});
