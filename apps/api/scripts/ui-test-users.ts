import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { PasswordHasher } from '@nestjs/authentication';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

// Throwaway sign-in users for driving the portal in a browser on a LOCAL
// database (the run-portal skill, .claude/skills/run-portal/SKILL.md).
//
//   pnpm --filter api ui-test-users setup <creds.json>
//     creates "UI Check Manager" and two approved agents ("UI Check Agent
//     One" and "Two", first county by code) with one random password, and
//     writes {phone, password, agentPhone} to <creds.json> (the manager's
//     phone, and Agent One's, who shares the password). Keep that file
//     outside the repo.
//   pnpm --filter api ui-test-users cleanup
//     deletes those users again (by the fake phone prefix below).
//
// Refuses any database that is not on this machine: it is never for staging
// or production (AGENTS.md section 6: no default or shared accounts). The
// names are fake; the password is never printed.

const PREFIX = '+25479999'; // the test users' phones are +2547999900NN
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

async function main() {
  const [mode, out] = process.argv.slice(2);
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
  if (!LOCAL_HOSTS.has(host) || process.env['NODE_ENV'] === 'production') {
    console.error(
      `Refused: ${host} is not a local database. Nothing was changed.`,
    );
    process.exitCode = 1;
    return;
  }
  if (mode !== 'setup' && mode !== 'cleanup') {
    console.error(
      'Usage: ui-test-users setup <creds.json> | ui-test-users cleanup',
    );
    process.exitCode = 1;
    return;
  }
  if (mode === 'setup' && !out) {
    console.error('Give the path of the credentials file to write.');
    process.exitCode = 1;
    return;
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
  });
  try {
    const users = await prisma.user.findMany({
      where: { phone: { startsWith: PREFIX } },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);

    if (mode === 'cleanup') {
      const busy = await prisma.agent.count({
        where: {
          userId: { in: ids },
          OR: [
            { orders: { some: {} } },
            { history: { some: {} } },
            { payments: { some: {} } },
            { stockMovements: { some: {} } },
          ],
        },
      });
      if (busy > 0) {
        console.error(
          'Refused: a test agent has orders, history, payments or stock moves. ' +
            'Clear those first (pnpm --filter api clear-test-data). Nothing was deleted.',
        );
        process.exitCode = 1;
        return;
      }
      const count = await prisma.$transaction(async (tx) => {
        await tx.agent.deleteMany({ where: { userId: { in: ids } } }); // counties cascade
        await tx.session.deleteMany({ where: { userId: { in: ids } } });
        await tx.notification.deleteMany({ where: { userId: { in: ids } } });
        return (await tx.user.deleteMany({ where: { id: { in: ids } } })).count;
      });
      console.log(`Deleted ${count} test users.`);
      return;
    }

    if (ids.length > 0) {
      console.error(
        'Test users already exist: run cleanup first. Nothing was changed.',
      );
      process.exitCode = 1;
      return;
    }
    const password = randomBytes(12).toString('base64url');
    const passwordHash = await new PasswordHasher().hash(password);
    const county = await prisma.county.findFirstOrThrow({
      orderBy: { code: 'asc' },
    });
    await prisma.$transaction(async (tx) => {
      await tx.user.create({
        data: {
          name: 'UI Check Manager',
          phone: `${PREFIX}0001`,
          passwordHash,
          role: 'MANAGER',
          status: 'ACTIVE',
        },
      });
      for (const [n, name] of [
        [2, 'UI Check Agent One'],
        [3, 'UI Check Agent Two'],
      ] as const) {
        const user = await tx.user.create({
          data: {
            name,
            phone: `${PREFIX}000${n}`,
            passwordHash,
            role: 'AGENT',
            status: 'ACTIVE',
          },
        });
        await tx.agent.create({
          data: {
            userId: user.id,
            displayName: name,
            counties: { create: [{ countyId: county.id }] },
          },
        });
      }
    });
    writeFileSync(
      out!,
      JSON.stringify({
        phone: `${PREFIX}0001`,
        password,
        agentPhone: `${PREFIX}0002`,
      }),
    );
    console.log('Created the test manager and two test agents.');
  } finally {
    await prisma.$disconnect();
  }
}

await main();
