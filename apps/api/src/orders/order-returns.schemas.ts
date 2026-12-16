import { z } from 'zod';

// D67: returns after delivery, recorded by the manager.
export const RETURN_REASONS = ['DAMAGED', 'WRONG_PRODUCT', 'EXPIRED'] as const;
export const RETURN_OUTCOMES = ['REPLACEMENT', 'REFUND'] as const;

export const recordReturnSchema = z
  .object({
    reason: z.enum(RETURN_REASONS),
    outcome: z.enum(RETURN_OUTCOMES),
    refundKes: z.number().int().min(1).max(1_000_000).optional(),
    mpesaCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{8,12}$/, 'Use the code from the M-Pesa SMS')
      .optional(),
    // When the customer reported it on WhatsApp. Left out: now.
    reportedAt: z.iso.datetime({ offset: true }).optional(),
    note: z.string().trim().min(2).max(500),
  })
  .refine(
    (input) => (input.outcome === 'REFUND') === (input.refundKes !== undefined),
    {
      message:
        'Give the refund amount for a refund, and none for a replacement',
      path: ['refundKes'],
    },
  )
  .refine(
    (input) => input.outcome === 'REFUND' || input.mpesaCode === undefined,
    {
      message: 'An M-Pesa code goes with a refund only',
      path: ['mpesaCode'],
    },
  );

export type RecordReturnInput = z.infer<typeof recordReturnSchema>;
