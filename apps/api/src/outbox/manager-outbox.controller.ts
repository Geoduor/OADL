import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { AuthUser } from '../auth/auth-types.js';
import { requireManager } from '../auth/require-role.js';
import {
  outboxListQuerySchema,
  type OutboxListQuery,
} from './manager-outbox.schemas.js';
import { ManagerOutboxService } from './manager-outbox.service.js';

// Manager-only: background work (Google Sheet, SMS) that gave up, with a
// "try again" button. Empty until a handler enqueues something.
@Controller('manager/outbox')
export class ManagerOutboxController {
  constructor(private readonly items: ManagerOutboxService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: outboxListQuerySchema }) query: OutboxListQuery,
  ) {
    requireManager(user);
    return this.items.list(query);
  }

  @Post(':id/retry')
  @HttpCode(200)
  async retry(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    requireManager(user);
    await this.items.retry(id);
    return { retried: true };
  }
}
