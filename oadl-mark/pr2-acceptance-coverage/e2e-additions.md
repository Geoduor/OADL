# Four e2e tests to add (branch `test/acceptance-coverage`)

Status: written against the specs I was shown. **Not run** (no repo or database where I wrote them). Run each one locally, then do its break-it check, and only then open the PR. Each snippet uses helpers that already exist in the file it goes into.

## 1. `apps/api/test/orders.e2e-spec.ts` (criterion 1)

Insert right after the test `returns the first order when the same idempotency key is sent twice`, inside `describe('POST /orders (e2e)')`:

```ts
  it('creates exactly one order when the same request arrives twice at once', async () => {
    const payload = body();
    const [first, second] = await Promise.all([
      request(app.getHttpServer()).post('/orders').send(payload),
      request(app.getHttpServer()).post('/orders').send(payload),
    ]);
    expect([first.status, second.status]).toEqual([201, 201]);
    expect((second.body as OrderJson).orderNo).toBe(
      (first.body as OrderJson).orderNo,
    );
    expect(
      await prisma.order.count({
        where: { idempotencyKey: payload.idempotencyKey },
      }),
    ).toBe(1);
  });
```

Break-it check: remove the idempotency lookup and the unique-key handling in the order creation code. The test must fail.
If the test fails WITHOUT any change (for example one request gets 409 or 500 from a duplicate-key error), that is a real bug in the idempotency path. Do not fix it yourself: report it to Geofry.

## 2. `apps/api/test/auto-assign.e2e-spec.ts` (criterion 7)

Insert after `skips a disabled agent`:

```ts
  it('never picks an agent from another county, even one with stock and no orders', async () => {
    const county = await makeCounty();
    const other = await makeCounty();
    await makeAgent([other], { stock: 10 });
    const order = await makeOrder(county);

    const res = await autoAssign(order).expect(409);
    expect(res.body).toMatchObject({
      code: 'NO_AGENT_AVAILABLE',
      reason: 'NO_COVERAGE',
    });
    const row = await prisma.order.findUniqueOrThrow({ where: { id: order } });
    expect(row.status).toBe('CONFIRMED');
    expect(row.assignedAgentId).toBeNull();
  });
```

Break-it check: in the auto-assign chooser, remove the county filter. The test must fail.

## 3. `apps/api/test/agent-orders.e2e-spec.ts` (criterion 6)

Insert after `refuses moves that belong to the manager or are not built`:

```ts
  it('refuses to move a delivered order backwards and saves nothing', async () => {
    const id = await makeOrder('DELIVERED', a.agentId);
    await agentMove(id, { to: 'DISPATCHED' }, a.cookie).expect(409);
    const order = await prisma.order.findUniqueOrThrow({ where: { id } });
    expect(order.status).toBe('DELIVERED');
    expect(
      await prisma.orderStatusHistory.count({ where: { orderId: id } }),
    ).toBe(0);
  });
```

Why it should reach the rule: `OrderStatusService.change` looks the order up by id and checks the agent owns it, then calls `findTransition`; a DELIVERED order keeps its agent. I have not seen the agent controller, so if it filters the target status before the service, the response could be 400 instead of 409. If so, change the expected code and tell Geofry which layer answered.

Break-it check: in `OrderStatusService.change`, let a missing rule fall through instead of throwing `ConflictException`. The test must fail.

## 4. `apps/api/test/stock.e2e-spec.ts` (role guard on every manager stock route)

Insert after `is closed to anonymous visitors and to the wrong role`:

```ts
  it('refuses agents on every manager stock route', async () => {
    const agent = await makeAgent();
    const http = app.getHttpServer();
    // Valid bodies: validation runs before requireManager inside the handler.
    await request(http)
      .post('/manager/stock/return')
      .set('Cookie', agent.cookie)
      .send({ agentUserId: agent.userId, productId, quantity: 1 })
      .expect(403);
    await request(http)
      .post('/manager/stock/adjust')
      .set('Cookie', agent.cookie)
      .send({
        agentUserId: agent.userId,
        productId,
        quantity: 1,
        reason: 'test',
      })
      .expect(403);
    await request(http)
      .get('/manager/stock/movements')
      .set('Cookie', agent.cookie)
      .query({ agentUserId: agent.userId, productId })
      .expect(403);
    expect(
      await prisma.stockMovement.count({ where: { agentId: agent.agentId } }),
    ).toBe(0);
  });
```

Break-it check, one route at a time: delete `requireManager(user)` from `adjust`, then `returnToStore`, then `movements` in `manager-stock.controller.ts`. Each time the test must fail. Restore the line afterwards.
