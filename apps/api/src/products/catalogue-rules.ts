// Rules for the manager's catalogue screen (US-17). Pure functions so they can
// be unit-tested without a database.

// The web address of a product page is /products/<slug>. Lower-case letters,
// digits and single hyphens, so it is safe in a link shared in an ad.
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// A suggestion for the web address, made from the product name. The manager
// can change it before saving; after that it is fixed, because ads and shared
// links point at it.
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

type Bundle = { quantity: number; active: boolean };

// A product shown on the shop must have at least one bundle a customer can
// pick, or its page would have no order button.
export function canShowProduct(prices: readonly Bundle[]): boolean {
  return prices.some((price) => price.active);
}

// Hiding a bundle of a shown product is refused when it is the last one left.
export function canHideBundle(
  productActive: boolean,
  prices: readonly Bundle[],
  quantity: number,
): boolean {
  if (!productActive) {
    return true;
  }
  return prices.some((price) => price.active && price.quantity !== quantity);
}
