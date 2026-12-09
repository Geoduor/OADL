import { Module, type OnModuleInit } from '@nestjs/common';
import { OutboxModule } from '../outbox/outbox.module.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { SheetsGateway } from './sheets-gateway.js';
import { SheetsOutboxHandler } from './sheets-outbox.handler.js';
import { SheetsService } from './sheets.service.js';

// One-way Google Sheet sync (D12, D51, D52, D58). Switched on by environment
// variables (docs/DEPLOYMENT.md); without them nothing is queued and no
// handler runs.
@Module({
  imports: [PrismaModule, OutboxModule],
  providers: [SheetsService, SheetsGateway, SheetsOutboxHandler],
  exports: [SheetsService],
})
export class SheetsModule implements OnModuleInit {
  constructor(
    private readonly outbox: OutboxService,
    private readonly handler: SheetsOutboxHandler,
    private readonly gateway: SheetsGateway,
  ) {}

  onModuleInit(): void {
    if (this.gateway.isEnabled()) this.outbox.register(this.handler);
  }
}
