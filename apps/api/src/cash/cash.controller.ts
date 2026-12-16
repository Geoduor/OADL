import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { AuthUser } from '../auth/auth-types.js';
import { requireAgent, requireManager } from '../auth/require-role.js';
import {
  recordExpenseSchema,
  recordHandoverSchema,
  type RecordExpenseInput,
  type RecordHandoverInput,
} from './cash.schemas.js';
import { CashService } from './cash.service.js';

// D69: the agent's own money. Every call is scoped to the signed-in agent.
@Controller('agent/cash')
export class AgentCashController {
  constructor(private readonly cash: CashService) {}

  @Get()
  mine(@CurrentUser() user: AuthUser) {
    requireAgent(user);
    return this.cash.forAgent(user.id);
  }

  @Post('expenses')
  expense(
    @CurrentUser() user: AuthUser,
    @Body({ schema: recordExpenseSchema }) body: RecordExpenseInput,
  ) {
    requireAgent(user);
    return this.cash.recordExpense(user.id, body);
  }

  @Post('handovers')
  handover(
    @CurrentUser() user: AuthUser,
    @Body({ schema: recordHandoverSchema }) body: RecordHandoverInput,
  ) {
    requireAgent(user);
    return this.cash.recordHandover(user.id, body);
  }
}

// D69: the manager sees what every agent holds and confirms money received.
@Controller('manager/cash')
export class ManagerCashController {
  constructor(private readonly cash: CashService) {}

  @Get()
  all(@CurrentUser() user: AuthUser) {
    requireManager(user);
    return this.cash.forManager();
  }

  @Post('handovers/:id/confirm')
  @HttpCode(200)
  confirm(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    requireManager(user);
    return this.cash.confirmHandover(user.id, id);
  }
}
