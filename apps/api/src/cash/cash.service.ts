import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { nairobiDayStart, nairobiToday } from '../time/nairobi.js';
import {
  expenseDayAllowed,
  heldFromEarlierDays,
  parseCountFrom,
  stillHeld,
} from './cash-balance.js';
import type {
  RecordExpenseInput,
  RecordHandoverInput,
} from './cash.schemas.js';

type Db = PrismaService | Prisma.TransactionClient;

const DAY_MS = 86_400_000;
// How many days of expenses and hand-overs the screens list.
const RECENT_DAYS = 14;
// D69: the agent sends the day's money by M-Pesa before 9 PM Nairobi time.
export const SEND_BY = '21:00';

const expenseSelect = {
  id: true,
  amountKes: true,
  reason: true,
  spentOn: true,
  createdAt: true,
} as const;

const handoverSelect = {
  id: true,
  amountKes: true,
  mpesaCode: true,
  createdAt: true,
  confirmedAt: true,
} as const;

interface Balance {
  collectedKes: number;
  expensesKes: number;
  sentKes: number;
  waitingConfirmKes: number;
  heldKes: number;
  heldFromEarlierDaysKes: number;
  today: { collectedKes: number; expensesKes: number; sentKes: number };
}

const dayOf = (value: Date) => value.toISOString().slice(0, 10);

// D69 cash hand-over. Customers pay the agent (D34); each evening the agent
// records the day's expenses and sends the rest by M-Pesa; the manager
// confirms receipt. The app shows what each agent still holds, and flags to
// the manager whatever is still held from earlier days.
//
// Rows are never edited or deleted. TODO(confirm): how a wrong expense or
// hand-over is corrected (today only the developer can, in the database).
@Injectable()
export class CashService {
  constructor(private readonly prisma: PrismaService) {}

  private countFrom(): string | null {
    return parseCountFrom(process.env['CASH_COUNT_FROM']);
  }

