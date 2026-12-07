import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { parseTrustProxy } from '../src/config/trust-proxy.js';

// Shows which client address the API sees for each TRUST_PROXY value, using
// the same parsing and the same app.set call as src/main.ts. No database.
//
// The supertest socket plays the part of the proxy that connects to the API.
// The X-Forwarded-For below is an ASSUMPTION about what Render and Cloudflare
// would send ("<what the visitor typed>, <real visitor>, <edge>"). It is not
// confirmed by Render's documentation; the staging two-phone test confirms it
// (docs/DEPLOYMENT.md). All addresses are from documentation ranges.
const REAL = '203.0.113.5';
const EDGE = '172.68.0.1';
const xff = (forged: string) => `${forged}, ${REAL}, ${EDGE}`;

async function ipSeenWith(trustProxy: string | undefined, header: string) {
  const moduleRef = await Test.createTestingModule({}).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  const value = parseTrustProxy(trustProxy);
  if (value !== undefined) {
    app.set('trust proxy', value);
  }
  // The adapter's own handler types do not expose Express's req.ip.
  const express = app.getHttpAdapter().getInstance() as {
    get(
      path: string,
      handler: (
        req: { ip: string },
        res: { json: (body: object) => void },
      ) => void,
    ): void;
  };
  express.get('/ip', (req, res) => {
    res.json({ ip: req.ip });
  });
  await app.init();
  try {
    const res = await request(app.getHttpServer())
      .get('/ip')
      .set('X-Forwarded-For', header)
      .expect(200);
    return (res.body as { ip: string }).ip;
  } finally {
    await app.close();
  }
}

describe('TRUST_PROXY and the client address (no database)', () => {
  it('sees only the proxy when TRUST_PROXY is not set, so everyone shares one address', async () => {
    const a = await ipSeenWith(undefined, xff('198.51.100.1'));
    const b = await ipSeenWith(undefined, xff('198.51.100.2'));
    expect(a).toBe(b);
    expect([REAL, EDGE, '198.51.100.1']).not.toContain(a);
  });

  it('1 hop gives the edge address, so every visitor behind it would share one bucket', async () => {
    expect(await ipSeenWith('1', xff('198.51.100.1'))).toBe(EDGE);
  });

  it('2 hops give the real visitor, and a forged first entry does not change it', async () => {
    const first = await ipSeenWith('2', xff('198.51.100.1'));
    const second = await ipSeenWith('2', xff('198.51.100.2'));
    expect(first).toBe(REAL);
    expect(second).toBe(REAL);
  });

  it('3 hops let the visitor choose their own address by forging the header', async () => {
    const first = await ipSeenWith('3', xff('198.51.100.1'));
    const second = await ipSeenWith('3', xff('198.51.100.2'));
    expect(first).toBe('198.51.100.1');
    expect(second).toBe('198.51.100.2');
  });

  it('refuses to start with "true" instead of trusting every entry', async () => {
    await expect(ipSeenWith('true', xff('198.51.100.1'))).rejects.toThrow(
      /not allowed/,
    );
  });
});
