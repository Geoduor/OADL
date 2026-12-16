import { HealthCache } from './health-cache.js';

describe('HealthCache', () => {
  it('runs one query per window however often it is asked', async () => {
    let time = 0;
    const probe = vi.fn(() => Promise.resolve());
    const cache = new HealthCache(probe, () => time, 2_000);

    await Promise.all([cache.healthy(), cache.healthy(), cache.healthy()]);
    time = 1_999;
    expect(await cache.healthy()).toBe(true);
    expect(probe).toHaveBeenCalledTimes(1);

    time = 2_000;
    expect(await cache.healthy()).toBe(true);
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it('reports a failed query as unhealthy and tries again after the window', async () => {
    let time = 0;
    const probe = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('db down'))
      .mockResolvedValue(undefined);
    const cache = new HealthCache(probe, () => time, 2_000);

    expect(await cache.healthy()).toBe(false);
    time = 500;
    expect(await cache.healthy()).toBe(false);
    time = 2_500;
    expect(await cache.healthy()).toBe(true);
    expect(probe).toHaveBeenCalledTimes(2);
  });
});
