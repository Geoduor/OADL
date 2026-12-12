import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { LiveGateway } from './live.gateway.js';
import { LiveHub } from './live-hub.js';

// N2: live in-app pop-ups over a WebSocket. Needs useLiveAdapter(app).
@Module({
  imports: [PrismaModule],
  providers: [LiveGateway, LiveHub],
})
export class LiveModule {}
