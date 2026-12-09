// SMS is off unless configured, and the rest of the app works as before.
// SMS_PROVIDER=celcom needs CELCOM_API_KEY, CELCOM_PARTNER_ID and SMS_SENDER_ID
// (the registered sender name, for example OADL). SMS_PROVIDER=log sends
// nothing: it only records that a message would have been sent (for staging).
export type SmsConfig =
  | { provider: 'log' }
  | {
      provider: 'celcom';
      apiKey: string;
      partnerId: string;
      senderId: string;
    };

export function smsConfig(
  env: NodeJS.ProcessEnv = process.env,
): SmsConfig | null {
  const provider = env['SMS_PROVIDER']?.trim().toLowerCase();
  if (provider === 'log') return { provider: 'log' };
  if (provider === 'celcom') {
    const apiKey = env['CELCOM_API_KEY']?.trim();
    const partnerId = env['CELCOM_PARTNER_ID']?.trim();
    const senderId = env['SMS_SENDER_ID']?.trim();
    if (apiKey && partnerId && senderId) {
      return { provider: 'celcom', apiKey, partnerId, senderId };
    }
  }
  return null;
}
