import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { nairobiDayStart } from '../time/nairobi.js';
import { agentReport } from './agent-report.js';
import { campaignReport } from './campaign-report.js';
import type {
  AgentReportQuery,
  CampaignReportQuery,
} from './reports.schemas.js';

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

  // Deliveries per agent: status changes in the date range, credited to the
  // agent who held the order after each change, plus each agent's open
  // orders right now.
  async agents(query: AgentReportQuery) {
    const [agents, open, events] = await Promise.all([
      this.prisma.agent.findMany({
        select: { id: true, displayName: true, active: true },
      }),
      this.prisma.order.groupBy({
        by: ['assignedAgentId'],
        where: {
          assignedAgentId: { not: null },
          status: { notIn: ['DELIVERED', 'CANCELLED'] },
        },
        _count: { _all: true },
      }),
      this.prisma.orderStatusHistory.findMany({
        where: {
          agentId: { not: null },
          toStatus: {
            in: [
              'ASSIGNED',
              'DELIVERED',
              'UNRESPONSIVE',
              'RESCHEDULED',
              'CANCELLED',
            ],
          },
          createdAt: {
            gte: nairobiDayStart(query.from),
            lt: new Date(nairobiDayStart(query.to).getTime() + DAY_MS),
          },
        },
        select: { orderId: true, toStatus: true, agentId: true },
      }),
    ]);
    const openByAgent = new Map(
      open.map((row) => [row.assignedAgentId, row._count._all]),
    );
    const rows = agentReport(
      agents.map((agent) => ({
        ...agent,
        openNow: openByAgent.get(agent.id) ?? 0,
      })),
      events,
    );
    return { from: query.from, to: query.to, rows };
  }
}
