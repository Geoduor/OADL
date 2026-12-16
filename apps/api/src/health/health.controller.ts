import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service.js';
import { HealthCache } from './health-cache.js';

/**
 * Health check for the host (Render's health check path). Public, not rate
 * limited, and returns no data besides the status. It fails with 503 when the
 * database cannot be reached so the host does not route traffic to a broken
 * instance. The database answer is reused for 2 seconds (health-cache.ts), so
 * a flood of /health calls cannot become a flood of queries.
 */
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  private readonly cache: HealthCache;

  constructor(prisma: PrismaService) {
    this.cache = new HealthCache(async () => {
      await prisma.$queryRaw`SELECT 1`;
    });
  }

  @Get()
  async check(): Promise<{ status: 'ok' }> {
    // A failure is a plain 503: the driver error can include the connection
    // string, so it is never passed on.
    if (!(await this.cache.healthy())) {
      throw new ServiceUnavailableException();
    }
    return { status: 'ok' };
  }
}
