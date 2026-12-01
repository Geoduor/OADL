import { withTimeout } from './with-timeout.js';

describe('withTimeout', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns the result when the work finishes in time', async () => {
    await expect(withTimeout(Promise.resolve('ok'), 1000, 'Job')).resolves.toBe(
      'ok',
    );
  });

  it('passes the work error through', async () => {
    await expect(
      withTimeout(Promise.reject(new Error('boom')), 1000, 'Job'),
    ).rejects.toThrow('boom');
  });

  it('rejects when the work takes too long', async () => {
    vi.useFakeTimers();
    const never = new Promise<void>(() => {});
    const result = withTimeout(never, 5000, 'Job');
    const assertion = expect(result).rejects.toThrow(
      'Job timed out after 5000 ms',
    );
    await vi.advanceTimersByTimeAsync(5000);
    await assertion;
  });

  it('leaves no timer behind after success', async () => {
    vi.useFakeTimers();
    await withTimeout(Promise.resolve(1), 5000, 'Job');
    expect(vi.getTimerCount()).toBe(0);
  });
});
