// Helpers for the manager's Products screen (US-17). The API enforces every
// rule; these only catch typing mistakes before a request is sent. The limits
// match apps/api/src/products/manager-products.schemas.ts (technical sanity
// limits, not business rules).

export const MAX_PRICE_KES = 1_000_000;
export const MAX_BUNDLE_QUANTITY = 50;

// Same pattern as the API: lower-case letters, digits and single hyphens.
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// A suggested web address made from the product name (same as the API's
// slugFromName). The manager can change it before saving.
export function slugFromName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}

export function isValidSlug(slug: string): boolean {
  return slug.length >= 2 && slug.length <= 60 && SLUG_PATTERN.test(slug);
}

function wholeNumber(text: string, min: number, max: number): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  return value >= min && value <= max ? value : null;
}

// Whole shillings only (AGENTS.md section 5); commas typed as thousands
// separators are accepted.
export function parsePriceKes(text: string): number | null {
  return wholeNumber(text.replace(/,/g, ''), 1, MAX_PRICE_KES);
}

export function parseBundleQuantity(text: string): number | null {
  return wholeNumber(text, 1, MAX_BUNDLE_QUANTITY);
}

export function bundleLabel(quantity: number): string {
  return quantity === 1 ? '1 item' : `${quantity} items`;
}

type Bundle = { quantity: number; active: boolean };

// The smallest bundle size not used yet, as a starting value for "Add bundle".
export function nextBundleQuantity(prices: readonly Bundle[]): number {
  const used = new Set(prices.map((price) => price.quantity));
  let quantity = 1;
  while (used.has(quantity) && quantity < MAX_BUNDLE_QUANTITY) {
    quantity += 1;
  }
  return quantity;
}

export function bundlesOnSale(prices: readonly Bundle[]): number {
  return prices.filter((price) => price.active).length;
}

// Products for the Stock page's dropdown: the manager can give stock for a
// product before it is on the shop, so hidden ones are listed too, after the
// shown ones and labelled. Order within each group is kept.
export function stockProductOptions(
  products: readonly { id: string; name: string; active: boolean }[],
): { id: string; label: string }[] {
  const shown = products.filter((product) => product.active);
  const hidden = products.filter((product) => !product.active);
  return [
    ...shown.map((product) => ({ id: product.id, label: product.name })),
    ...hidden.map((product) => ({
      id: product.id,
      label: `${product.name} (hidden from shop)`,
    })),
  ];
}
