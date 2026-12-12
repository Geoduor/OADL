import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { WsAuthenticator } from '@nestjs/authentication';
import { WebSocket } from 'ws';
import { notificationSelect } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from '../auth/auth-types.js';

// How often the hub looks for new notifications of connected users.
// TODO(confirm): 2 seconds is the assistant's choice, not a client rule.
export const LIVE_POLL_MS = 2000;
// A notification is written in the same transaction as the order change, and
// its createdAt is the transaction's start time, so it can appear in the table
// a little after that time. Looking back a few minutes (and remembering what
// each connection was sent) catches it without sending anything twice.
const LOOKBACK_MS = 5 * 60 * 1000;
// Render recommends keepalive pings; its example uses 30 seconds.
// https://render.com/docs/websocket (read 2026-12-10)
const HEARTBEAT_MS = 30_000;
// A signed-out, disabled or deleted user loses the connection within this time.
const REAUTH_MS = 60_000;
// Tabs and devices per user; more is refused (close code 1013, try later).
const MAX_PER_USER = 10;
const BATCH = 500;

interface Connection {
  userId: string;
  // Notification id to its createdAt (ms), pruned after LOOKBACK_MS.
  sent: Map<string, number>;
  alive: boolean;
}

// What a connection receives. The same allow-list as GET /notifications:
// order number and county only, never customer details.
export interface LiveMessage {
  event: 'notification';
  data: {
    id: string;
    type: string;
    title: string;
    body: string;
    orderId: string | null;
    readAt: Date | null;
    createdAt: Date;
  };
}

// The live pop-up (N2). The stored notification stays the source of truth:
// this only tells an open portal about new rows sooner than its 20-second
// check. It reads committed rows, so it never touches an order, and each API
// instance serves only its own connections (Render may run more than one).
@Injectable()
export class LiveHub implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LiveHub.name);
  private readonly connections = new Map<WebSocket, Connection>();
  private timers: NodeJS.Timeout[] = [];
  private polling = false;
  private reauthing = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly wsAuth: WsAuthenticator,
  ) {}

  onModuleInit(): void {
    const every = (ms: number, run: () => Promise<void> | void) => {
      const timer = setInterval(() => void run(), ms);
      timer.unref();
      this.timers.push(timer);
    };
    every(LIVE_POLL_MS, () => this.poll());
    every(HEARTBEAT_MS, () => this.heartbeat());
    every(REAUTH_MS, () => this.reauthenticate());
  }

  onModuleDestroy(): void {
    for (const timer of this.timers) clearInterval(timer);
    this.timers = [];
  }

  get size(): number {
    return this.connections.size;
  }

  // Called once the socket's user is known. Notifications that already exist
  // are marked as sent, so a reconnect does not pop up old alerts again.
  async add(userId: string, socket: WebSocket): Promise<void> {
    const mine = [...this.connections.values()].filter(
      (connection) => connection.userId === userId,
    );
    if (mine.length >= MAX_PER_USER) {
      socket.close(1013, 'Too many connections');
      return;
    }
    const existing = await this.prisma.notification.findMany({
      where: { userId, createdAt: { gte: this.since() } },
      select: { id: true, createdAt: true },
      take: BATCH,
    });
    if (socket.readyState !== WebSocket.OPEN) {
      return;
    }
    const sent = new Map(
      existing.map((row) => [row.id, row.createdAt.getTime()] as const),
    );
    const connection: Connection = { userId, sent, alive: true };
    this.connections.set(socket, connection);
    socket.on('pong', () => {
      connection.alive = true;
    });
    socket.on('close', () => {
      this.connections.delete(socket);
    });
  }

  // Public for tests: one round of "send what is new".
  async poll(): Promise<void> {
    if (this.polling || this.connections.size === 0) return;
    this.polling = true;
    try {
      const userIds = [
        ...new Set([...this.connections.values()].map((c) => c.userId)),
      ];
      const rows = await this.prisma.notification.findMany({
        where: {
          userId: { in: userIds },
          readAt: null,
          createdAt: { gte: this.since() },
        },
        select: { ...notificationSelect, userId: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: BATCH,
      });
      const cutoff = this.since().getTime();
      for (const [socket, connection] of this.connections) {
        for (const { userId, ...data } of rows) {
          if (userId !== connection.userId || connection.sent.has(data.id)) {
            continue;
          }
          connection.sent.set(data.id, data.createdAt.getTime());
          if (socket.readyState === WebSocket.OPEN) {
            const message: LiveMessage = { event: 'notification', data };
            socket.send(JSON.stringify(message));
          }
        }
        for (const [id, createdAt] of connection.sent) {
          if (createdAt < cutoff) connection.sent.delete(id);
        }
      }
    } catch (error) {
      // No ids or customer details in the log, only that the round failed.
      this.logger.warn(
        `Live notification check failed: ${(error as Error).name}`,
      );
    } finally {
      this.polling = false;
    }
  }

  // A socket that did not answer the last ping is dead (a phone that lost its
  // network): drop it so the map does not grow.
  heartbeat(): void {
    for (const [socket, connection] of this.connections) {
      if (!connection.alive) {
        socket.terminate();
        this.connections.delete(socket);
        continue;
      }
      connection.alive = false;
      socket.ping();
    }
  }

  // Sessions are checked again with the cookie of the upgrade request, which
  // WsAuthenticator kept on the socket. A failed check closes the socket with
  // 1008 (signed out, disabled, manager's 7 days up); a different user (should
  // not happen) is closed too.
  async reauthenticate(): Promise<void> {
    if (this.reauthing) return;
    this.reauthing = true;
    try {
      for (const [socket, connection] of this.connections) {
        const result = await this.wsAuth.authenticateConnection(socket);
        const user = result?.user as AuthUser | undefined;
        if (user && user.id !== connection.userId) {
          socket.close(1008, 'Unauthorized');
        }
      }
    } finally {
      this.reauthing = false;
    }
  }

  private since(): Date {
    return new Date(Date.now() - LOOKBACK_MS);
  }
}
