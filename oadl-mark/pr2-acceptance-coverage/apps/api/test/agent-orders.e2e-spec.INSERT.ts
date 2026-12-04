// INSERT into apps/api/test/agent-orders.e2e-spec.ts, inside describe('Agent orders (e2e)'),
// right after the test 'refuses moves that belong to the manager or are not built'.
// Uses the existing helpers makeOrder, agentMove, prisma, a. NOT RUN yet.
// If the agent controller filters the target status before the service, the answer may be 400, not 409:
// adjust the expected code and tell Geofry which layer answered.
// Break-it check: in OrderStatusService.change, let a missing rule fall through instead of throwing
// ConflictException; this test must fail.

  it('refuses to move a delivered order backwards and saves nothing', async () => {
    const id = await makeOrder('DELIVERED', a.agentId);
    await agentMove(id, { to: 'DISPATCHED' }, a.cookie).expect(409);
    const order = await prisma.order.findUniqueOrThrow({ where: { id } });
    expect(order.status).toBe('DELIVERED');
    expect(
      await prisma.orderStatusHistory.count({ where: { orderId: id } }),
    ).toBe(0);
  });
