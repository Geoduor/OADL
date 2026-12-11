import type { INestApplication } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';

// Gateways use the plain `ws` library (N2). Without an adapter Nest falls back
// to Socket.IO, which is not installed, so every app that loads AppModule
// (main.ts and the e2e tests) must call this before init() or listen().
// Source, read 2026-12-10: https://docs.nestjs.com/websockets/adapter
export function useLiveAdapter(app: INestApplication): void {
  app.useWebSocketAdapter(new WsAdapter(app));
}
