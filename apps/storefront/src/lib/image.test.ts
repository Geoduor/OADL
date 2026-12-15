import { describe, expect, it } from 'vitest';
import { safeImage } from './image';

describe('safeImage', () => {
  it('keeps our own files and https addresses', () => {
    expect(safeImage('/products/prostguard.jpg')).toBe(
      '/products/prostguard.jpg',
    );
    expect(safeImage('https://example.com/a.jpg')).toBe(
      'https://example.com/a.jpg',
    );
  });

  it('drops missing and unsafe addresses', () => {
    expect(safeImage(null)).toBeNull();
    expect(safeImage('')).toBeNull();
    expect(safeImage('http://example.com/a.jpg')).toBeNull();
    expect(safeImage('javascript:alert(1)')).toBeNull();
    expect(safeImage('data:image/png;base64,AAAA')).toBeNull();
  });
});
