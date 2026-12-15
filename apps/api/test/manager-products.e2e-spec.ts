import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { useLiveAdapter } from '../src/live/live.adapter.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TurnstileService } from '../src/turnstile/turnstile.service.js';
import { assertLocalDatabase } from './support/local-database.js';

const PASSWORD = 'test-password-123';

type Bundle = { quantity: number; priceKes: number; active: boolean };
type ManagerProduct = {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  prices: Bundle[];
};

describe('Manager catalogue (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let hasher: PasswordHasher;
  const base = 30000 + Math.floor(Math.random() * 40000);
  const slugPrefix = `catalogue-test-${base}`;
  const phones: string[] = [];
  let managerCookie: string;
  let agentCookie: string;

  const newPhone = () => {
    const value = `+2547005${String(base + phones.length).padStart(5, '0')}`;
    phones.push(value);
    return value;
  };

  function cookieFrom(res: request.Response): string {
    const header = res.headers['set-cookie'] as unknown as string[] | undefined;
    const first = header?.[0];
    if (!first) {
      throw new Error('No Set-Cookie header');
    }
    return first.split(';')[0]!;
  }

  async function signInAs(role: 'AGENT' | 'MANAGER') {
    const user = await prisma.user.create({
      data: {
        name: 'Test User',
        phone: newPhone(),
        passwordHash: await hasher.hash(PASSWORD),
        role,
        status: 'ACTIVE',
      },
    });
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ phone: user.phone, password: PASSWORD, turnstileToken: 'test-token' })
      .expect(200);
    return cookieFrom(res);
  }

  const server = () => app.getHttpServer();

  async function createProduct(suffix: string): Promise<ManagerProduct> {
    const res = await request(server())
      .post('/manager/products')
      .set('Cookie', managerCookie)
      .send({
        name: `Catalogue Test ${suffix}`,
        slug: `${slugPrefix}-${suffix}`,
      })
      .expect(201);
    return res.body as ManagerProduct;
  }

  function setBundle(
    id: string,
    quantity: number,
    priceKes: number,
    active = true,
  ) {
    return request(server())
      .put(`/manager/products/${id}/prices/${quantity}`)
      .set('Cookie', managerCookie)
      .send({ priceKes, active });
  }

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
    await app.init();
    prisma = moduleRef.get(PrismaService);
    managerCookie = await signInAs('MANAGER');
    agentCookie = await signInAs('AGENT');
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }
    const products = await prisma.product.findMany({
      where: { slug: { startsWith: slugPrefix } },
      select: { id: true },
    });
    const productIds = products.map((product) => product.id);
    await prisma.productPrice.deleteMany({
      where: { productId: { in: productIds } },
    });
    await prisma.product.deleteMany({ where: { id: { in: productIds } } });
    const users = await prisma.user.findMany({
      where: { phone: { in: phones } },
      select: { id: true },
    });
    const ids = users.map((user) => user.id);
    await prisma.session.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  it('is for managers only', async () => {
    await request(server()).get('/manager/products').expect(401);
    await request(server())
      .get('/manager/products')
      .set('Cookie', agentCookie)
      .expect(403);
    await request(server())
      .post('/manager/products')
      .set('Cookie', agentCookie)
      .send({ name: 'Nope', slug: `${slugPrefix}-nope` })
      .expect(403);
  });

  it('creates a hidden product, adds bundles, then shows it on the shop', async () => {
    const created = await createProduct('a');
    expect(created).toMatchObject({ active: false, prices: [] });

    // Not on the shop yet.
    await request(server()).get(`/products/${created.slug}`).expect(404);

    // Cannot be shown without a bundle.
    await request(server())
      .patch(`/manager/products/${created.id}`)
      .set('Cookie', managerCookie)
      .send({ active: true })
      .expect(409);

    await setBundle(created.id, 1, 2500).expect(200);
    const res = await setBundle(created.id, 2, 4500).expect(200);
    expect((res.body as ManagerProduct).prices).toEqual([
      { quantity: 1, priceKes: 2500, active: true },
      { quantity: 2, priceKes: 4500, active: true },
    ]);

    await request(server())
      .patch(`/manager/products/${created.id}`)
      .set('Cookie', managerCookie)
      .send({ active: true, name: 'Catalogue Test A Renamed' })
      .expect(200);

    const shop = await request(server())
      .get(`/products/${created.slug}`)
      .expect(200);
    expect(shop.body).toMatchObject({
      name: 'Catalogue Test A Renamed',
      prices: [
        { quantity: 1, priceKes: 2500 },
        { quantity: 2, priceKes: 4500 },
      ],
    });
  });

  it('changes a price and hides a bundle, but keeps one on sale', async () => {
    const product = await createProduct('b');
    await setBundle(product.id, 1, 3000).expect(200);
    await setBundle(product.id, 3, 7500).expect(200);
    await request(server())
      .patch(`/manager/products/${product.id}`)
      .set('Cookie', managerCookie)
      .send({ active: true })
      .expect(200);

    await setBundle(product.id, 1, 3200).expect(200);
    await setBundle(product.id, 3, 7500, false).expect(200);

    const shop = await request(server())
      .get(`/products/${product.slug}`)
      .expect(200);
    expect((shop.body as { prices: unknown[] }).prices).toEqual([
      { quantity: 1, priceKes: 3200, compareAtPriceKes: null },
    ]);

    // The last bundle on sale cannot be hidden while the product is shown.
    await setBundle(product.id, 1, 3200, false).expect(409);

    // Hiding the product hides it from the shop; the manager still sees it.
    await request(server())
      .patch(`/manager/products/${product.id}`)
      .set('Cookie', managerCookie)
      .send({ active: false })
      .expect(200);
    await request(server()).get(`/products/${product.slug}`).expect(404);
    const list = await request(server())
      .get('/manager/products')
      .set('Cookie', managerCookie)
      .expect(200);
    const mine = (list.body as ManagerProduct[]).find(
      (p) => p.id === product.id,
    );
    expect(mine).toMatchObject({
      active: false,
      prices: [
        { quantity: 1, priceKes: 3200, active: true },
        { quantity: 3, priceKes: 7500, active: false },
      ],
    });
  });

  it('refuses a taken or badly formed web address and bad prices', async () => {
    const product = await createProduct('c');
    await request(server())
      .post('/manager/products')
      .set('Cookie', managerCookie)
      .send({ name: 'Duplicate', slug: product.slug })
      .expect(409);
    await request(server())
      .post('/manager/products')
      .set('Cookie', managerCookie)
      .send({ name: 'Bad Address', slug: 'Has Spaces' })
      .expect(400);

    await setBundle(product.id, 1, 0).expect(400);
    await setBundle(product.id, 1, 99.5).expect(400);
    await setBundle(product.id, 0, 1000).expect(400);
    await setBundle(product.id, 51, 1000).expect(400);
    await request(server())
      .put('/manager/products/no-such-product/prices/1')
      .set('Cookie', managerCookie)
      .send({ priceKes: 1000, active: true })
      .expect(404);
    await request(server())
      .patch(`/manager/products/${product.id}`)
      .set('Cookie', managerCookie)
      .send({ slug: 'cannot-change' })
      .expect(400);
  });
});
