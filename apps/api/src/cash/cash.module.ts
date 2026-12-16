import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import {
  AgentCashController,
  ManagerCashController,
} from './cash.controller.js';
import { CashService } from './cash.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [AgentCashController, ManagerCashController],
  providers: [CashService],
})
export class CashModule {}
