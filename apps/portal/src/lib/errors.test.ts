import { describe, expect, it } from 'vitest';
import { ApiError } from './api.js';
import { friendlyActionError, friendlyError } from './errors.js';

describe('friendlyError', () => {
  it('explains an ended session on 401', () => {
    expect(friendlyError(new ApiError(401, 'x', null))).toMatch(/session/i);
  });
  it('never leaks the server message on 500', () => {
    const text = friendlyError(new ApiError(500, 'Prisma stack trace', null));
    expect(text).not.toMatch(/prisma|stack|500/i);
  });
  it('explains a network failure', () => {
    expect(friendlyError(new TypeError('Failed to fetch'))).toMatch(
      /connection/i,
    );
  });
  it('falls back for anything else', () => {
    expect(friendlyError('weird')).toMatch(/try again/i);
  });
});

describe('friendlyActionError', () => {
  it('never shows the server message on a 4xx', () => {
    const text = friendlyActionError(
      new ApiError(409, 'Order already DELIVERED', null),
    );
    expect(text).not.toMatch(/delivered|409/i);
    expect(text).toMatch(/did not go through/i);
  });
  it('explains an ended session on 401', () => {
    expect(friendlyActionError(new ApiError(401, 'x', null))).toMatch(
      /session/i,
    );
  });
  it('says the change was not saved when offline', () => {
    expect(friendlyActionError(new TypeError('Failed to fetch'))).toMatch(
      /not saved/i,
    );
  });
  it('falls back for anything else', () => {
    expect(friendlyActionError('weird')).toMatch(/try again/i);
  });
});
