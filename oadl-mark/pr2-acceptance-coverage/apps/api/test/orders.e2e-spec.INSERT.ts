// INSERT into apps/api/test/orders.e2e-spec.ts, inside describe('POST /orders (e2e)'),
// right after the test 'returns the first order when the same idempotency key is sent twice'.
// Uses the existing helpers body(), prisma, OrderJson. NOT RUN yet: run it, then do the break-it check
// (remove the idempotency lookup / unique-key handling; this test must fail).
// If it fails with no change (409/500 from a duplicate key), report to Geofry: real bug.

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
