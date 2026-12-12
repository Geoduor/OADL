import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { AuthUser } from '../auth/auth-types.js';
import { requireManager } from '../auth/require-role.js';
import {
  campaignReportQuerySchema,
  type CampaignReportQuery,
} from './reports.schemas.js';
import { ReportsService } from './reports.service.js';

// Manager-only reports.
@Controller('manager/reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('campaigns')
  campaigns(
    @CurrentUser() user: AuthUser,
    @Query({ schema: campaignReportQuerySchema }) query: CampaignReportQuery,
  ) {
    requireManager(user);
    return this.reports.campaigns(query);
  }
}
