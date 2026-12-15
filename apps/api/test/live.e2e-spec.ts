import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { WebSocket } from 'ws';
import { AppModule } from '../src/app.module.js';
import { useLiveAdapter } from '../src/live/live.adapter.js';
import { LIVE_MAX_PAYLOAD_BYTES } from '../src/live/live.gateway.js';
import { LiveHub } from '../src/live/live-hub.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TurnstileService } from '../src/turnstile/turnstile.service.js';
import { assertLocalDatabase } from './support/local-database.js';

const PASSWORD = 'test-password-123';

type Received = { event: string; data: Record<string, unknown> };

// Live pop-ups (N2). All data is fake; users made here are deleted in afterAll
// (their notifications go with them). The hub's timers run too, but every
// check calls poll() itself so the test does not wait on them.
describe('Live notifications over WebSocket (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let hub: LiveHub;
  let hasher: PasswordHasher;
  let url: string;
  let origin: string;
  const base = 20000 + Math.floor(Math.random() * 40000);
  const phones: string[] = [];
  const sockets: WebSocket[] = [];

  async function makeUser(role: 'AGENT' | 'MANAGER') {
    const phone = `+2547118${String(base + phones.length).padStart(5, '0')}`;
    phones.push(phone);
    const user = await prisma.user.create({
      data: {
        name: `Live ${role} ${phones.length}`,
        phone,
        passwordHash: await hasher.hash(PASSWORD),
        role,
        status: 'ACTIVE',
      },
    });
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ phone, password: PASSWORD, turnstileToken: 'test-token' })
      .expect(200);
    const header = res.headers['set-cookie'] as unknown as string[];
    return { cookie: header[0]!.split(';')[0]!, userId: user.id };
  }

  // Resolves once the socket is open and the hub has it, or with the close
  // code if the server shut it.
  function connect(headers: Record<string, string>) {
    const socket = new WebSocket(url, { headers });
    sockets.push(socket);
    const received: Received[] = [];
    socket.on('message', (raw) => {
      received.push(JSON.parse(String(raw)) as Received);
    });
    const closed = new Promise<number>((resolve) => {
      socket.on('close', (code) => resolve(code));
    });
    return { socket, received, closed };
  }

  async function waitFor(check: () => boolean, ms = 3000) {
    const end = Date.now() + ms;
    while (!check()) {
      if (Date.now() > end) throw new Error('Timed out');
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }

  async function openFor(cookie: string) {
    const before = hub.size;
    const conn = connect({ Cookie: cookie, Origin: origin });
    await waitFor(() => hub.size === before + 1);
    return conn;
  }

  const notify = (userId: string, title: string) =>
    prisma.notification.create({
      data: { userId, type: 'ORDER_ASSIGNED', title, body: 'County only' },
    });

  beforeAll(async () => {
    assertLocalDatabase();
    hasher = new PasswordHasher({ logN: 10 });
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PasswordHasher)
      .useValue(hasher)
      .overrideProvider(TurnstileService)
      .useValue({ verify: vi.fn() })
      .compile();
    app = moduleRef.createNestApplication();
    useLiveAdapter(app);
    await app.listen(0, '127.0.0.1');
    // supertest's App type hides the Node server underneath.
    const server = app.getHttpServer() as unknown as Server;
    const { port } = server.address() as AddressInfo;
    url = `ws://127.0.0.1:${port}/live`;
    origin = `http://127.0.0.1:${port}`;
    prisma = moduleRef.get(PrismaService);
    hub = moduleRef.get(LiveHub);
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.terminate();
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { phone: { in: phones } } });
    await app.close();
  });

  it('closes a connection without a session (1008)', async () => {
    const { closed } = connect({ Origin: origin });
    expect(await closed).toBe(1008);
  });

  it('closes a connection with a bad cookie (1008)', async () => {
    const { closed } = connect({
      Cookie: 'sid=not-a-real-session',
      Origin: origin,
    });
    expect(await closed).toBe(1008);
  });

  it('ignores the cookie on a handshake from another site', async () => {
    const agent = await makeUser('AGENT');
    const { closed } = connect({
      Cookie: agent.cookie,
      Origin: 'https://evil.example',
    });
    expect(await closed).toBe(1008);
  });

  it('sends a new notification to its owner once, and to nobody else', async () => {
    const agent = await makeUser('AGENT');
    const other = await makeUser('AGENT');
    const mine = await openFor(agent.cookie);
    const theirs = await openFor(other.cookie);

    const row = await notify(agent.userId, 'New order for you');
    await hub.poll();
    await waitFor(() => mine.received.length === 1);
    await hub.poll();
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(mine.received).toHaveLength(1);
    expect(theirs.received).toHaveLength(0);
    const message = mine.received[0]!;
    expect(message.event).toBe('notification');
    expect(message.data['id']).toBe(row.id);
    expect(message.data['title']).toBe('New order for you');
    // Same allow-list as GET /notifications: no user id, no push state.
    expect(Object.keys(message.data).sort()).toEqual(
      ['body', 'createdAt', 'id', 'orderId', 'readAt', 'title', 'type'].sort(),
    );
  });

  it('does not replay notifications that existed before the connection', async () => {
    const agent = await makeUser('AGENT');
    await notify(agent.userId, 'Old one');
    const conn = await openFor(agent.cookie);
    await hub.poll();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(conn.received).toHaveLength(0);
  });

  it('does not send a notification that is already read', async () => {
    const manager = await makeUser('MANAGER');
    const conn = await openFor(manager.cookie);
    await prisma.notification.create({
      data: {
        userId: manager.userId,
        type: 'ORDER_PLACED',
        title: 'Read elsewhere',
        body: 'County only',
        readAt: new Date(),
      },
    });
    await hub.poll();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(conn.received).toHaveLength(0);
  });

  it('closes a signed-in socket that sends more than 1 KB (1009)', async () => {
    const agent = await makeUser('AGENT');
    const conn = await openFor(agent.cookie);
    conn.socket.send('x'.repeat(LIVE_MAX_PAYLOAD_BYTES + 1));
    expect(await conn.closed).toBe(1009);
  });

  it('keeps a signed-in socket open after a small message', async () => {
    const agent = await makeUser('AGENT');
    const conn = await openFor(agent.cookie);
    conn.socket.send('x'.repeat(LIVE_MAX_PAYLOAD_BYTES));
    conn.socket.ping();
    await new Promise<void>((resolve) => conn.socket.once('pong', () => resolve()));
    expect(conn.socket.readyState).toBe(WebSocket.OPEN);
  });

  it('closes the connection once the account is disabled', async () => {
    const agent = await makeUser('AGENT');
    const conn = await openFor(agent.cookie);
    await prisma.user.update({
      where: { id: agent.userId },
      data: { status: 'DISABLED' },
    });
    await hub.reauthenticate();
    expect(await conn.closed).toBe(1008);
  });
});
