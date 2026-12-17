import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import type { AuthUser } from '../src/auth/auth-types.js';
import { AgentsService } from '../src/agents/agents.service.js';
import { OrderStatusService } from '../src/orders/order-status.service.js';
import { OutboxService } from '../src/outbox/outbox.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { SheetsGateway } from '../src/sheets/sheets-gateway.js';
import { SheetsOutboxHandler } from '../src/sheets/sheets-outbox.handler.js';
import { TurnstileService } from '../src/turnstile/turnstile.service.js';
import { FakeSheetsApi } from './support/fake-sheets-api.js';
import { assertLocalDatabase } from './support/local-database.js';
import { deleteStockAlerts } from './support/stock-alerts.js';

// Google Sheet sync end to end (D51, D52, D58), with an in-memory sheet in
// place of Google. The module is compiled but not started, so nothing runs in
// the background: each test runs the outbox itself with processDue.
// Also acceptance criterion 5 (docs/TEST_COVERAGE.md): with the Sheets API
// down, the order still changes, the item is queued and retried later.

const CUSTOMER = 'Sheet Secret Customer';
const PHONE = '+254700000555';

describe('Google Sheet sync (e2e)', () => {
  const base = 20000 + Math.floor(Math.random() * 40000);
  const tabA = 800000 + base * 3;
  const tabB = tabA + 1;
  const phones: string[] = [];
  const orderIds: string[] = [];
  const previousSheet = {
    key: process.env['GOOGLE_SERVICE_ACCOUNT_JSON'],
    id: process.env['GOOGLE_SHEET_ID'],
  };
  let counter = 0;

  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let statuses: OrderStatusService;
  let outbox: OutboxService;
  let sheet: FakeSheetsApi;
  let countyId: string;
  let productId: string;
  let manager: AuthUser;
  let agentA: { actor: AuthUser; agentId: string };
  let agentB: { actor: AuthUser; agentId: string };
  // Each run is "later" than the last, so retry delays have passed.
  let clock = Date.now();
  const runOutbox = () => {
    clock += 2 * 60 * 60 * 1000;
    return outbox.processDue(new Date(clock));
  };

  const newPhone = () => {
    const value = `+2547005${String(base + phones.length).padStart(5, '0')}`;
    phones.push(value);
    return value;
  };

  async function makeUser(role: 'MANAGER' | 'AGENT'): Promise<AuthUser> {
    const user = await prisma.user.create({
      data: {
        name: `Sheet ${role} ${base}`,
        phone: newPhone(),
        passwordHash: 'not-a-real-hash',
        role,
        status: 'ACTIVE',
      },
    });
    return { id: user.id, name: user.name, phone: user.phone, role };
  }

  async function makeAgent(sheetTabId: number | null) {
    const actor = await makeUser('AGENT');
    const agent = await prisma.agent.create({
      data: {
        userId: actor.id,
        displayName: 'Sheet Test Agent',
        sheetTabId,
        counties: { create: [{ countyId }] },
      },
    });
    return { actor, agentId: agent.id };
  }

  async function makeConfirmedOrder() {
    counter += 1;
    const order = await prisma.order.create({
      data: {
        orderNo: `TEST-G-${base}-${counter}`,
        customerName: CUSTOMER,
        customerPhone: PHONE,
        countyId,
        location: 'Sheet test place',
        totalKes: 3999,
        status: 'CONFIRMED',
        items: { create: [{ productId, quantity: 1, lineTotalKes: 3999 }] },
      },
    });
    orderIds.push(order.id);
    return order;
  }

  const assign = (id: string, agent: { actor: AuthUser }) =>
    statuses.change(id, manager, {
      to: 'ASSIGNED',
      agentUserId: agent.actor.id,
      overrideStock: true,
    });

  const sheetItems = (orderId: string) =>
    prisma.outboxItem.findMany({
      where: { orderId, type: 'SHEET_UPSERT_ORDER' },
      select: { status: true, payload: true, attempts: true, lastError: true },
      orderBy: { createdAt: 'asc' },
    });

  // For deleteStockAlerts: the stock alerts this file causes go to every
  // manager, so they are found by time and agent name.
  const startedAt = new Date();

  beforeAll(async () => {
    assertLocalDatabase();
    sheet = new FakeSheetsApi();
    moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TurnstileService)
      .useValue({ verify: vi.fn() })
      .overrideProvider(SheetsGateway)
      .useValue({ isEnabled: () => true, api: () => sheet })
      .compile();
    prisma = moduleRef.get(PrismaService);
    statuses = moduleRef.get(OrderStatusService);
    outbox = moduleRef.get(OutboxService);
    outbox.register(moduleRef.get(SheetsOutboxHandler));

    const county = await prisma.county.create({
      data: { name: `Sheet County ${base}`, code: 980000 + base },
    });
    countyId = county.id;
    productId = (
      await prisma.product.findUniqueOrThrow({
        where: { slug: 'prostguard' },
        select: { id: true },
      })
    ).id;
    manager = await makeUser('MANAGER');
    agentA = await makeAgent(tabA);
    agentB = await makeAgent(tabB);
  });

  beforeEach(() => {
    sheet.tabs.clear();
    sheet.addTab(tabA, 50).addTab(tabB, 50);
    sheet.failWith = null;
    sheet.written = [];
  });

  afterAll(async () => {
    await deleteStockAlerts(prisma, startedAt, ['Sheet Test Agent']);
    const where = { orderId: { in: orderIds } };
    await prisma.outboxItem.deleteMany({ where });
    await prisma.notification.deleteMany({ where });
    await prisma.stockMovement.deleteMany({ where });
    await prisma.payment.deleteMany({ where });
    await prisma.orderStatusHistory.deleteMany({ where });
    await prisma.orderItem.deleteMany({ where });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    const users = await prisma.user.findMany({
      where: { phone: { in: phones } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);
    await prisma.notification.deleteMany({
      where: { userId: { in: userIds } },
    });
    await prisma.agent.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.county.delete({ where: { id: countyId } });
    await prisma.$disconnect();
    for (const [name, value] of [
      ['GOOGLE_SERVICE_ACCOUNT_JSON', previousSheet.key],
      ['GOOGLE_SHEET_ID', previousSheet.id],
    ] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it('adds the order to the agent tab on assignment, then updates the same row', async () => {
    const order = await makeConfirmedOrder();
    await assign(order.id, agentA);
    expect(await sheetItems(order.id)).toEqual([
      expect.objectContaining({ status: 'PENDING', payload: {} }),
    ]);
    // Only ids in the queue, never the customer's details.
    const queued = JSON.stringify(await sheetItems(order.id));
    expect(queued).not.toContain(CUSTOMER);
    expect(queued).not.toContain(PHONE);

    await runOutbox();
    expect(sheet.rowsOf(tabA)).toEqual([
      [
        order.orderNo,
        'ASSIGNED',
        '',
        CUSTOMER,
        '0700000555',
        '1 PROSTGUARD',
        3999,
        `Sheet County ${base}, Sheet test place`,
        expect.stringMatching(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/),
      ],
    ]);

    await statuses.change(order.id, agentA.actor, { to: 'DISPATCHED' });
    await statuses.change(order.id, agentA.actor, {
      to: 'DELIVERED',
      paymentMethod: 'CASH',
      amountKes: 3999,
    });
    await runOutbox();

    expect(sheet.rowsOf(tabA)).toHaveLength(1);
    expect(sheet.rowsOf(tabA)[0]![1]).toBe('DELIVERED');
    expect(sheet.rowsOf(tabB)).toEqual([]);
    expect((await sheetItems(order.id)).map((i) => i.status)).toEqual([
      'DONE',
      'DONE',
      'DONE',
    ]);
  });

  it('writes the delivery date once the order is rescheduled', async () => {
    const order = await makeConfirmedOrder();
    await assign(order.id, agentA);
    await statuses.change(order.id, manager, {
      to: 'RESCHEDULED',
      scheduledDate: '2099-03-04',
    });
    await runOutbox();
    expect(sheet.rowsOf(tabA)[0]!.slice(1, 3)).toEqual([
      'RESCHEDULED',
      '04/03/2099',
    ]);
  });

  it('marks the old row REASSIGNED and adds the order to the new agent tab', async () => {
    const order = await makeConfirmedOrder();
    await assign(order.id, agentA);
    await runOutbox();
    await assign(order.id, agentB);
    expect((await sheetItems(order.id))[1]!.payload).toEqual({
      releasedAgentId: agentA.agentId,
    });

    await runOutbox();
    expect(sheet.rowsOf(tabA)).toHaveLength(1);
    expect(sheet.rowsOf(tabA)[0]![1]).toBe('REASSIGNED');
    expect(sheet.rowsOf(tabB)).toHaveLength(1);
    expect(sheet.rowsOf(tabB)[0]![1]).toBe('ASSIGNED');
  });

  it('marks the row REASSIGNED when the manager takes the order back (D32)', async () => {
    const order = await makeConfirmedOrder();
    await assign(order.id, agentA);
    await runOutbox(); // the row reaches A's tab first
    await statuses.change(order.id, agentA.actor, {
      to: 'UNRESPONSIVE',
      failureReason: 'NO_ANSWER',
    });
    await statuses.change(order.id, manager, { to: 'CONFIRMED' });
    await runOutbox();

    expect(sheet.rowsOf(tabA)).toHaveLength(1);
    expect(sheet.rowsOf(tabA)[0]![1]).toBe('REASSIGNED');
    expect(sheet.rowsOf(tabB)).toEqual([]);
  });

  it('writes the current state when items run late, even after the order came back', async () => {
    const order = await makeConfirmedOrder();
    // A -> B -> back to A, with nothing sent in between.
    await assign(order.id, agentA);
    await assign(order.id, agentB);
    await statuses.change(order.id, manager, {
      to: 'RESCHEDULED',
      scheduledDate: '2099-01-01',
    });
    await assign(order.id, agentA);
    await runOutbox();

    // A has the order: one live row, never marked REASSIGNED. B never had a
    // row written, so there is nothing to mark there.
    expect(sheet.rowsOf(tabA)).toHaveLength(1);
    expect(sheet.rowsOf(tabA)[0]![1]).toBe('ASSIGNED');
    expect(sheet.rowsOf(tabB)).toEqual([]);
    // Not even for a moment.
    expect(
      sheet.written.filter(
        (w) => w.tabId === tabA && w.cells[1] === 'REASSIGNED',
      ),
    ).toEqual([]);
  });

  it('fails visibly for an agent with no tab, and works after the tab is linked', async () => {
    const noTab = await makeAgent(null);
    const order = await makeConfirmedOrder();
    await assign(order.id, noTab);
    await runOutbox();
    expect(await sheetItems(order.id)).toEqual([
      expect.objectContaining({
        status: 'FAILED',
        lastError: 'PermanentOutboxError: The agent has no sheet tab linked',
      }),
    ]);

    const tabC = tabA + 2;
    sheet.addTab(tabC, 50);
    await moduleRef.get(AgentsService).setSheetTab(noTab.actor.id, tabC);
    const item = await prisma.outboxItem.findFirstOrThrow({
      where: { orderId: order.id, type: 'SHEET_UPSERT_ORDER' },
    });
    expect(await outbox.retry(item.id, new Date(clock))).toBe(true);
    await runOutbox();
    expect(sheet.rowsOf(tabC)[0]![0]).toBe(order.orderNo);
  });

  it('criterion 5: with Sheets down the order still changes, and the item is retried later', async () => {
    const order = await makeConfirmedOrder();
    sheet.failWith = new Error('Google Sheets HTTP 503');
    await assign(order.id, agentA);

    const changed = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      select: { status: true },
    });
    expect(changed.status).toBe('ASSIGNED');

    await runOutbox();
    expect(await sheetItems(order.id)).toEqual([
      expect.objectContaining({
        status: 'PENDING',
        attempts: 1,
        lastError: 'Error: Google Sheets HTTP 503',
      }),
    ]);
    expect(sheet.rowsOf(tabA)).toEqual([]);

    sheet.failWith = null;
    await runOutbox();
    expect(await sheetItems(order.id)).toEqual([
      expect.objectContaining({ status: 'DONE', attempts: 2 }),
    ]);
    expect(sheet.rowsOf(tabA)[0]![0]).toBe(order.orderNo);
  });

  it('queues nothing for an order that never had an agent', async () => {
    const order = await makeConfirmedOrder();
    await statuses.change(order.id, manager, {
      to: 'CANCELLED',
      reason: 'Test cancel',
    });
    expect(await sheetItems(order.id)).toEqual([]);
  });

  it('queues nothing while the sync is not configured', async () => {
    delete process.env['GOOGLE_SERVICE_ACCOUNT_JSON'];
    delete process.env['GOOGLE_SHEET_ID'];
    const offModule = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TurnstileService)
      .useValue({ verify: vi.fn() })
      .compile();
    try {
      const order = await makeConfirmedOrder();
      await offModule.get(OrderStatusService).change(order.id, manager, {
        to: 'ASSIGNED',
        agentUserId: agentA.actor.id,
        overrideStock: true,
      });
      expect(await sheetItems(order.id)).toEqual([]);
    } finally {
      await offModule.get(PrismaService).$disconnect();
    }
  });
});
