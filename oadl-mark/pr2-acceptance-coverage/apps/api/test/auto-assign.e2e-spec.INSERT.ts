// INSERT into apps/api/test/auto-assign.e2e-spec.ts, inside describe('Auto-assign (e2e)'),
// right after the test 'skips a disabled agent'.
// Uses the existing helpers makeCounty, makeAgent, makeOrder, autoAssign, prisma. NOT RUN yet.
// Break-it check: remove the county filter in the auto-assign chooser; this test must fail.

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
