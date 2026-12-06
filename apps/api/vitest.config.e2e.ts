import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    testTimeout: 30_000,
    hookTimeout: 30_000,
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // The test files share one database, and a status change notifies every
    // active manager in it. A manager that another file creates and deletes
    // at the same moment made the insert fail (notifications_userId_fkey),
    // which showed up as a random 500 on CI. One file at a time avoids that.
    // https://vitest.dev/config/fileparallelism
    fileParallelism: false,
    // Rate limiting is off in e2e tests (many requests from one IP).
    // test/rate-limit.e2e-spec.ts switches it back on.
    env: { RATE_LIMIT_DISABLED: 'true' },
  },
});
