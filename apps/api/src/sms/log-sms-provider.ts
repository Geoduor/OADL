import { Logger } from '@nestjs/common';
import type { SmsProvider } from './sms-provider.js';

// Sends nothing. For staging and local runs, so test data never reaches a real
// phone. Logs only that a message was handled, never the number or the text.
export class LogSmsProvider implements SmsProvider {
  private readonly logger = new Logger('SMS (log only)');

  send(): Promise<void> {
    this.logger.log('SMS handled but not sent (SMS_PROVIDER=log)');
    return Promise.resolve();
  }
}
