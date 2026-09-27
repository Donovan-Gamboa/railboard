import { digitsOnly, formatDate, formatPhone, formatPrice } from './format';

describe('format', () => {
  it('formats cents as US dollars', () => {
    expect(formatPrice(125000)).toBe('$1,250.00');
    expect(formatPrice(0)).toBe('$0.00');
    expect(formatPrice(null)).toBe('');
  });

  it('formats 10-digit phones and leaves others as typed', () => {
    expect(formatPhone('9085551234')).toBe('(908) 555-1234');
    expect(formatPhone('5555678')).toBe('5555678');
    expect(formatPhone('')).toBe('');
  });

  it('strips everything but digits', () => {
    expect(digitsOnly('(908) 555-1234')).toBe('9085551234');
  });

  it('shows dates US-style', () => {
    expect(formatDate('2026-09-26')).toBe('09/26/2026');
    expect(formatDate(null)).toBe('');
  });
});
