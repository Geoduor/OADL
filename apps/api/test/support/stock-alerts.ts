import type { PrismaService } from '../../src/prisma/prisma.service.js';

// A stock alert (STOCK_SHORT) goes to every manager in the database, not
// only the test's own, and has no order or agent id, so a test file's usual
// cleanup (by order or by user) leaves it behind on the developer's real
// local managers. This deletes the alerts a test file caused: written since
// it started and naming one of its agents. Both conditions are needed:
// "Test Agent" is also a common name for a real local agent.
export async function deleteStockAlerts(
  prisma: Pick<PrismaService, 'notification'>,
  since: Date,
  agentNames: readonly string[],
): Promise<void> {
  const names = [...new Set(agentNames)];
  if (names.length === 0) {
    return;
  }
  await prisma.notification.deleteMany({
    where: {
      type: 'STOCK_SHORT',
      createdAt: { gte: since },
      OR: names.map((name) => ({ body: { startsWith: `${name} needs ` } })),
    },
  });
}
