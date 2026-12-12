import { z } from 'zod';

const DAY_MS = 86_400_000;
// At most a year at a time, so one request never reads every order ever made.
const MAX_DAYS = 366;

// Nairobi calendar days, both inclusive and required.
export const campaignReportQuerySchema = z
  .object({
    from: z.iso.date(),
    to: z.iso.date(),
  })
  .refine((query) => query.from <= query.to, {
    message: '"from" must not be after "to"',
  })
  .refine(
    (query) =>
      (Date.parse(query.to) - Date.parse(query.from)) / DAY_MS < MAX_DAYS,
    { message: `Choose at most ${MAX_DAYS} days` },
  );

export type CampaignReportQuery = z.infer<typeof campaignReportQuerySchema>;

// Deliveries per agent: the same date range rules.
export const agentReportQuerySchema = campaignReportQuerySchema;
export type AgentReportQuery = CampaignReportQuery;
