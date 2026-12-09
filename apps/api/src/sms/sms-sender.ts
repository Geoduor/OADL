import { Injectable } from '@nestjs/common';
import { CelcomSmsProvider } from './celcom-sms-provider.js';
import { LogSmsProvider } from './log-sms-provider.js';
import { smsConfig } from './sms.config.js';
import type { SmsProvider } from './sms-provider.js';

// The only place that picks and calls the SMS provider. Kept behind a class
// so tests can replace it and never send anything real (same idea as
// PushSender).
@Injectable()
export class SmsSender {
  private provider: SmsProvider | null | undefined;

  isEnabled(): boolean {
    return this.resolve() !== null;
  }

  async send(to: string, text: string): Promise<void> {
    const provider = this.resolve();
    if (!provider) throw new Error('SMS is not configured');
    await provider.send(to, text);
  }

  private resolve(): SmsProvider | null {
    if (this.provider === undefined) {
      const config = smsConfig();
      if (!config) this.provider = null;
      else if (config.provider === 'log') this.provider = new LogSmsProvider();
      else this.provider = new CelcomSmsProvider(config);
    }
    return this.provider;
  }
}
