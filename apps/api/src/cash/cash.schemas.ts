import { z } from 'zod';

// D69: amounts are whole Kenyan shillings (AGENTS.md section 5).
const amountKes = z.number().int().min(1).max(1_000_000);

export const recordExpenseSchema = z.object({
  amountKes,
  reason: z.string().trim().min(2).max(200),
  // The Nairobi day the money was spent. Left out: today. The agent may
  // record yesterday's too, because the evening record can run past midnight.
  // TODO(confirm): how far back an agent may record an expense.
  spentOn: z.iso.date().optional(),
});
export type RecordExpenseInput = z.infer<typeof recordExpenseSchema>;

export const recordHandoverSchema = z.object({
  amountKes,
  // The transaction code in the agent's M-Pesa SMS, for example QHX1A2B3C4.
  // Optional, like on payments (D34).
  mpesaCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{8,12}$/, 'Use the code from the M-Pesa SMS')
    .optional(),
});
export type RecordHandoverInput = z.infer<typeof recordHandoverSchema>;
