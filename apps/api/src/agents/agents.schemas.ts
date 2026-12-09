import { z } from 'zod';

// The manager picks the counties an agent covers. At least one, so an
// approved agent can be auto-assigned orders (D8). Ids are checked against
// the database in the service.
export const countyIdsSchema = z.object({
  countyIds: z.array(z.string().min(1).max(64)).min(1).max(47),
});

export type CountyIdsInput = z.infer<typeof countyIdsSchema>;

// The agent's `SYSTEM:` tab in the Google Sheet, by its numeric sheetId
// (D51, D58), or null to unlink it. Google's sheetId is a non-negative
// integer; the upper bound is Postgres's INTEGER.
export const sheetTabSchema = z.object({
  sheetTabId: z.number().int().min(0).max(2_147_483_647).nullable(),
});

export type SheetTabInput = z.infer<typeof sheetTabSchema>;

// On duty or off duty (D59). Used by the manager and by the agent.
export const dutySchema = z.object({ onDuty: z.boolean() });

export type DutyInput = z.infer<typeof dutySchema>;