  private async agentFor(userId: string) {
    const agent = await this.prisma.agent.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!agent) throw new ForbiddenException();
    return agent;
  }

  // Sums for a set of agents (all agents when ids is null).
  private async balances(
    db: Db,
    agentIds: string[] | null,
    now: Date,
  ): Promise<Map<string, Balance>> {
    const countFrom = this.countFrom();
    const fromInstant = countFrom ? nairobiDayStart(countFrom) : undefined;
    const fromDay = countFrom ? new Date(`${countFrom}T00:00:00Z`) : undefined;
    const today = nairobiToday(now);
    const todayStart = nairobiDayStart(today);
    const todayDay = new Date(`${today}T00:00:00Z`);
    const agentFilter = agentIds ? { agentId: { in: agentIds } } : {};

    const [paid, paidBefore, spent, spentBefore, sent, unconfirmed, sentToday] =
      await Promise.all([
        db.payment.groupBy({
          by: ['agentId'],
          where: {
            ...agentFilter,
            ...(fromInstant ? { createdAt: { gte: fromInstant } } : {}),
          },
          _sum: { amountKes: true },
        }),
        db.payment.groupBy({
          by: ['agentId'],
          where: {
            ...agentFilter,
            createdAt: {
              ...(fromInstant ? { gte: fromInstant } : {}),
              lt: todayStart,
            },
          },
          _sum: { amountKes: true },
        }),
        db.agentExpense.groupBy({
          by: ['agentId'],
          where: {
            ...agentFilter,
            ...(fromDay ? { spentOn: { gte: fromDay } } : {}),
          },
          _sum: { amountKes: true },
        }),
        db.agentExpense.groupBy({
          by: ['agentId'],
          where: {
            ...agentFilter,
            spentOn: { ...(fromDay ? { gte: fromDay } : {}), lt: todayDay },
          },
          _sum: { amountKes: true },
        }),
        db.cashHandover.groupBy({
          by: ['agentId'],
          where: {
            ...agentFilter,
            ...(fromInstant ? { createdAt: { gte: fromInstant } } : {}),
          },
          _sum: { amountKes: true },
        }),
        db.cashHandover.groupBy({
          by: ['agentId'],
          where: {
            ...agentFilter,
            confirmedAt: null,
            ...(fromInstant ? { createdAt: { gte: fromInstant } } : {}),
          },
          _sum: { amountKes: true },
        }),
        db.cashHandover.groupBy({
          by: ['agentId'],
          where: { ...agentFilter, createdAt: { gte: todayStart } },
          _sum: { amountKes: true },
        }),
      ]);

    const sums = (
      rows: { agentId: string; _sum: { amountKes: number | null } }[],
    ) => new Map(rows.map((row) => [row.agentId, row._sum.amountKes ?? 0]));
    const collected = sums(paid);
    const collectedBefore = sums(paidBefore);
    const expenses = sums(spent);
    const expensesBefore = sums(spentBefore);
    const sentAll = sums(sent);
    const waiting = sums(unconfirmed);
    const sentNow = sums(sentToday);

    const ids = agentIds ?? [
      ...new Set([...collected.keys(), ...expenses.keys(), ...sentAll.keys()]),
    ];
    const result = new Map<string, Balance>();
    for (const id of ids) {
      const totals = {
        collectedKes: collected.get(id) ?? 0,
        expensesKes: expenses.get(id) ?? 0,
        sentKes: sentAll.get(id) ?? 0,
      };
      const before = {
        collectedKes: collectedBefore.get(id) ?? 0,
        expensesKes: expensesBefore.get(id) ?? 0,
      };
      result.set(id, {
        ...totals,
        waitingConfirmKes: waiting.get(id) ?? 0,
        heldKes: stillHeld(totals),
        heldFromEarlierDaysKes: heldFromEarlierDays(before, totals.sentKes),
        today: {
          collectedKes: totals.collectedKes - before.collectedKes,
          expensesKes: totals.expensesKes - before.expensesKes,
          sentKes: sentNow.get(id) ?? 0,
        },
      });
    }
    return result;
  }

  private emptyBalance(): Balance {
    return {
      collectedKes: 0,
      expensesKes: 0,
      sentKes: 0,
      waitingConfirmKes: 0,
      heldKes: 0,
      heldFromEarlierDaysKes: 0,
      today: { collectedKes: 0, expensesKes: 0, sentKes: 0 },
    };
  }

  // The agent's own cash screen.
  async forAgent(userId: string, now = new Date()) {
    const agent = await this.agentFor(userId);
    const balance =
      (await this.balances(this.prisma, [agent.id], now)).get(agent.id) ??
      this.emptyBalance();
    const since = new Date(now.getTime() - RECENT_DAYS * DAY_MS);
    const [expenses, handovers] = await Promise.all([
      this.prisma.agentExpense.findMany({
        where: { agentId: agent.id, createdAt: { gte: since } },
        select: expenseSelect,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.cashHandover.findMany({
        where: { agentId: agent.id, createdAt: { gte: since } },
        select: handoverSelect,
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return {
      countFrom: this.countFrom(),
      day: nairobiToday(now),
      sendBy: SEND_BY,
      ...balance,
      expenses: expenses.map((row) => ({
        ...row,
        spentOn: dayOf(row.spentOn),
      })),
      handovers,
    };
  }

  async recordExpense(
    userId: string,
    input: RecordExpenseInput,
    now = new Date(),
  ) {
    const agent = await this.agentFor(userId);
    const today = nairobiToday(now);
    const spentOn = input.spentOn ?? today;
    if (!expenseDayAllowed(spentOn, today)) {
      throw new BadRequestException('Record expenses for today or yesterday');
    }
    return this.prisma
      .$transaction(async (tx) => {
        await this.lockAgent(tx, agent.id);
        await this.refuseMoreThanHeld(tx, agent.id, input.amountKes, now);
        return tx.agentExpense.create({
          data: {
            agentId: agent.id,
            amountKes: input.amountKes,
            reason: input.reason,
            spentOn: new Date(`${spentOn}T00:00:00Z`),
            recordedByUserId: userId,
          },
          select: expenseSelect,
        });
      })
      .then((row) => ({ ...row, spentOn: dayOf(row.spentOn) }));
  }

  async recordHandover(
    userId: string,
    input: RecordHandoverInput,
    now = new Date(),
  ) {
    const agent = await this.agentFor(userId);
    return this.prisma.$transaction(async (tx) => {
      await this.lockAgent(tx, agent.id);
      await this.refuseMoreThanHeld(tx, agent.id, input.amountKes, now);
      return tx.cashHandover.create({
        data: {
          agentId: agent.id,
          amountKes: input.amountKes,
          mpesaCode: input.mpesaCode ?? null,
          recordedByUserId: userId,
        },
        select: handoverSelect,
      });
    });
  }

  // One write at a time per agent, so two quick taps cannot both pass the
  // "more than you hold" check.
  private async lockAgent(tx: Prisma.TransactionClient, agentId: string) {
    await tx.$queryRaw`SELECT id FROM agents WHERE id = ${agentId} FOR UPDATE`;
  }

  private async refuseMoreThanHeld(
    tx: Prisma.TransactionClient,
    agentId: string,
    amountKes: number,
    now: Date,
  ) {
    const held =
      (await this.balances(tx, [agentId], now)).get(agentId)?.heldKes ?? 0;
    if (amountKes > held) {
      throw new BadRequestException({
        message: `That is more than you hold (KES ${held})`,
        code: 'MORE_THAN_HELD',
        heldKes: held,
      });
    }
  }

  // The manager's view: every agent who has handled money, the hand-overs
  // waiting for confirmation and the last two weeks of expenses.
  async forManager(now = new Date()) {
    const balances = await this.balances(this.prisma, null, now);
    const since = new Date(now.getTime() - RECENT_DAYS * DAY_MS);
    const [agents, waiting, expenses] = await Promise.all([
      this.prisma.agent.findMany({
        where: { id: { in: [...balances.keys()] } },
        select: { id: true, userId: true, displayName: true },
      }),
      this.prisma.cashHandover.findMany({
        where: { confirmedAt: null },
        select: {
          ...handoverSelect,
          agent: { select: { displayName: true, userId: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.agentExpense.findMany({
        where: { createdAt: { gte: since } },
        select: {
          ...expenseSelect,
          agent: { select: { displayName: true, userId: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    ]);
    const rows = agents
      .map((agent) => ({
        agentUserId: agent.userId,
        agentName: agent.displayName,
        ...balances.get(agent.id)!,
      }))
      .sort(
        (a, b) =>
          b.heldFromEarlierDaysKes - a.heldFromEarlierDaysKes ||
          a.agentName.localeCompare(b.agentName),
      );
    const flatten = <
      T extends { agent: { displayName: string; userId: string } },
    >(
      row: T,
    ) => {
      const { agent, ...rest } = row;
      return {
        ...rest,
        agentName: agent.displayName,
        agentUserId: agent.userId,
      };
    };
    return {
      countFrom: this.countFrom(),
      day: nairobiToday(now),
      sendBy: SEND_BY,
      agents: rows,
      waitingConfirm: waiting.map(flatten),
      expenses: expenses.map((row) => ({
        ...flatten(row),
        spentOn: dayOf(row.spentOn),
      })),
    };
  }

  async confirmHandover(managerUserId: string, id: string, now = new Date()) {
    const updated = await this.prisma.cashHandover.updateMany({
      where: { id, confirmedAt: null },
      data: { confirmedAt: now, confirmedByUserId: managerUserId },
    });
    if (updated.count === 0) {
      const exists = await this.prisma.cashHandover.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!exists) throw new NotFoundException();
      throw new ConflictException('Already confirmed');
    }
    return this.prisma.cashHandover.findUniqueOrThrow({
      where: { id },
      select: handoverSelect,
    });
  }
}
