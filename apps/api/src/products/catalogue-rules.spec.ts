import {
  canHideBundle,
  canShowProduct,
  SLUG_PATTERN,
  slugFromName,
} from './catalogue-rules.js';

describe('slugFromName', () => {
  it('makes a lower-case, hyphenated web address', () => {
    expect(slugFromName('Sea Moss Gel')).toBe('sea-moss-gel');
    expect(slugFromName('  PROSTGUARD  ')).toBe('prostguard');
    expect(slugFromName('Black Seed & Honey (500g)')).toBe(
      'black-seed-honey-500g',
    );
  });

  it('drops accents and anything it cannot use', () => {
    expect(slugFromName('Café Crème')).toBe('cafe-creme');
    expect(slugFromName('!!!')).toBe('');
  });

  it('always matches the allowed pattern when not empty', () => {
    for (const name of [
      'A',
      'Tea -- Mix',
      'x'.repeat(100),
      'a'.repeat(59) + ' b',
    ]) {
      const slug = slugFromName(name);
      expect(slug.length).toBeLessThanOrEqual(60);
      expect(SLUG_PATTERN.test(slug)).toBe(true);
    }
  });
});

describe('canShowProduct', () => {
  it('needs at least one active bundle', () => {
    expect(canShowProduct([])).toBe(false);
    expect(canShowProduct([{ quantity: 1, active: false }])).toBe(false);
    expect(
      canShowProduct([
        { quantity: 1, active: false },
        { quantity: 2, active: true },
      ]),
    ).toBe(true);
  });
});

describe('canHideBundle', () => {
  const prices = [
    { quantity: 1, active: true },
    { quantity: 2, active: false },
  ];

  it('refuses to hide the last active bundle of a shown product', () => {
    expect(canHideBundle(true, prices, 1)).toBe(false);
  });

  it('allows it when another bundle is still on sale', () => {
    expect(
      canHideBundle(true, [...prices, { quantity: 3, active: true }], 1),
    ).toBe(true);
  });

  it('allows anything on a hidden product', () => {
    expect(canHideBundle(false, prices, 1)).toBe(true);
  });
});
