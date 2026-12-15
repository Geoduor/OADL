import {
  bundleLabel,
  bundlesOnSale,
  isValidSlug,
  nextBundleQuantity,
  parseBundleQuantity,
  parsePriceKes,
  slugFromName,
  stockProductOptions,
} from './catalogue.js';

describe('slugFromName', () => {
  it('makes a lower-case hyphenated address', () => {
    expect(slugFromName('Sea Moss Gel 500g')).toBe('sea-moss-gel-500g');
    expect(slugFromName('  PROSTGUARD!! ')).toBe('prostguard');
    expect(slugFromName('Café Crème')).toBe('cafe-creme');
  });

  it('gives a valid address or an empty one', () => {
    expect(isValidSlug(slugFromName('Black Seed & Honey'))).toBe(true);
    expect(slugFromName('!!!')).toBe('');
  });
});

describe('isValidSlug', () => {
  it('accepts letters, digits and single hyphens', () => {
    expect(isValidSlug('sea-moss')).toBe(true);
    expect(isValidSlug('Sea-Moss')).toBe(false);
    expect(isValidSlug('sea--moss')).toBe(false);
    expect(isValidSlug('-sea')).toBe(false);
    expect(isValidSlug('a')).toBe(false);
  });
});

describe('parsePriceKes', () => {
  it('accepts whole shillings, with or without commas', () => {
    expect(parsePriceKes('3999')).toBe(3999);
    expect(parsePriceKes(' 5,500 ')).toBe(5500);
  });

  it('refuses decimals, zero, negatives and absurd values', () => {
    expect(parsePriceKes('99.5')).toBeNull();
    expect(parsePriceKes('0')).toBeNull();
    expect(parsePriceKes('-10')).toBeNull();
    expect(parsePriceKes('')).toBeNull();
    expect(parsePriceKes('1000001')).toBeNull();
  });
});

describe('parseBundleQuantity', () => {
  it('accepts 1 to 50 only', () => {
    expect(parseBundleQuantity('3')).toBe(3);
    expect(parseBundleQuantity('0')).toBeNull();
    expect(parseBundleQuantity('51')).toBeNull();
    expect(parseBundleQuantity('2.5')).toBeNull();
  });
});

describe('bundles', () => {
  const prices = [
    { quantity: 1, active: true },
    { quantity: 2, active: false },
    { quantity: 4, active: true },
  ];

  it('labels a bundle', () => {
    expect(bundleLabel(1)).toBe('1 item');
    expect(bundleLabel(3)).toBe('3 items');
  });

  it('suggests the smallest unused size', () => {
    expect(nextBundleQuantity(prices)).toBe(3);
    expect(nextBundleQuantity([])).toBe(1);
  });

  it('counts bundles on sale', () => {
    expect(bundlesOnSale(prices)).toBe(2);
  });
});

describe('stockProductOptions', () => {
  it('lists shown products first, then hidden ones labelled', () => {
    expect(
      stockProductOptions([
        { id: 'a', name: 'Alpha', active: false },
        { id: 'b', name: 'Beta', active: true },
        { id: 'c', name: 'Gamma', active: true },
      ]),
    ).toEqual([
      { id: 'b', label: 'Beta' },
      { id: 'c', label: 'Gamma' },
      { id: 'a', label: 'Alpha (hidden from shop)' },
    ]);
  });
});
