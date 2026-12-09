import { toGsm7 } from './gsm.js';

describe('toGsm7', () => {
  it('keeps plain text, digits and common punctuation', () => {
    const text = 'Order OADL-1: 2 x Item, KES 3,999 (cash) @ 10%!';
    expect(toGsm7(text)).toBe(text);
  });

  it('removes accents and replaces characters that are not safe', () => {
    expect(toGsm7('Café Ngong’s “Road” 😀')).toBe('Cafe Ngong?s ?Road? ?');
  });

  it('turns tabs and odd spaces into one space and trims', () => {
    expect(toGsm7('  a\t b  ')).toBe('a b');
  });

  it('leaves out characters that cost two units', () => {
    expect(toGsm7('a[b]{c}~^|\\€')).toBe('a?b??c??????');
  });
});
