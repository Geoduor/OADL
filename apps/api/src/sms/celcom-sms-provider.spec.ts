import { PermanentOutboxError } from '../outbox/outbox-handler.js';
import { CelcomSmsProvider } from './celcom-sms-provider.js';

const credentials = {
  apiKey: 'test-key',
  partnerId: '99',
  senderId: 'TESTID',
};

function providerReturning(body: unknown, init: { status?: number } = {}) {
  const fetchFn = vi.fn(
    async () =>
      new Response(typeof body === 'string' ? body : JSON.stringify(body), {
        status: init.status ?? 200,
      }),
  );
  return {
    fetchFn,
    provider: new CelcomSmsProvider(credentials, fetchFn as typeof fetch),
  };
}

describe('CelcomSmsProvider', () => {
  it('posts the documented JSON body and accepts code 200', async () => {
    const { provider, fetchFn } = providerReturning({
      responses: [{ 'respose-code': 200, messageid: 1 }],
    });

    await expect(
      provider.send('+254700000003', 'Hello'),
    ).resolves.toBeUndefined();

    const [url, init] = fetchFn.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe('https://isms.celcomafrica.com/api/services/sendsms/');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      partnerID: '99',
      apikey: 'test-key',
      mobile: '254700000003',
      message: 'Hello',
      shortcode: 'TESTID',
      pass_type: 'plain',
    });
  });

  it('also accepts the correctly spelled key', async () => {
    const { provider } = providerReturning({
      responses: [{ 'response-code': 200 }],
    });
    await expect(provider.send('+254700000003', 'x')).resolves.toBeUndefined();
  });

  it('treats an invalid number (1003) as permanent', async () => {
    const { provider } = providerReturning({
      responses: [{ 'respose-code': 1003 }],
    });
    await expect(provider.send('+254700000003', 'x')).rejects.toBeInstanceOf(
      PermanentOutboxError,
    );
  });

  it('retries on low credit and bad credentials, naming only the code', async () => {
    for (const code of [1004, 1006, 1001, 4090]) {
      const { provider } = providerReturning({
        responses: [{ 'respose-code': code }],
      });
      const error = await provider
        .send('+254700000003', 'secret text')
        .catch((e: unknown) => e);
      expect(error).not.toBeInstanceOf(PermanentOutboxError);
      expect((error as Error).message).toBe(`Celcom error code ${code}`);
    }
  });

  it('retries on HTTP errors and unreadable bodies', async () => {
    await expect(
      providerReturning('oops', { status: 502 }).provider.send(
        '+254700000003',
        'x',
      ),
    ).rejects.toThrow('Celcom HTTP 502');
    await expect(
      providerReturning('not json').provider.send('+254700000003', 'x'),
    ).rejects.toThrow('Celcom error code unknown');
  });

  it('never puts the number, the text or the key in an error', async () => {
    const fetchFn = vi.fn(async () => {
      throw new Error('boom +254700000003 secret text test-key');
    });
    const provider = new CelcomSmsProvider(
      credentials,
      fetchFn as typeof fetch,
    );
    const error = (await provider
      .send('+254700000003', 'secret text')
      .catch((e: unknown) => e)) as Error;
    expect(error.message).toBe('Celcom request failed or timed out');
  });
});
