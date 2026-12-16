// /health is public and must not be rate limited: Render calls it about every
// 5 seconds and stops routing traffic to an instance whose checks fail
// (https://render.com/docs/health-checks; interval from Render staff:
// https://community.render.com/t/how-often-does-health-checks-happen/26175).
// So instead of a limit, the database answer is reused for a short time:
// however often /health is called, it runs at most one query per window
// (security review L5). Pure apart from the clock, so it is unit tested.

export const HEALTH_CACHE_MS = 2_000;

export class HealthCache {
  private checkedAt = Number.NEGATIVE_INFINITY;
  private result: Promise<boolean> | null = null;

  constructor(
    private readonly probe: () => Promise<void>,
    private readonly now: () => number = Date.now,
    private readonly windowMs: number = HEALTH_CACHE_MS,
  ) {}

  // True when the database answered. Calls that arrive while a query is
  // running, or within windowMs of the last one, share its result.
  healthy(): Promise<boolean> {
    const time = this.now();
    if (this.result && time - this.checkedAt < this.windowMs) {
      return this.result;
    }
    this.checkedAt = time;
    this.result = this.probe().then(
      () => true,
      () => false,
    );
    return this.result;
  }
}
