import { z } from 'zod';
import { SLUG_PATTERN } from './catalogue-rules.js';

// Technical sanity limits, not business rules: they only stop typing mistakes
// (an extra zero) and absurd values. Prices are whole KES (AGENTS.md §5).
const MAX_PRICE_KES = 1_000_000;
const MAX_BUNDLE_QUANTITY = 50;

const name = z.string().trim().min(2).max(80);

export const createProductSchema = z.object({
  name,
  slug: z.string().trim().min(2).max(60).regex(SLUG_PATTERN, {
    message: 'Web address: use lower-case letters, digits and hyphens only',
  }),
});
export type CreateProductInput = z.infer<typeof createProductSchema>;

// The web address is not editable after creation: ads point at it.
export const updateProductSchema = z
  .object({
    name: name.optional(),
    active: z.boolean().optional(),
  })
  .refine((body) => body.name !== undefined || body.active !== undefined, {
    message: 'Nothing to change',
  });
export type UpdateProductInput = z.infer<typeof updateProductSchema>;

export const bundleQuantitySchema = z.coerce
  .number()
  .int()
  .min(1)
  .max(MAX_BUNDLE_QUANTITY);

// The "was" price (compareAtPriceKes) is left out on purpose until Q25 is
// answered: this screen never sets or clears it.
export const setBundleSchema = z.object({
  priceKes: z.number().int().min(1).max(MAX_PRICE_KES),
  active: z.boolean(),
});
export type SetBundleInput = z.infer<typeof setBundleSchema>;
