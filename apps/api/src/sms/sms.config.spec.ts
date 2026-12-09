import { smsConfig } from './sms.config.js';

describe('smsConfig', () => {
  it('is off with no variables', () => {
    expect(smsConfig({})).toBeNull();
  });

  it('is off for Celcom when any credential is missing', () => {
    expect(
      smsConfig({ SMS_PROVIDER: 'celcom', CELCOM_API_KEY: 'k' }),
    ).toBeNull();
  });

  it('is off for an unknown provider', () => {
    expect(smsConfig({ SMS_PROVIDER: 'other' })).toBeNull();
  });

  it('reads Celcom credentials, trimmed', () => {
    expect(
      smsConfig({
        SMS_PROVIDER: ' Celcom ',
        CELCOM_API_KEY: ' key ',
        CELCOM_PARTNER_ID: '12',
        SMS_SENDER_ID: 'TESTID',
      }),
    ).toEqual({
      provider: 'celcom',
      apiKey: 'key',
      partnerId: '12',
      senderId: 'TESTID',
    });
  });

  it('log mode needs nothing else', () => {
    expect(smsConfig({ SMS_PROVIDER: 'log' })).toEqual({ provider: 'log' });
  });
});
