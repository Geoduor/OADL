import {
  liveUrl,
  parseLiveMessage,
  reconnectDelay,
  shouldReconnect,
} from './live.js';

describe('liveUrl', () => {
  it('goes through the same origin when the API is behind /api', () => {
    expect(
      liveUrl('/api', { protocol: 'https:', host: 'portal.example' }),
    ).toBe('wss://portal.example/api/live');
    expect(
      liveUrl('/api/', { protocol: 'http:', host: 'localhost:5173' }),
    ).toBe('ws://localhost:5173/api/live');
  });

  it('talks to the API directly when VITE_API_URL is set', () => {
    expect(
      liveUrl('https://api.example', { protocol: 'https:', host: 'x' }),
    ).toBe('wss://api.example/live');
    expect(
      liveUrl('http://localhost:3000/', { protocol: 'http:', host: 'x' }),
    ).toBe('ws://localhost:3000/live');
  });
});

describe('parseLiveMessage', () => {
  const data = {
    id: 'n1',
    type: 'ORDER_ASSIGNED',
    title: 'New order',
    body: 'Order OADL-1, Nairobi',
    orderId: 'o1',
    readAt: null,
    createdAt: '2026-12-10T09:00:00.000Z',
  };

  it('reads a notification', () => {
    expect(
      parseLiveMessage(JSON.stringify({ event: 'notification', data })),
    ).toEqual(data);
  });

  it('accepts a notification without an order', () => {
    const row = { ...data, orderId: null };
    expect(
      parseLiveMessage(JSON.stringify({ event: 'notification', data: row })),
    ).toEqual(row);
  });

  it('ignores anything else', () => {
    expect(parseLiveMessage('not json')).toBeNull();
    expect(parseLiveMessage('null')).toBeNull();
    expect(
      parseLiveMessage(JSON.stringify({ event: 'other', data })),
    ).toBeNull();
    expect(
      parseLiveMessage(
        JSON.stringify({ event: 'notification', data: { ...data, type: 'X' } }),
      ),
    ).toBeNull();
    expect(
      parseLiveMessage(
        JSON.stringify({ event: 'notification', data: { ...data, title: 1 } }),
      ),
    ).toBeNull();
  });
});

describe('reconnectDelay', () => {
  it('doubles from one second up to one minute', () => {
    expect(reconnectDelay(0)).toBe(1000);
    expect(reconnectDelay(1)).toBe(2000);
    expect(reconnectDelay(5)).toBe(32_000);
    expect(reconnectDelay(6)).toBe(60_000);
    expect(reconnectDelay(50)).toBe(60_000);
  });
});

describe('shouldReconnect', () => {
  it('stops after the server refused the session', () => {
    expect(shouldReconnect(1008)).toBe(false);
  });

  it('tries again after any other close', () => {
    expect(shouldReconnect(1006)).toBe(true);
    expect(shouldReconnect(1001)).toBe(true);
    expect(shouldReconnect(1013)).toBe(true);
  });
});
