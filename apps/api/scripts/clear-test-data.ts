import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

// Clears test orders from a database before real use (Geofry, 2026-12-09).
//
// Deletes: every order with its items, status history, payments, returns,
// stock moves (so every agent's stock goes back to zero), notifications and
// outbox tasks (SMS and sheet sync), plus every agent expense and cash
// hand-over (so no agent shows cash still held).
// Keeps: users and sessions (manager and agents can still sign in), agents
// with their counties and duty status, products and prices, counties, and
// phone alert devices.
//
// Safe by default:
//   pnpm --filter api clear-test-data
//     only COUNTS what would be deleted, and prints the database host.
//   CONFIRM_DATABASE_HOST=<that host> pnpm --filter api clear-test-data -- --delete
//     deletes, in one transaction, only if the host matches DATABASE_URL.
//
// It prints table names and counts only, never row contents (AGENTS.md
// section 6). It cannot be undone: take a backup first (docs/DEPLOYMENT.md).

async function main() {
  const url = process.env['DATABASE_URL'];
  if (!url) {
    console.error('DATABASE_URL is not set.');
    process.exitCode = 1;
    return;
  }
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    console.error('DATABASE_URL is not a valid URL.');
    process.exitCode = 1;
    return;
  }
  const deleting = process.argv.includes('--delete');

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
  });
  try {
    const counts = await countAll(prisma);
    console.log(`Database host: ${host}`);
    for (const [table, count] of Object.entries(counts)) {
      console.log(`  ${table}: ${count}`);
    }

    if (!deleting) {
      console.log(
        '\nNothing was deleted (count only). To delete, run again with --delete',
        `and CONFIRM_DATABASE_HOST=${host}`,
      );
      return;
    }
    if (process.env['CONFIRM_DATABASE_HOST'] !== host) {
      console.error(
        `\nRefused: set CONFIRM_DATABASE_HOST=${host} to confirm this database. Nothing was deleted.`,
      );
      process.exitCode = 1;
      return;
    }

    // Children before parents, so no foreign key blocks a delete.
    await prisma.$transaction([
      prisma.notification.deleteMany({}),
      prisma.outboxItem.deleteMany({}),
      prisma.payment.deleteMany({}),
      prisma.orderReturn.deleteMany({}),
      prisma.stockMovement.deleteMany({}),
      prisma.agentExpense.deleteMany({}),
      prisma.cashHandover.deleteMany({}),
      prisma.orderStatusHistory.deleteMany({}),
      prisma.orderItem.deleteMany({}),
      prisma.order.deleteMany({}),
    ]);

    const after = await countAll(prisma);
    const left = Object.values(after).reduce((sum, count) => sum + count, 0);
    console.log(`\nDeleted. Rows left in these tables: ${left}`);
    if (left !== 0) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

async function countAll(prisma: PrismaClient) {
  const [
    orders,
    orderItems,
    history,
    payments,
    returns,
    stockMoves,
    expenses,
    handovers,
    notifications,
    outbox,
  ] = await Promise.all([
    prisma.order.count(),
    prisma.orderItem.count(),
    prisma.orderStatusHistory.count(),
    prisma.payment.count(),
    prisma.orderReturn.count(),
    prisma.stockMovement.count(),
    prisma.agentExpense.count(),
    prisma.cashHandover.count(),
    prisma.notification.count(),
    prisma.outboxItem.count(),
  ]);
  return {
    orders,
    order_items: orderItems,
    order_status_history: history,
    payments,
    order_returns: returns,
    stock_movements: stockMoves,
    agent_expenses: expenses,
    cash_handovers: handovers,
    notifications,
    outbox_items: outbox,
  };
}

void main();
