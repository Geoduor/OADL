import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { allowedOrigins } from './config/origins.js';
import { useLiveAdapter } from './live/live.adapter.js';
import { parseTrustProxy } from './config/trust-proxy.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Behind a proxy (Render) the client IP is in X-Forwarded-For. Without this
  // every visitor looks like the proxy and shares one rate-limit bucket.
  // Express accepts a hop count, an address list or a keyword such as
  // "loopback" (https://docs.nestjs.com/security/rate-limiting). The right
  // value on Render is UNVERIFIED: set TRUST_PROXY only after checking it.
  const trustProxy = parseTrustProxy(process.env['TRUST_PROXY']);
  if (trustProxy !== undefined) {
    app.set('trust proxy', trustProxy);
  }

  // Portal and API share a parent domain (D30). Cookies need an explicit
  // origin list; never use '*' with credentials.
  const origins = allowedOrigins();
  app.enableCors({ origin: origins, credentials: true });
  app.enableCsrfProtection({ trustedOrigins: origins });
  app.useSecurityHeaders();
  // WebSocket gateways (live pop-ups, N2) use the plain ws library.
  useLiveAdapter(app);

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
