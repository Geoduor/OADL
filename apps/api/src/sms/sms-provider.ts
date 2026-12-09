// What the rest of the system needs from an SMS provider. A provider adapter
// throws to ask for a retry, or throws PermanentOutboxError when retrying
// cannot help. Error text must never contain a phone number or message text.
export interface SmsProvider {
  // `to` is E.164 (+254...).
  send(to: string, text: string): Promise<void>;
}
