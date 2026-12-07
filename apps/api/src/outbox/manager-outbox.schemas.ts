import { z } from 'zod';

// The manager's sync list. FAILED (gave up, needs a person) is the default;
// PENDING shows what is still waiting or being retried.
export const outboxListQuerySchema = z.object({
  status: z.enum(['FAILED', 'PENDING']).default('FAILED'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type OutboxListQuery = z.infer<typeof outboxListQuerySchema>;
