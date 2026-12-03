import { describe, expect, it } from 'vitest';
import { ApiError } from './api.js';
import { friendlyError } from './errors.js';

describe('friendlyError', () => {
  it('explains an ended session on 401', () => {
    expect(friendlyError(new ApiError(401, 'x', null))).toMatch(/session/i);
  });
  it('never leaks the server message on 500', () => {
    const text = friendlyError(new ApiError(500, 'Prisma stack trace', null));
    expect(text).not.toMatch(/prisma|stack|500/i);
  });
  it('explains a network failure', () => {
    expect(friendlyError(new TypeError('Failed to fetch'))).toMatch(/connection/i);
  });
  it('falls back for anything else', () => {
    expect(friendlyError('weird')).toMatch(/try again/i);
  });
});