// INSERT into apps/api/test/stock.e2e-spec.ts, inside describe('Agent stock (e2e)'),
// right after the test 'is closed to anonymous visitors and to the wrong role'.
// Uses the existing helpers makeAgent, productId, prisma, request. NOT RUN yet.
// Break-it check, one at a time: delete requireManager(user) from adjust, returnToStore, then movements
// in manager-stock.controller.ts; this test must fail each time. Restore the line afterwards.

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
