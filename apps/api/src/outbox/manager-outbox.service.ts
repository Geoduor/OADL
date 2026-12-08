import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { OutboxListQuery } from './manager-outbox.schemas.js';
import { OutboxService } from './outbox.service.js';

// What the manager sees of an outbox item. An explicit allow-list: the
// payload is never returned, and the only order field is the order number
// (no customer name, phone or address, AGENTS.md section 6).
const itemSelect = {
  id: true,
  type: true,
  status: true,
  attempts: true,
  nextAttemptAt: true,
  lastError: true,
  createdAt: true,
  order: { select: { id: true, orderNo: true } },
} as const;

@Injectable()
export class ManagerOutboxService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
  ) {}

  async list(query: OutboxListQuery) {
    const where = { status: query.status };
    const [total, items] = await Promise.all([
      this.prisma.outboxItem.count({ where }),
      this.prisma.outboxItem.findMany({
        where,
        select: itemSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: query.limit,
      }),
    ]);
    return { total, items };
  }

  // 404 for an unknown id, 409 when the item is not in the failed state
  // (for example it was already retried and is waiting).
  async retry(id: string): Promise<void> {
    if (await this.outbox.retry(id)) {
      return;
    }
    const exists = await this.prisma.outboxItem.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) {
      throw new NotFoundException('Item not found');
    }
    throw new ConflictException('Only a failed item can be tried again');
  }
}
