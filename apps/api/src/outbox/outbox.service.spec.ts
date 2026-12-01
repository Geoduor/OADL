import type { PrismaService } from '../prisma/prisma.service.js';
import { OutboxService } from './outbox.service.js';

// No database here: the stub throws if the service touches it.
const untouchedDatabase = new Proxy(
  {},
  {
    get() {
      throw new Error('The database must not be used');
    },
  },
) as PrismaService;

describe('OutboxService (no database)', () => {
  it('refuses a second handler for the same type', () => {
    const outbox = new OutboxService(untouchedDatabase);
    const handler = { type: 'SHEET_UPSERT_ORDER' as const, handle: vi.fn() };
    outbox.register(handler);
    expect(() => outbox.register(handler)).toThrow(
      'An outbox handler for SHEET_UPSERT_ORDER already exists',
    );
  });

  it('does nothing, and does not query, when no handler is registered', async () => {
    const outbox = new OutboxService(untouchedDatabase);
    await expect(outbox.processDue()).resolves.toBe(0);
  });
});
