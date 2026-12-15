import { isAcceptablePushEndpoint } from './push-endpoint.js';
import { pushUrl } from './push-url.js';

describe('isAcceptablePushEndpoint', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://fcm.googleapis.com:443/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://push.services.mozilla.com/wpush/abc',
    'https://web.push.apple.com/abc',
    'https://wns2-sg2p.notify.windows.com/w/?token=abc',
    'https://FCM.googleapis.com/fcm/send/abc',
  ])('accepts the push service address %s', (value) => {
    expect(isAcceptablePushEndpoint(value)).toBe(true);
  });

  it.each([
    'https://push.example.com/send/abc',
    'https://fcm.googleapis.com.evil.example/x',
    'https://evilfcm.googleapis.com/x',
    'https://push.apple.com.evil.example/x',
    'https://notpush.apple.com/x',
    'https://evil-notify.windows.com.example/x',
  ])('rejects %s, which is not a push service', (value) => {
    expect(isAcceptablePushEndpoint(value)).toBe(false);
  });

  it.each([
    'http://push.example.com/x',
    'https://localhost/x',
    'https://intranet/x',
    'https://127.0.0.1/x',
    'https://10.0.0.5/x',
    'https://[::1]/x',
    'https://printer.local/x',
    'https://db.internal/x',
    'https://push.example.com:8443/x',
    'https://user:pass@push.example.com/x',
    'not a url',
    '',
  ])('rejects %s', (value) => {
    expect(isAcceptablePushEndpoint(value)).toBe(false);
  });
});

describe('pushUrl', () => {
  it('opens the order for the role that owns it', () => {
    expect(pushUrl('MANAGER', 'ORDER_PLACED', 'o1')).toBe('/manager/orders/o1');
    expect(pushUrl('AGENT', 'ORDER_ASSIGNED', 'o1')).toBe('/agent/orders/o1');
  });

  it('opens the list when there is nothing the user may open', () => {
    expect(pushUrl('AGENT', 'ORDER_RELEASED', 'o1')).toBe('/notifications');
    expect(pushUrl('MANAGER', 'ORDER_PLACED', null)).toBe('/notifications');
  });
});
