import { Module, type OnModuleInit } from '@nestjs/common';
import { OutboxModule } from '../outbox/outbox.module.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { SmsOutboxHandler } from './sms-outbox.handler.js';
import { SmsSender } from './sms-sender.js';
import { SmsService } from './sms.service.js';

// Customer and agent SMS (D54, D56). Switched on by environment variables
// (docs/DEPLOYMENT.md); without them nothing is queued and no handler runs.
@Module({
  imports: [PrismaModule, OutboxModule],
  providers: [SmsService, SmsSender, SmsOutboxHandler],
  exports: [SmsService],
})
export class SmsModule implements OnModuleInit {
  constructor(
    private readonly outbox: OutboxService,
    private readonly handler: SmsOutboxHandler,
    private readonly sender: SmsSender,
  ) {}

  onModuleInit(): void {
    if (this.sender.isEnabled()) this.outbox.register(this.handler);
  }
}
