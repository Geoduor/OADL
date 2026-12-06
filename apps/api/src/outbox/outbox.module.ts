import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ManagerOutboxController } from './manager-outbox.controller.js';
import { ManagerOutboxService } from './manager-outbox.service.js';
import { OutboxService } from './outbox.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [ManagerOutboxController],
  providers: [OutboxService, ManagerOutboxService],
  exports: [OutboxService],
})
export class OutboxModule {}
