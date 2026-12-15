import type { IncomingMessage } from 'node:http';
import { Logger } from '@nestjs/common';
import { WsAuthenticator } from '@nestjs/authentication';
import { type OnGatewayConnection, WebSocketGateway } from '@nestjs/websockets';
import type { WebSocket } from 'ws';
import type { AuthUser } from '../auth/auth-types.js';
import { LiveHub } from './live-hub.js';

// wss://<api>/live (through the portal: /api/live). Server to client only: the
// portal never sends anything, and there are no message handlers.
//
// Sign-in: the session cookie of the upgrade request, checked by the auth
// package's WsAuthenticator (Nest runs no guards on connect). The package
// ignores the cookie on a handshake from another site unless its origin is in
// CORS_ORIGINS (cross-site WebSocket hijacking), so such a socket is closed
// with 1008.
// Sources, read 2026-12-10: https://docs.nestjs.com/websockets/gateways and
// the @nestjs/authentication 0.1.7 WsAuthenticator docs.
//
// maxPayload: the portal never sends on this socket, so a message over 1 KB is
// refused and the socket closed (1009). This is extra protection on top of the
// ws 8.23 fix for GHSA-37g9-w4hg-h9qr (ping flood memory exhaustion). Nest's
// WsAdapter passes gateway options through to the ws server.
export const LIVE_MAX_PAYLOAD_BYTES = 1024;

@WebSocketGateway({ path: '/live', maxPayload: LIVE_MAX_PAYLOAD_BYTES })
export class LiveGateway implements OnGatewayConnection {
  private readonly logger = new Logger(LiveGateway.name);

  constructor(
    private readonly wsAuth: WsAuthenticator,
    private readonly hub: LiveHub,
  ) {}

  // Nest drops the promise this returns, so it must never reject.
  async handleConnection(
    client: WebSocket,
    request: IncomingMessage,
  ): Promise<void> {
    try {
      const result = await this.wsAuth.authenticateConnection(client, request);
      if (!result) {
        return; // Already closed with 1008.
      }
      // The package types the user as unknown here; the only provider
      // registered is SessionAuth, whose user is AuthUser.
      const user = result.user as AuthUser;
      await this.hub.add(user.id, client);
    } catch (error) {
      this.logger.warn(
        `Live connection setup failed: ${(error as Error).name}`,
      );
      client.close(1011, 'Internal Error');
    }
  }
}
