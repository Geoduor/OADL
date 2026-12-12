import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { nairobiDayStart } from '../time/nairobi.js';
import { campaignReport } from './campaign-report.js';
import type { CampaignReportQuery } from './reports.schemas.js';

const DAY_MS = 86_400_000;

// Read-only manager reports. Order counts and money only: no customer
// details are read.
@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  // Orders placed in the date range, grouped by their ad tags (US-8).
  async campaigns(query: CampaignReportQuery) {
    const orders = await this.prisma.order.findMany({
      where: {
        createdAt: {
          gte: nairobiDayStart(query.from),
          lt: new Date(nairobiDayStart(query.to).getTime() + DAY_MS),
        },
      },
      select: {
        source: true,
        utmSource: true,
        utmCampaign: true,
        status: true,
        totalKes: true,
        payments: { select: { amountKes: true } },
      },
    });
    return { from: query.from, to: query.to, rows: campaignReport(orders) };
  }
}
