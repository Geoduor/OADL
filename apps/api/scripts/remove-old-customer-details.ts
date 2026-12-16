import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { removeOldCustomerDetails } from '../src/orders/remove-old-customer-details.js';

// D66: removes the name, phone and location of customers whose last order is
// more than 2 years old. Order records stay.
//
// Safe by default:
//   pnpm --filter api remove-old-customer-details
//     only COUNTS the customers and orders it would change, and prints the
//     database host.
//   CONFIRM_DATABASE_HOST=<that host> pnpm --filter api remove-old-customer-details -- --apply
//     changes them, only if the host matches DATABASE_URL.
//
// Not scheduled: someone runs it by hand. It prints counts only, never names
// or numbers (AGENTS.md section 6). It cannot be undone: take a backup first
// (docs/DEPLOYMENT.md).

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
  const apply = process.argv.includes('--apply');
  if (apply && process.env['CONFIRM_DATABASE_HOST'] !== host) {
    console.error(
      `Refused: set CONFIRM_DATABASE_HOST=${host} to confirm this database. Nothing was changed.`,
    );
    process.exitCode = 1;
    return;
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
  });
  try {
    const result = await removeOldCustomerDetails(prisma, { apply });
    console.log(`Database host: ${host}`);
    console.log(`  customers with no order in 2 years: ${result.customers}`);
    console.log(
      `  orders ${result.applied ? 'changed' : 'that would change'}: ${result.orders}`,
    );
    if (!result.applied && result.customers > 0) {
      console.log(
        `\nNothing was changed (count only). To change them, run again with --apply and CONFIRM_DATABASE_HOST=${host}`,
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main();
