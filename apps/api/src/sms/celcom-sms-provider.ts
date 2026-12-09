import { PermanentOutboxError } from '../outbox/outbox-handler.js';
import type { SmsProvider } from './sms-provider.js';

// Celcom Africa send-SMS API. Source (read 2026-12-09):
// https://celcomafrica.com/developers
//   POST https://isms.celcomafrica.com/api/services/sendsms/
//   JSON body: partnerID, apikey, mobile, message (GSM-7), shortcode (the
//   registered sender ID), pass_type "plain".
//   Response: { responses: [{ "respose-code": 200, ... messageid ... }] }
//   (the page spells the key "respose-code"; both spellings are accepted).
// Known error codes on that page: 1001 invalid sender ID, 1003 invalid mobile,
// 1004 low credit, 1006 invalid credentials, 4090 internal error.
//
// TODO(confirm): the page does not say whether `mobile` must be 2547... or may
// be 07...; its examples use 254712345678, so that form is sent. It also shows
// no full response sample. Verify with one real test send before go-live.
// Delivery reports are not read yet: the page documents polling, not a
// callback (a later step, if the client wants them).
const SEND_URL = 'https://isms.celcomafrica.com/api/services/sendsms/';
const TIMEOUT_MS = 15_000;

export interface CelcomCredentials {
  apiKey: string;
  partnerId: string;
  senderId: string;
}

export class CelcomSmsProvider implements SmsProvider {
  constructor(
    private readonly credentials: CelcomCredentials,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async send(to: string, text: string): Promise<void> {
    let response: Response;
    try {
      response = await this.fetchFn(SEND_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerID: this.credentials.partnerId,
          apikey: this.credentials.apiKey,
          mobile: to.replace(/^\+/, ''),
          message: text,
          shortcode: this.credentials.senderId,
          pass_type: 'plain',
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      // The original error is dropped on purpose: it could echo request data.
      throw new Error('Celcom request failed or timed out');
    }
    if (!response.ok) {
      throw new Error(`Celcom HTTP ${response.status}`);
    }

    const body: unknown = await response.json().catch(() => null);
    const code = responseCode(body);
    if (code === 200) return;
    if (code === 1003) {
      throw new PermanentOutboxError('Celcom rejected the phone number (1003)');
    }
    // Credit, credentials and sender ID problems are fixed by a person; the
    // item is retried and then shows on the manager's Sync screen.
    throw new Error(`Celcom error code ${code ?? 'unknown'}`);
  }
}

function responseCode(body: unknown): number | null {
  if (typeof body !== 'object' || body === null) return null;
  const responses = (body as { responses?: unknown }).responses;
  if (!Array.isArray(responses) || responses.length === 0) return null;
  const first = responses[0] as Record<string, unknown>;
  const raw = first['respose-code'] ?? first['response-code'];
  const code = Number(raw);
  return Number.isFinite(code) ? code : null;
}
